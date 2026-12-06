import {sketchCommand,validateSketch} from '../sketch/profile.mjs';
import {M5_PROFILE} from '../sketch/relations.mjs';
import {check} from '../errors.mjs';
import {resolveDrawingReference,referencePoint} from './features.mjs';
import {pointAt} from '../sketch/relation-kinds.mjs';
import {solveParametric} from '../sketch/solver.mjs';
import {synchronizePatterns} from '../sketch/extended.mjs';

export const DRAWING_SKETCH_COMMANDS=['constraints.add','constraints.delete','entities.delete','constraint.add','constraint.update','constraint.delete','drag','entities.add','entity.add','entity.update','polygon','split','trim','mirror','conversion','equation-curve.add','spline.chain','pattern','entity.delete','operation.delete'];
export function virtualDrawingSketch(feature,graph){return {id:feature.id,definitionId:graph.primaryDefinitionId,type:'sketch-primitives',dependsOn:[],parameterIds:[],data:feature.sketchData};}
export async function previewPaperSketch(document,{sketchId,data,command,inputs}){
 const graph=document.native.graph,feature={id:sketchId,viewId:'title-block-view',sketchData:structuredClone(data)};
 validateDrawingSketch(feature,graph,()=>{});
 check(DRAWING_SKETCH_COMMANDS.includes(command),'UnsupportedCapability','Unsupported paper sketch command.');
 const virtual=virtualDrawingSketch(feature,graph),draft={...document,native:{...document.native,graph:{...graph,features:[virtual]}}};
 const name='cad.sketch.'+command+'.v1',args={...inputs,sketchId};
 const {registry}=await import('../commands/catalog.mjs');
 registry.validate(name,args);
 sketchCommand(draft,name,args);
 synchronizePatterns(draft.native.graph,sketchId);
 const solved=await solveParametric(virtual.data,command==='drag'?{drag:{ref:inputs.ref,target:inputs.target,soft:true}}:{});
 check(solved.valid,'ConstraintConflict','The sketch edit does not satisfy its driving relations.');
 virtual.data.entities=solved.entities;
 return {data:virtual.data};
}
export function validateDrawingSketch(feature,graph,entityId){check(feature.viewId&&feature.sketchData?.profile===M5_PROFILE&&feature.sketchData.plane.kind==='datum'&&feature.sketchData.plane.role==='xy','InvalidNativeGraph','A drawing sketch requires its view plane and the shared parametric sketch profile.');const sketch=virtualDrawingSketch(feature,graph);validateSketch(sketch,{...graph,features:[sketch]});for(const e of feature.sketchData.entities)entityId(e.id);for(const c of feature.sketchData.constraints)entityId(c.id);}
export function drawingSketchCommand(value,input,validateTool){
 const drawing=value.native.graph.drawings.find(d=>d.id===input.drawingId),feature=drawing?.sheets[0].features?.find(f=>f.id===input.sketchId&&f.type==='sketch');check(feature?.sketchData,'LostReference','Choose an editable drawing sketch.');check(DRAWING_SKETCH_COMMANDS.includes(input.command),'UnsupportedCapability','This command is not a drawing sketch mutation.');const name='cad.sketch.'+input.command+'.v1',args={...structuredClone(input.inputs),sketchId:feature.id};validateTool(name,args);const sketch=virtualDrawingSketch(feature,value.native.graph),virtual={...value,native:{...value.native,graph:{...value.native.graph,features:[sketch]}}};sketchCommand(virtual,name,args);feature.sketchData=sketch.data;drawing.revision++;
}
export async function refreshDrawingSketch(feature,views,graph){
 const result=structuredClone(feature),data=result.sketchData;if(!data)return result;
 for(const binding of result.referenceEntities??[]){const resolved=resolveDrawingReference(binding.reference,views),e=data.entities.find(e=>e.id===binding.entityId);if(resolved.state!=='Resolved'||!e)return {...result,state:resolved.state==='Resolved'?'LostReference':resolved.state};const {edge}=resolved;
  if(e.type==='point')e.point=[...referencePoint(edge,binding.reference.point)];
  else if(e.type==='line'){e.a=[...edge.points[0]];e.b=[...edge.points.at(-1)];}
  else if(['circle','arc'].includes(e.type)&&edge.circle){e.center=[...edge.circle.center];e.radius=edge.circle.radius;if(e.type==='arc'){e.a=[...edge.points[0]];e.b=[...edge.points.at(-1)];const c=e.center,a=e.a,m=edge.points[1];e.clockwise=(a[0]-c[0])*(m[1]-c[1])-(a[1]-c[1])*(m[0]-c[0])<0;}}
  else return {...result,state:'LostReference'};
  for(const c of data.constraints.filter(c=>c.refs.length===1&&c.refs[0].entityId===e.id)){if(c.type==='fixed')c.value=pointAt(data.entities,c.refs[0]);else if(c.type==='radius')c.value=e.radius;else if(['x','y'].includes(c.type))c.value=pointAt(data.entities,c.refs[0])[c.type==='x'?0:1];}
 }
 for(const link of result.projectionCopies??[]){const source=data.entities.find(e=>e.id===link.sourceEntityId),copy=data.entities.find(e=>e.id===link.entityId);if(source&&copy&&link.constraintIds.every(id=>data.constraints.some(c=>c.id===id))){const {id,construction}=copy;Object.assign(copy,structuredClone(source),{id,construction});}}
 try{const virtual={...graph,features:[virtualDrawingSketch(result,graph)]};synchronizePatterns(virtual,result.id);const solved=await solveParametric(data);if(!solved.valid)return {...result,state:'ConstraintConflict',message:'The updated view references conflict with the drawing sketch relations.'};data.entities=solved.entities;return {...result,state:'Resolved',sketchDiagnosis:{status:solved.status,remainingDOF:solved.remainingDOF,entityStates:solved.entityStates}};}catch(error){return {...result,state:'ConstraintConflict',message:error.message};}
}
