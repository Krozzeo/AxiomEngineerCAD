import {sectionPlacementFrame} from './style.mjs';
import {refreshDrawingSketch} from './sketch.mjs';
import {chamferSourceEdges,placeSourceEdges} from './chamfer.mjs';
import {drawingSourceEdges,associateProjection} from './association.mjs';
import * as cad from 'replicad';
import {initializeKernel,geometryExperiment} from '../lab/kernel.mjs';
import {regenerateExtrusions} from '../extrusion/kernel.mjs';
import {hasExtrusions} from '../extrusion/profile.mjs';
import {componentTree} from '../components/hierarchy.mjs';
import {definitionContent} from '../components/context.mjs';
import {documentFromSnapshot} from '../components/snapshot.mjs';
import {check} from '../document.mjs';
import {hash} from '../native/schema.mjs';
import {assemblyBOM} from './bom.mjs';
import {PROFILE} from './sheets.mjs';
import {clipDetail,annotationState,resolveDrawingReference,drawingWitnessViews} from './features.mjs';
import {renderSheets} from './vector.mjs';

const projectionCache=new Map();
// HLR runs on the placed exact B-Rep compound, never on display triangles.
export async function buildDrawingSheets(value,{geometryOnly=false,drawingId,sheetId}={}){
 await initializeKernel();const owned=new Set(),placed=[],sourceEdges=[],chamfers=new Map(),cache=new Map(),keep=s=>{owned.add(s);return s;};
 const visit=async node=>{
  const source=node.sourceSnapshot?documentFromSnapshot(node.sourceSnapshot):value,part=definitionContent(source,node.definitionId,{local:true}),key=hash(part);
  let base=cache.get(key);
  if(!base){const retain=shape=>{base=keep(shape.clone());cache.set(key,base);return null;};if(hasExtrusions(part)){const descriptors=[];await regenerateExtrusions(part,{inspectShape:retain,inspectFeature:(f,after,before)=>descriptors.push(...chamferSourceEdges(f,after,before,part.native.graph))});chamfers.set(key,descriptors);}else if(part.experiment)await geometryExperiment(part.experiment.spec,{includeMesh:false,inspectShape:retain});}
  if(base){sourceEdges.push(...drawingSourceEdges(part,node),...placeSourceEdges(chamfers.get(key)??[],node));let shape=keep(base.clone());const q=node.placement.quaternion,w=Math.max(-1,Math.min(1,q[3])),angle=2*Math.acos(w),sin=Math.sqrt(Math.max(0,1-w*w));if(sin>1e-12)shape=keep(shape.rotate(angle*180/Math.PI,[0,0,0],q.slice(0,3).map(n=>n/sin)));shape=keep(shape.translate(node.placement.position));placed.push(shape);}
  for(const child of node.children)await visit(child);
 };
 try{
  const drawings=value.native.graph.drawings.filter(d=>d.profile===PROFILE&&(!drawingId||d.id===drawingId)).map(d=>({...d,sheets:d.sheets.filter(s=>!sheetId||s.id===sheetId)})),views=drawings.flatMap(d=>d.sheets.flatMap(s=>s.views)),geometryHash=hash({...value.native.graph,drawings:[],drawingPreferences:undefined}),viewIndex=new Map(views.map(v=>[v.id,v])),recipe=view=>[view.orientation,view.direction,view.right,view.section&&[view.section.pointMm,view.section.normal2D,view.section.side,view.section.reference,view.section.showBackground],view.detail&&[view.detail.kind,view.detail.a,view.detail.b,view.detail.reference,!!view.detail.preserveCurves],view.processInterferingSolids,...(view.parentViewId&&viewIndex.has(view.parentViewId)?[recipe(viewIndex.get(view.parentViewId))]:[])],projectionKey=view=>geometryHash+JSON.stringify(recipe(view)),hasViews=views.some(v=>!projectionCache.has(projectionKey(v)));
  if(hasViews)await visit(componentTree(value));
  check(!hasViews||placed.length,'InvalidGeometry','Insert a view of a model containing a solid.');
  const compound=placed.length?keep(cad.makeCompound(placed)):null;let merged=null;const shapeFor=view=>{if(!view.processInterferingSolids||placed.length<2)return compound;if(!merged){merged=keep(placed[0].clone());for(const next of placed.slice(1))merged=keep(merged.fuse(next));}return merged;};const projections=new Map(),sheets=[];
  for(const drawing of drawings)for(const sheet of drawing.sheets){const computed=new Map();const compute=view=>{if(computed.has(view.id))return computed.get(view.id);const key=projectionKey(view);let geometry=projectionCache.get(key);if(!geometry){const parent=view.parentViewId&&sheet.views.find(v=>v.id===view.parentViewId),base=parent&&compute(parent);if(view.detail){const detail=resolveDerived(view.detail,base,'a');geometry={...clipDetail(base,detail),detail};}else if(view.section){const definition=resolveDerived(view.section,base,'pointMm'),section=sectionShape(shapeFor(view),parent,base,definition,keep);geometry=projectShape(section.shape,view);geometry.section=definition;geometry.sectionHatch=sectionHatch(section.shape,section.origin,section.normal,view,geometry.projectionOriginMm);if(definition.showBackground===false){geometry.visible=geometry.sectionHatch.flatMap((loop,j)=>loop.map((points,i)=>({id:'section-'+view.id+'-'+j+'-'+i,kind:'polyline',sourceType:'LINE',points,lengthMm:Math.hypot(...points[1].map((x,k)=>x-points[0][k]))})));geometry.hidden=[];}}else geometry=associateProjection(projectShape(shapeFor(view),view),axesFor(view),sourceEdges);if(projectionCache.size>=64)projectionCache.delete(projectionCache.keys().next().value);projectionCache.set(key,geometry);}const result={...geometry,...view,...(view.section?{section:{...view.section,pointMm:geometry.section.pointMm}}:{}),...(view.detail?{detail:{...view.detail,a:geometry.detail.a,b:geometry.detail.b}}:{})};computed.set(view.id,result);return result;};const views=sheet.views.map(compute),witnessViews=drawingWitnessViews(views,sheet.features),features=[];for(const f of sheet.features??[]){const rows=f.type==='bom'?assemblyBOM(value):null,state=annotationState(f,witnessViews,value.native.graph.parameters),feature={...f,...state,...(rows?{rows}:{} )};if(f.type==='balloon'){const bom=(sheet.features??[]).find(x=>x.id===f.bomId&&x.type==='bom'),row=bom&&assemblyBOM(value).find(r=>r.key===f.itemKey);feature.state=row?'Resolved':'LostReference';feature.item=row?.item;}features.push(f.sketchData&&state.state==='Resolved'?await refreshDrawingSketch(feature,views,value.native.graph):feature);}sheets.push({...sheet,drawingId:drawing.id,views,features});}
  const source={drawingPreferences:value.native.graph.drawingPreferences,documentId:value.documentId,revision:value.revision,contentHash:hash(value),definitionId:value.native.graph.primaryDefinitionId};
  return {profile:PROFILE,title:value.metadata.name,source,sheets,...(geometryOnly?{}:renderSheets(sheets,source))};
 }finally{for(const shape of [...owned].reverse())shape.delete();}
}
export function projectShape(shape,view){
 const custom=view.orientation==='custom',iso=view.orientation==='isometric',camera=custom?new cad.ProjectionCamera([0,0,0],view.direction,view.right):iso?new cad.ProjectionCamera([0,0,0],[1,-1,1],[Math.SQRT1_2,Math.SQRT1_2,0]):cad.lookFromPlane(view.orientation);
 const groups={visible:[],hidden:[]},points=[];
 try{const edges=cad.makeProjectedEdges(shape,camera,true);try{for(const group of ['visible','hidden'])for(const edge of edges[group]){const sample=t=>edge.pointAt(t).toTuple().slice(0,2),a=sample(0),b=sample(1),path=[a];
   const split=(ta,tb,a,b,depth)=>{const tm=(ta+tb)/2,m=sample(tm),q1=sample((ta+tm)/2),q3=sample((tm+tb)/2),dist=p=>{const dx=b[0]-a[0],dy=b[1]-a[1],l=dx*dx+dy*dy,t=l?Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/l)):0;return Math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dy);};if(edge.geomType==='LINE'||Math.max(dist(m),dist(q1),dist(q3))<=.005){path.push(b);return;}check(depth<20,'UnsupportedCapability','Projection curve exceeds the 0.005 mm vector tolerance.');split(ta,tm,a,m,depth+1);split(tm,tb,m,b,depth+1);};split(0,1,a,b,0);const id=hash({type:edge.geomType,points:path}).slice(7),circle=edge.geomType==='CIRCLE'?projectedCircle(edge):null;groups[group].push({id:'edge-'+id,kind:'polyline',points:path,sourceType:edge.geomType,lengthMm:edge.length,...(circle?{circle}:{})});points.push(...path);
  }}finally{for(const e of [...edges.visible,...edges.hidden])e.delete();}
 }finally{camera.delete();}
 check(points.length,'InvalidGeometry','The selected projection contains no drawable edges.');
 const bounds=[Infinity,Infinity,-Infinity,-Infinity];for(const p of points){bounds[0]=Math.min(bounds[0],p[0]);bounds[1]=Math.min(bounds[1],p[1]);bounds[2]=Math.max(bounds[2],p[0]);bounds[3]=Math.max(bounds[3],p[1]);}
 const projectionOriginMm=[(bounds[0]+bounds[2])/2,(bounds[1]+bounds[3])/2];for(const edges of Object.values(groups))for(const edge of edges){edge.points=edge.points.map(p=>p.map((n,i)=>n-projectionOriginMm[i]));if(edge.circle)edge.circle.center=edge.circle.center.map((n,i)=>n-projectionOriginMm[i]);}
 return {...groups,frame:axesFor(view),projectionOriginMm,bounds:bounds.map((n,i)=>n-projectionOriginMm[i%2]),toleranceMm:.005};
}

