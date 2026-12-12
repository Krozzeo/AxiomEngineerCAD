import {sketchScene,planeFrame} from '../sketch/profile.mjs';
import {rotate} from '../assembly/math.mjs';
import {hash} from '../native/schema.mjs';
const distance=(a,b)=>Math.hypot(...a.map((x,i)=>x-b[i])),dot=(a,b)=>a.reduce((n,x,i)=>n+x*b[i],0);
// Stable native sketch identities are accepted only after actual geometric correspondence.
// There is no nearest-edge or array-index reassignment when topology changes.
export function drawingSourceEdges(part,node){
 const edges=[],world=p=>rotate(node.placement.quaternion,p).map((x,i)=>x+node.placement.position[i]),identity=(s,e,kind)=>'source-'+hash({occurrencePath:node.path,sketchId:s.id,entityId:e.id,kind}).slice(7),scenes=sketchScene(part);
 for(const scene of scenes){const feature=part.native.graph.features.find(f=>f.id===scene.id),frame=planeFrame(feature,part.native.graph),extrusions=part.native.graph.features.filter(f=>f.type==='sketch-extrusion'&&f.data.sketchId===scene.id&&!['revolve','repeat','finish'].includes(f.data.form)&&!f.data.limits);
  for(const entity of scene.entities){if(entity.construction||entity.referenceOnly)continue;const e=feature.data.entities.find(e=>e.id===entity.id);if(!e||e.type==='point')continue;const points=entity.segments.flatMap((segment,i)=>i?[segment[1]]:segment).map(world),entry={id:identity(scene,e,'profile'),source:{kind:'sketch-entity',sketchId:scene.id,entityId:e.id,occurrencePath:node.path},points,type:e.type};if(entity.curve)entry.circle={center:world(entity.curve.centerMm),radius:entity.curve.radiusMm,normal:rotate(node.placement.quaternion,entity.curve.normal),full:e.type==='circle'};edges.push(entry);
   if(e.type==='line')for(const f of extrusions){const depth=f.data.depthMm*(f.data.reverse?-1:1),axis=rotate(node.placement.quaternion,frame.normal).map(x=>x*depth);for(const index of [0,points.length-1])edges.push({id:identity(scene,e,f.id+':side:'+index),source:{kind:'extruded-sketch-point',sketchId:scene.id,entityId:e.id,featureId:f.id,occurrencePath:node.path},type:'line',points:[points[index],points[index].map((x,i)=>x+axis[i])]});}
  }
 }
 return edges;
}
export function associateProjection(geometry,axes,sources){
 const project=p=>[dot(p,axes.right)-geometry.projectionOriginMm[0],dot(p,axes.up)-geometry.projectionOriginMm[1]],candidates=sources.map(s=>({...s,projected:s.points.map(project),...(s.circle?{projectedCircle:{center:project(s.circle.center),radius:s.circle.radius,normalAlignment:Math.abs(dot(s.circle.normal,axes.normal))}}:{})}));
 for(const [visibility,edges]of Object.entries({visible:geometry.visible,hidden:geometry.hidden}))for(const edge of edges){edge.id+=':'+visibility;const a=edge.points[0],b=edge.points.at(-1),matches=candidates.filter(s=>{if(edge.sourceType==='LINE'&&s.type==='line'){const x=s.projected[0],y=s.projected.at(-1);return distance(a,x)<1e-6&&distance(b,y)<1e-6||distance(a,y)<1e-6&&distance(b,x)<1e-6;}if(edge.circle&&s.circle?.full&&s.projectedCircle.normalAlignment>1-1e-8)return distance(edge.circle.center,s.projectedCircle.center)<1e-6&&Math.abs(edge.circle.radius-s.circle.radius)<1e-6;return false;});
  const chamfers=new Map(matches.filter(s=>s.chamfer).map(s=>[s.chamfer.featureId,s.chamfer]));if(chamfers.size===1)edge.chamfer=[...chamfers.values()][0];
  // Shared coincident rectangle corners can produce the same extruded side. Collapse
  // only identical source-feature points, retaining their stable participant set.
  const physical=new Map();for(const s of matches){const key=s.source.kind==='extruded-sketch-point'?JSON.stringify([s.source.occurrencePath,s.source.featureId,s.projected[0],s.projected.at(-1)]):s.id;if(!physical.has(key))physical.set(key,[]);physical.get(key).push(s);}const groups=[...physical.values()];
  if(groups.length===1){const group=groups[0],s=group[0];edge.id=group.length===1?s.id:'source-'+hash(group.map(s=>s.id).sort()).slice(7);if(edge.circle&&!edge.circle.full){const theta=p=>{const a=(Math.atan2(p[1]-edge.circle.center[1],p[0]-edge.circle.center[0])+Math.PI*2)%(Math.PI*2);return Math.round(a*1e7)%Math.round(Math.PI*2*1e7);},start=theta(edge.points[0]),end=theta(edge.points.at(-1)),middle=theta(edge.points[Math.floor(edge.points.length/2)]);edge.id='source-'+hash({sourceId:edge.id,visibility,ends:[start,end].sort((a,b)=>a-b),middle}).slice(7);if(start>end)edge.points.reverse();}else edge.id+=':'+visibility;edge.association={state:'ResolvedStable',sources:group.map(s=>s.source)};if(edge.sourceType==='LINE'&&distance(a,s.projected[0])>1e-6)edge.points.reverse();}
  else if(groups.length>1)edge.association={state:'UnprovenSource',candidates:matches.length};if(edge.chamfer&&groups.length!==1){edge.id='chamfer-'+hash({featureId:edge.chamfer.featureId,visibility,points:edge.points}).slice(7);edge.association={state:'ResolvedStable',sources:[{kind:'chamfer-feature',featureId:edge.chamfer.featureId}]};}
 }
 for(const key of ['visible','hidden']){
  const byId=new Map();
  for(const edge of geometry[key]){
   const points=edge.points.map(p=>p.map(x=>Math.round(x*1e7)));
   const forward=JSON.stringify(points),reverse=JSON.stringify([...points].reverse());
   const shape=edge.circle?.full?JSON.stringify(['circle',edge.circle.center.map(x=>Math.round(x*1e7)),Math.round(edge.circle.radius*1e7)]):edge.sourceType+':'+(forward<reverse?forward:reverse);
   let matches=byId.get(edge.id);if(!matches)byId.set(edge.id,matches=new Map());
   if(!matches.has(shape))matches.set(shape,edge);
  }
  geometry[key]=[...byId.values()].flatMap(matches=>[...matches].map(([shape,edge])=>matches.size===1?edge:{...edge,id:'projected-'+hash([edge.id,shape]).slice(7)}));
 }
 return geometry;
}
