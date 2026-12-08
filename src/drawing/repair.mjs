import {hash} from '../native/schema.mjs';
import {check} from '../errors.mjs';
import {command} from '../commands/domain.mjs';
import {buildDrawingSheets} from './kernel.mjs';
import {exactDrawingAudit} from './quality.mjs';
import {inspectManufacturingModel} from './manufacturing.mjs';
import {defineDrawingDimensions} from './composition-dimensions.mjs';
import {annotationState} from './features.mjs';
import {repairDrawingPlacement} from './paper-layout.mjs';

function witnessKey(feature){
  return JSON.stringify([feature.type,feature.mode,feature.viewId,feature.references.map(r=>[r.viewId,r.edgeId,r.point]).sort()]);
}

// A local edit to an existing sheet. Only additions that address a current
// missing fact and moves that address a named print issue are eligible.
export async function repairDrawing(value,input,{run=(_stage,compute)=>compute()}={}){
  const native=value.native?.graph.drawings.find(d=>d.id===input.drawingId)?.sheets?.find(s=>s.id===input.sheetId);
  check(native,'LostReference','Select an existing native drawing sheet.');
  const {proof,model,before}=await run('repair-source',async()=>{
    const proof=await buildDrawingSheets(value,{drawingId:input.drawingId,sheetId:input.sheetId}),model=await inspectManufacturingModel(value);
    return {proof,model,before:await exactDrawingAudit(value,input,{proof,model})};
  });
  const selected=new Set(input.issueIds);
  const issues=before.issues.filter(i=>selected.has(i.issueId));
  check(issues.length===selected.size&&issues.length,'RevisionConflict','One or more findings are no longer current. Audit this sheet again.');
  const missing=new Set(issues.filter(i=>i.code==='MissingManufacturingFact').map(i=>i.factId));
  const movable=new Set(issues.flatMap(i=>i.objectIds??[]));
  const page=proof.sheets.find(s=>s.drawingId===input.drawingId&&s.id===input.sheetId);
  const views=page.views.filter(v=>!v.concealed),main=views.find(v=>!v.parentViewId&&v.orientation!=='isometric')??views[0];
  const nativeFeatures=native.features??[],existingKeys=new Set(nativeFeatures.map(witnessKey)),occupied=new Set(nativeFeatures.map(f=>f.id));
  const additions=[];
  if(main&&missing.size){
    const {features}=defineDrawingDimensions(input.drawingId,views,main,model,value.native.graph,{});
    for(const feature of features){
      if(!feature.manufacturingFactIds?.some(id=>missing.has(id)))continue;
      const key=witnessKey(feature);
      if(existingKeys.has(key))continue;
      const id=occupied.has(feature.id)?'repair-'+hash([feature.id,key]).slice(-28):feature.id;
      if(occupied.has(id))continue;
      occupied.add(id);existingKeys.add(key);additions.push({...feature,id});movable.add(id);
    }
  }
  const computed=additions.map(f=>({...f,...annotationState(f,page.views,value.native.graph.parameters)}));
  const placement=repairDrawingPlacement({...page,features:[...page.features,...computed]},proof.source,{movableIds:[...movable]});
  const moves=new Map(placement.positions.map(i=>[i.id,i.positionMm]));
  check(additions.length||moves.size,'NeedsClarification','No safe local repair on the existing views. Choose a new view or section, edit the disputed references, or request missing design intent.');
  const sheet={...native,features:[...nativeFeatures,...additions].map(f=>moves.has(f.id)?{...f,positionMm:moves.get(f.id)}:f)};
  const document=command(value,'cad.drawing.sheet.set.v1',{drawingId:input.drawingId,sheet});
  const after=await run('repair-result',async()=>exactDrawingAudit(document,input,{model,proof:await buildDrawingSheets(document,{drawingId:input.drawingId,sheetId:input.sheetId})}));
  const sameFinding=i=>JSON.stringify([i.code,i.factId??null,i.featureId??null,[...(i.objectIds??i.annotationIds??[])].sort()]);
  const left=new Set(after.issues.map(sameFinding));
  const stillMissing=new Set(after.coverage.filter(f=>f.status==='missing').map(f=>f.factId));
  const fixed=issues.filter(i=>i.code==='MissingManufacturingFact'?!stillMissing.has(i.factId):!left.has(sameFinding(i)));
  check(fixed.length>0&&after.summary.blocking<=before.summary.blocking,'NeedsClarification','This change did not improve the drawing safely. The current sheet was preserved.');
  return {document,plan:{drawingId:input.drawingId,sheetId:input.sheetId,added: additions.map(f=>f.id),
    moved:[...moves.keys()],resolved:fixed.map(i=>i.issueId),remaining:after.summary,readyForHumanReview:after.readyForHumanReview,manufacturingApproved:false}};
}