export async function previewDrawingView(value,view){
 const copy=structuredClone(value),ancestors=[],baseId=view.section?.baseViewId??view.detail?.baseViewId;let parent=baseId&&value.native.graph.drawings.flatMap(d=>d.sheets.flatMap(s=>s.views??[])).find(v=>v.id===baseId);while(parent){ancestors.unshift(structuredClone(parent));parent=parent.parentViewId&&value.native.graph.drawings.flatMap(d=>d.sheets.flatMap(s=>s.views??[])).find(v=>v.id===parent.parentViewId);}copy.native.graph.drawings=[{id:'drawing-preview',revision:0,profile:PROFILE,definitionId:copy.native.graph.primaryDefinitionId,sheets:[{id:'sheet-preview',name:'Preview',format:'A4',widthMm:297,heightMm:210,titleBlock:{visible:false,title:'',number:'',revision:''},projection:'first-angle',views:[...ancestors,{...view,...(baseId?{parentViewId:baseId}:{parentViewId:undefined})}]}]}];
 if(!baseId)delete copy.native.graph.drawings[0].sheets[0].views.at(-1).parentViewId;
 const result=await buildDrawingSheets(copy);return {view:result.sheets[0].views.at(-1),source:result.source};
}

const cross2=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],dot2=(a,b)=>a.reduce((n,x,i)=>n+x*b[i],0);
function cameraFor(view){return view.orientation==='custom'?new cad.ProjectionCamera([0,0,0],view.direction,view.right):view.orientation==='isometric'?new cad.ProjectionCamera([0,0,0],[1,-1,1],[Math.SQRT1_2,Math.SQRT1_2,0]):cad.lookFromPlane(view.orientation);}
function axesFor(view){const c=cameraFor(view);try{return {right:c.xAxis.toTuple(),up:c.yAxis.toTuple(),normal:c.direction.toTuple()};}finally{c.delete();}}
function projectedCircle(edge){const ps=[0,.25,.5].map(t=>edge.pointAt(t).toTuple()),[a,b,c]=ps.map(p=>p.slice(0,2)),d=2*(a[0]*(b[1]-c[1])+b[0]*(c[1]-a[1])+c[0]*(a[1]-b[1]));if(Math.abs(d)<1e-10)return null;const q=p=>p[0]**2+p[1]**2,center=[(q(a)*(b[1]-c[1])+q(b)*(c[1]-a[1])+q(c)*(a[1]-b[1]))/d,(q(a)*(c[0]-b[0])+q(b)*(a[0]-c[0])+q(c)*(b[0]-a[0]))/d],radius=Math.hypot(a[0]-center[0],a[1]-center[1]);return {center,radius,full:Math.hypot(...edge.startPoint.toTuple().map((x,i)=>x-edge.endPoint.toTuple()[i]))<1e-7};}
function sectionShape(shape,baseView,base,section,keep){const axes=axesFor(baseView),p=section.pointMm.map((x,i)=>x+base.projectionOriginMm[i]),origin=axes.right.map((x,i)=>x*p[0]+axes.up[i]*p[1]),normal=axes.right.map((x,i)=>(x*section.normal2D[0]+axes.up[i]*section.normal2D[1])*section.side),right=cross2(axes.normal,normal),extent=Math.max(100,...shape.boundingBox.bounds.flatMap(p=>p.map(Math.abs)))*8,plane=new cad.Plane(origin,right,normal);let tool;try{tool=keep(cad.drawRectangle(extent*2,extent*2).sketchOnPlane(plane).extrude(extent));}finally{plane.delete();}const result=keep(shape.intersect(tool));check(result.solids.length,'InvalidGeometry','The cut plane removes all material.');return {shape:result,origin,normal};}
function sectionHatch(shape,origin,normal,view,projectionOrigin){const axes=axesFor(view),loops=[];for(const face of shape.faces){if(face.geomType!=='PLANE')continue;const props=cad.measureShapeSurfaceProperties(face);let center;try{center=props.centerOfMass;}finally{props.delete();}const n=face.normalAt().toTuple();if(Math.abs(dot2(n,normal))<1-1e-7||Math.abs(dot2(center.map((x,i)=>x-origin[i]),normal))>1e-6)continue;const edges=[];for(const edge of face.edges){const count=edge.geomType==='LINE'?1:128,ps=Array.from({length:count+1},(_,i)=>edge.pointAt(i/count).toTuple()).map(p=>[dot2(p,axes.right)-projectionOrigin[0],dot2(p,axes.up)-projectionOrigin[1]]);for(let i=1;i<ps.length;i++)edges.push([ps[i-1],ps[i]]);}loops.push(edges);}return loops;}

