import * as cad from 'replicad';
import {initializeKernel,geometryExperiment} from '../lab/kernel.mjs';
import {regenerateExtrusions} from '../extrusion/kernel.mjs';
import {hasExtrusions} from '../extrusion/profile.mjs';
import {componentTree} from '../components/hierarchy.mjs';
import {definitionContent} from '../components/context.mjs';
import {documentFromSnapshot} from '../components/snapshot.mjs';
import {check} from '../document.mjs';
import {hash} from '../native/schema.mjs';
import {PROFILE} from './sheets.mjs';
import {renderSheets} from './vector.mjs';

const projectionCache=new Map();
// HLR runs on the placed exact B-Rep compound, never on display triangles.
export async function buildDrawingSheets(value){
 await initializeKernel();const owned=new Set(),placed=[],cache=new Map(),keep=s=>{owned.add(s);return s;};
 const visit=async node=>{
  const source=node.sourceSnapshot?documentFromSnapshot(node.sourceSnapshot):value,part=definitionContent(source,node.definitionId,{local:true}),key=hash(part);
  let base=cache.get(key);
  if(!base){const retain=shape=>{base=keep(shape.clone());cache.set(key,base);return null;};if(hasExtrusions(part))await regenerateExtrusions(part,{inspectShape:retain});else if(part.experiment)await geometryExperiment(part.experiment.spec,{includeMesh:false,inspectShape:retain});}
  if(base){let shape=keep(base.clone());const q=node.placement.quaternion,w=Math.max(-1,Math.min(1,q[3])),angle=2*Math.acos(w),sin=Math.sqrt(Math.max(0,1-w*w));if(sin>1e-12)shape=keep(shape.rotate(angle*180/Math.PI,[0,0,0],q.slice(0,3).map(n=>n/sin)));shape=keep(shape.translate(node.placement.position));placed.push(shape);}
  for(const child of node.children)await visit(child);
 };
 try{
  const drawings=value.native.graph.drawings.filter(d=>d.profile===PROFILE),views=drawings.flatMap(d=>d.sheets.flatMap(s=>s.views)),geometryHash=hash({...value.native.graph,drawings:[]}),projectionKey=view=>geometryHash+JSON.stringify([view.orientation,view.direction,view.right]),hasViews=views.some(v=>!projectionCache.has(projectionKey(v)));
  if(hasViews)await visit(componentTree(value));
  check(!hasViews||placed.length,'InvalidGeometry','Insert a view of a model containing a solid.');
  const compound=placed.length?keep(cad.makeCompound(placed)):null,projections=new Map(),sheets=[];
  for(const drawing of drawings)for(const sheet of drawing.sheets){const views=[];for(const view of sheet.views){const key=projectionKey(view);let geometry=projectionCache.get(key);if(!geometry){geometry=projectShape(compound,view);if(projectionCache.size>=64)projectionCache.delete(projectionCache.keys().next().value);projectionCache.set(key,geometry);}views.push({...view,...geometry});}sheets.push({...sheet,drawingId:drawing.id,views});}
  const source={documentId:value.documentId,revision:value.revision,contentHash:hash(value),definitionId:value.native.graph.primaryDefinitionId};
  return {profile:PROFILE,title:value.metadata.name,source,sheets,...renderSheets(sheets,source)};
 }finally{for(const shape of [...owned].reverse())shape.delete();}
}
export function projectShape(shape,view){
 const custom=view.orientation==='custom',iso=view.orientation==='isometric',camera=custom?new cad.ProjectionCamera([0,0,0],view.direction,view.right):iso?new cad.ProjectionCamera([0,0,0],[1,-1,1],[Math.SQRT1_2,Math.SQRT1_2,0]):cad.lookFromPlane(view.orientation);
 const groups={visible:[],hidden:[]},points=[];
 try{const edges=cad.makeProjectedEdges(shape,camera,true);try{for(const group of ['visible','hidden'])for(const edge of edges[group]){const sample=t=>edge.pointAt(t).toTuple().slice(0,2),a=sample(0),b=sample(1),path=[a];
   const split=(ta,tb,a,b,depth)=>{const tm=(ta+tb)/2,m=sample(tm),q1=sample((ta+tm)/2),q3=sample((tm+tb)/2),dist=p=>{const dx=b[0]-a[0],dy=b[1]-a[1],l=dx*dx+dy*dy,t=l?Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/l)):0;return Math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dy);};if(edge.geomType==='LINE'||Math.max(dist(m),dist(q1),dist(q3))<=.005){path.push(b);return;}check(depth<20,'UnsupportedCapability','Projection curve exceeds the 0.005 mm vector tolerance.');split(ta,tm,a,m,depth+1);split(tm,tb,m,b,depth+1);};split(0,1,a,b,0);groups[group].push({kind:'polyline',points:path,sourceType:edge.geomType});points.push(...path);
  }}finally{for(const e of [...edges.visible,...edges.hidden])e.delete();}
 }finally{camera.delete();}
 check(points.length,'InvalidGeometry','The selected projection contains no drawable edges.');
 const bounds=[Infinity,Infinity,-Infinity,-Infinity];for(const p of points){bounds[0]=Math.min(bounds[0],p[0]);bounds[1]=Math.min(bounds[1],p[1]);bounds[2]=Math.max(bounds[2],p[0]);bounds[3]=Math.max(bounds[3],p[1]);}
 const projectionOriginMm=[(bounds[0]+bounds[2])/2,(bounds[1]+bounds[3])/2];for(const edges of Object.values(groups))for(const edge of edges)edge.points=edge.points.map(p=>p.map((n,i)=>n-projectionOriginMm[i]));
 return {...groups,projectionOriginMm,bounds:bounds.map((n,i)=>n-projectionOriginMm[i%2]),toleranceMm:.005};
}

export async function previewDrawingView(value,view){
 const copy=structuredClone(value);copy.native.graph.drawings=[{id:'drawing-preview',revision:0,profile:PROFILE,definitionId:copy.native.graph.primaryDefinitionId,sheets:[{id:'sheet-preview',name:'Preview',format:'A4',widthMm:297,heightMm:210,titleBlock:{visible:false,title:'',number:'',revision:''},projection:'first-angle',views:[{...view,parentViewId:undefined}]}]}];
 delete copy.native.graph.drawings[0].sheets[0].views[0].parentViewId;
 const result=await buildDrawingSheets(copy);return {view:result.sheets[0].views[0],source:result.source};
}
