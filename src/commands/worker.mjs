import {buildDrawingSheets} from '../drawing/kernel.mjs';
import {synchronizePatterns} from '../sketch/extended.mjs';
import {residuals} from '../sketch/relation-kinds.mjs';
import {TOLERANCES} from '../lab/profile.mjs';
import {drawingEvidence as extractDrawing,compareReprojection,DRAWING_TRANSLATOR} from '../proof/drawing-evidence.mjs';
import {buildProof} from '../proof/kernel.mjs';
import {canonical,hash} from '../native/schema.mjs';
import {executionContent} from './execution.mjs';
import {M5_PROFILE,dimensions} from '../sketch/relation-kinds.mjs';
import {geometryExperiment} from '../lab/kernel.mjs';
import {solveAssembly} from '../assembly/solver.mjs';
import {verifyNative} from '../native/verify.mjs';
import {solveParametric} from '../sketch/solver.mjs';
import {PARAMETRIC_PROFILE,isParametric} from '../sketch/relations.mjs';
import {check,validate} from '../document.mjs';
export async function verifyCommand({before,after,normalize=false,requireSolved=false,sketchId,drag,rollbackBefore=null,rollbackAfter=null,allowOverdefined=false,finishSketchId=null,drawingSketch=null}){const proof=async (value,rollbackAt)=>{if(value.formatVersion===1)return verifyNative(value,{rollbackAt});validate(value);const geometry=value.experiment?await geometryExperiment(value.experiment.spec,{includeMesh:false}):null,assembly=value.assembly?solveAssembly(value.assembly):null;return {valid:true,formatVersion:0,geometry:geometry?{volumeMm3:geometry.volumeMm3,areaMm2:geometry.areaMm2,reference:geometry.reference.state}:null,assembly:assembly?{status:assembly.status,dof:assembly.remainingDOF}:null};};const beforeProof=await proof(before,rollbackBefore);let candidate=after,diagnostics=null;if(normalize){candidate=structuredClone(after);for(const feature of candidate.native.graph.features.filter(f=>f.data?.profile===M5_PROFILE)){const old=before.native?.graph.features.find(f=>f.id===feature.id),added=feature.data.constraints.filter(c=>c.driving&&dimensions.includes(c.type)&&!old?.data.constraints?.some(x=>x.id===c.id&&x.driving&&x.type===c.type&&x.refs.length===c.refs.length&&x.refs.every((r,i)=>r.entityId===c.refs[i].entityId&&r.role===c.refs[i].role)));if(!added.length)continue;let constraints=feature.data.constraints.filter(c=>!added.includes(c)),entities=feature.data.entities,base=await solveParametric({...feature.data,constraints,entities});check(base.valid,'ConstraintConflict','Repair conflicting relations before adding driving dimensions.');for(const constraint of added){const next=await solveParametric({...feature.data,constraints:[...constraints,constraint],entities:base.entities});check(allowOverdefined||next.valid&&next.remainingDOF<base.remainingDOF,'ConstraintConflict','This dimension would over-define the selected geometry. Edit the existing driver or use a reference dimension.');constraints.push(constraint);base=next;}}const parametersChanged=candidate.native.graph.parameters.some(p=>before.native?.graph.parameters.find(old=>old.id===p.id)?.value!==p.value),boundSketch=id=>parametersChanged&&candidate.native.graph.parameters.some(p=>before.native?.graph.parameters.find(old=>old.id===p.id)?.value!==p.value&&p.targets?.some(t=>t.kind==='dimension'&&t.sketchId===id));for(const f of candidate.native.graph.features)if(isParametric(f.data?.profile)&&(sketchId?f.id===sketchId||boundSketch(f.id):JSON.stringify(before.native?.graph.features.find(x=>x.id===f.id)?.data)!==JSON.stringify(f.data)||boundSketch(f.id))){const solved=await solveParametric(f.data,{drag:f.id===sketchId?drag:undefined});if(!sketchId||f.id===sketchId)diagnostics=solved;if(drag||requireSolved||boundSketch(f.id))check(solved.valid,'ConstraintConflict','The operation cannot modify a conflicting, missing or indeterminate sketch.');if(solved.valid){
  f.data.entities=solved.entities;
  if(f.data.patterns?.length){
   synchronizePatterns(candidate.native.graph,f.id);
   check(residuals(f.data.entities,f.data.constraints).every(n=>Number.isFinite(n)&&Math.abs(n)<=TOLERANCES.solverResidualMm),
    'ConstraintConflict','A downstream relation conflicts with the associative sketch pattern.');
  }
 }}if(drawingSketch){const drawing=await buildDrawingSheets(candidate),resolved=drawing.sheets.flatMap(s=>s.features??[]).find(f=>f.id===drawingSketch.sketchId);check(resolved?.state==='Resolved','LostReference','Repair the drawing sketch source references before editing.');const target=candidate.native.graph.drawings.flatMap(d=>d.sheets.flatMap(s=>s.features??[])).find(f=>f.id===drawingSketch.sketchId);target.sketchData=resolved.sketchData;}for(const drawing of candidate.native.graph.drawings)for(const sheet of drawing.sheets??[])for(const feature of sheet.features??[])if(feature.sketchData){const solved=await solveParametric(feature.sketchData,{...(drawingSketch?.sketchId===feature.id&&drawingSketch.command==='drag'?{drag:{ref:drawingSketch.inputs.ref,target:drawingSketch.inputs.target}}:{})});check(solved.valid,'ConstraintConflict','Drawing sketch relations conflict. The committed document was preserved.');feature.sketchData.entities=solved.entities;}validate(candidate);}if(finishSketchId){const g=executionContent(candidate).native.graph;if(g.features.some(f=>f.type==='sketch-extrusion'&&f.data.sketchId===finishSketchId)){const sketch=g.features.find(f=>f.id===finishSketchId),solved=await solveParametric(sketch.data);check(solved.valid,'ConstraintConflict','Repair the consumed sketch relations before rebuilding its downstream solid.');}}const afterProof=await proof(candidate,rollbackAfter);
const layout=value=>value.native?.graph.drawings.find(drawing=>drawing.layout)?.layout;
let drawingEvidence;
if(layout(candidate)&&canonical(layout(before))!==canonical(layout(candidate))){
 const summarize=async value=>{
  const {drawing}=await buildProof(value);
  check(drawing,'UnsupportedCapability','The proposal needs a supported associative sheet.');
  return {sourceHash:drawing.source.contentHash,pdfSha256:hash(Buffer.from(drawing.pdfBase64,'base64')),
   sheet:drawing.sheet,views:drawing.views.map(view=>({name:view.name,visible:view.visible.length,hidden:view.hidden.length})),
   dimensions:[drawing.dimension,drawing.depthDimension].filter(d=>d&&(!drawing.layout||drawing.layout.dimensions.includes(d.parameter))).map(d=>({name:d.parameter,valueMm:d.valueMm,kind:d.kind}))};
 };
 drawingEvidence={before:await summarize(before),after:await summarize(candidate)};
}
const source=candidate.native?.graph.sources.find(item=>item.translator.id===DRAWING_TRANSLATOR);
let reprojection;
if(source&&!before.native?.graph.sources.some(item=>item.sha256===source.sha256)){
 const extracted=extractDrawing(Buffer.from(source.base64,'base64').toString('utf8'));
 reprojection={...compareReprojection((await buildProof(candidate)).drawing,extracted),sourceHash:source.sha256};
}
return {valid:true,before:beforeProof,after:afterProof,...(reprojection?{reprojection}:{}),...(drawingEvidence?{drawingEvidence}:{}),...(normalize?{candidate,diagnostics}:{}),checks:['native graph and immutable closure','actual exact-kernel analytic oracles','actual sketch/spatial profile when present','semantic reference resolution','pinned runtime integrity']};}
