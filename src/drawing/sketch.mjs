import {sketchCommand,validateSketch} from '../sketch/profile.mjs';
import {M5_PROFILE} from '../sketch/relations.mjs';
import {check} from '../errors.mjs';
import {resolveDrawingReference,referencePoint} from './features.mjs';
import {pointAt} from '../sketch/relation-kinds.mjs';
import {solveParametric} from '../sketch/solver.mjs';
import {synchronizePatterns} from '../sketch/extended.mjs';
import {applyDimensionExpression,applyInlineExpressions} from '../parameters/inline.mjs';
import {applyParameters,parameterCommand} from '../parameters/profile.mjs';

export const DRAWING_SKETCH_COMMANDS=['constraints.add','constraints.delete','entities.delete','constraint.add','constraint.update','constraint.delete','drag','entities.add','entity.add','entity.update','polygon','split','trim','mirror','conversion','equation-curve.add','spline.chain','pattern','entity.delete','operation.delete','reference.rename'];
export function virtualDrawingSketch(feature,graph){return {id:feature.id,definitionId:graph.primaryDefinitionId,type:'sketch-primitives',dependsOn:[...new Set(feature.sketchData.entities.map(entity=>entity.external?.producerId).filter(id=>id&&id!=='reference-frame'))],parameterIds:[],data:feature.sketchData};}
export async function previewPaperSketch(document,{sketchId,data,command,inputs,drivers=[]}){
 const graph=document.native.graph,feature={id:sketchId,viewId:'title-block-view',sketchData:structuredClone(data)};
 validateDrawingSketch(feature,graph,()=>{});
 if(command==='diagnose')return solveParametric(feature.sketchData,inputs.ref?{drag:{ref:inputs.ref,target:inputs.target,soft:true}}:{});
 const binding=command==='parameter.bind',expressions=command==='pattern'?inputs.valueExpressions??[]:[];
 check(binding||DRAWING_SKETCH_COMMANDS.includes(command),'UnsupportedCapability','Unsupported paper sketch command.');
 const virtual=virtualDrawingSketch(feature,graph),draft=binding||drivers.length||inputs.valueExpression||expressions.length?structuredClone(document):{...document,native:{...document.native,graph:{...graph,features:[]}}},working=draft.native.graph;
 working.features.push(virtual);
 const name=binding?'cad.parameter.bind.v1':'cad.sketch.'+command+'.v1',args=binding?inputs:{...inputs,sketchId};
 const {registry}=await import('../commands/catalog.mjs');
 registry.validate(name,args);
 check(!binding||inputs.target.kind==='dimension'&&inputs.target.sketchId===sketchId,'InvalidInput','Bind a dimension on this template.');
 const driverMap=new Map(drivers.map(driver=>[driver.constraintId,driver]));
 if(!binding)sketchCommand(draft,name,args);
 if(binding||command==='constraint.update'&&(args.unbind||args.valueExpression)){
  const constraintId=binding?inputs.target.constraintId:args.constraint.id;
  driverMap.delete(constraintId);
  if(binding&&inputs.enabled)driverMap.set(constraintId,{constraintId,parameterId:inputs.parameterId});
  if(!binding&&args.valueExpression)driverMap.set(constraintId,{constraintId,expression:args.valueExpression});
 }
 const retained=[...driverMap.values()].filter(driver=>virtual.data.constraints.some(c=>c.id===driver.constraintId&&c.driving));
 const bindings={},bindingNames={};
 const dependencies=virtual.dependsOn;
 virtual.dependsOn=dependencies.filter(id=>working.features.some(f=>f.id===id));
 for(const {constraintId,parameterId,expression} of retained){
  const target={kind:'dimension',sketchId,constraintId};
  if(expression)applyDimensionExpression(draft,sketchId,constraintId,expression);
  else parameterCommand(draft,'cad.parameter.bind.v1',{parameterId,target,enabled:true});
  const parameter=working.parameters.find(p=>p.targets?.some(t=>t.sketchId===sketchId&&t.constraintId===constraintId));
  bindings[constraintId]=parameter.id;bindingNames[constraintId]=expression??parameter.name;
 }
 if(expressions.length){
  applyInlineExpressions(draft,sketchId,expressions);
  const pattern=virtual.data.patterns?.find(pattern=>pattern.id===inputs.id);
  for(const {parameter} of expressions)delete pattern?.[parameter.endsWith('.count')?'countParameterId':'spacingParameterId'];
 }
 virtual.dependsOn=dependencies;
 synchronizePatterns(working,sketchId);
 const solved=await solveParametric(virtual.data,command==='drag'?{drag:{ref:inputs.ref,target:inputs.target,soft:true}}:{});
 check(solved.valid||inputs.allowOverdefined,'ConstraintConflict','The sketch edit does not satisfy its driving relations.');
 if(solved.valid)virtual.data.entities=solved.entities;
 return {data:virtual.data,drivers:retained,bindings,bindingNames,validation:{diagnostics:{status:solved.status}}};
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
