import * as cad from 'replicad';
import {hash} from '../native/schema.mjs';
import {circleWitness} from '../sketch/curve-witness.mjs';
import {rotate} from '../assembly/math.mjs';
const dot=(a,b)=>a.reduce((n,x,i)=>n+x*b[i],0),subtract=(a,b)=>a.map((x,i)=>x-b[i]);
// A new planar face introduced by an actual native chamfer, rather than an
// arbitrary oblique edge, is the required provenance for a chamfer callout.
export function chamferSourceEdges(feature,result,before,graph){
 const spec=feature.data?.finishing;if(spec?.kind!=='chamfer'||!before)return [];
 const planes=before.shape.faces.filter(f=>f.geomType==='PLANE').map(f=>({origin:f.center.toTuple(),normal:f.normalAt().toTuple()})),amount=spec.parameterId?graph.parameters.find(p=>p.id===spec.parameterId).value:spec.radiusMm,distance2=spec.distance2ParameterId?graph.parameters.find(p=>p.id===spec.distance2ParameterId).value:spec.distance2Mm??amount,angle=spec.angleParameterId?graph.parameters.find(p=>p.id===spec.angleParameterId).value*180/Math.PI:spec.angleDeg??45,edges=[];
 for(const face of result.shape.faces){if(face.geomType!=='PLANE')continue;const origin=face.center.toTuple(),normal=face.normalAt().toTuple();if(planes.some(p=>Math.abs(dot(normal,p.normal))>1-1e-8&&Math.abs(dot(subtract(origin,p.origin),p.normal))<1e-6))continue;
  for(const edge of face.edges){if(!['LINE','CIRCLE'].includes(edge.geomType))continue;const points=Array.from({length:edge.geomType==='LINE'?2:65},(_,i)=>edge.pointAt(i/(edge.geomType==='LINE'?1:64)).toTuple()),circle=edge.geomType==='CIRCLE'?circleWitness(points):null;edges.push({id:'chamfer-'+hash({featureId:feature.id,points}).slice(7),type:edge.geomType==='LINE'?'line':'circle',points,...(circle?{circle:{center:circle.centerMm,radius:circle.radiusMm,normal:circle.normal,full:Math.hypot(...subtract(points[0],points.at(-1)))<1e-6}}:{}),source:{kind:'chamfer-edge',featureId:feature.id},chamfer:{featureId:feature.id,distanceMm:amount,distance2Mm:distance2,angleDeg:angle,mode:spec.mode??'distance-angle'}});}
 }
 return edges;
}
export function placeSourceEdges(edges,node){const point=p=>rotate(node.placement.quaternion,p).map((x,i)=>x+node.placement.position[i]);return edges.map(e=>({...e,id:'chamfer-'+hash({source:e.id,path:node.path}).slice(7),points:e.points.map(point),source:{...e.source,occurrencePath:node.path},...(e.circle?{circle:{...e.circle,center:point(e.circle.center),normal:rotate(node.placement.quaternion,e.circle.normal)}}:{})}));}