function resolveDerived(definition,base,key){if(!definition.reference)return definition;const r=resolveDrawingReference(definition.reference,[base]);check(r.state==='Resolved',r.state,'Repair the source geometry of this derived view.');const result={...definition,[key]:[...r.point]};if(key==='a')result.b=definition.b.map((x,i)=>x+r.point[i]-definition.a[i]);return result;}

export async function sectionPreviewView(value,input){
 await initializeKernel();const base=value.native.graph.drawings.flatMap(d=>d.sheets?.flatMap(s=>s.views)??[]).find(v=>v.id===input.baseViewId);check(base,'LostReference','Create the parent sheet view before previewing a section.');check(Math.abs(Math.hypot(...input.normal2D)-1)<1e-8,'InvalidInput','Section normal must be a unit 2D vector.');const axes=axesFor(base),{direction,right}=sectionPlacementFrame(axes,input.normal2D,input.side<0?'third-angle':'first-angle',base.rotationDeg??0);return {id:input.viewId,name:'Section '+input.label,orientation:'custom',direction,right,originMm:input.originMm,scale:input.scale,hiddenLines:false,border:false,parentViewId:base.id,projection:base.projection??'first-angle',section:{baseViewId:base.id,pointMm:input.pointMm,normal2D:input.normal2D,side:input.side,label:input.label}};
}
