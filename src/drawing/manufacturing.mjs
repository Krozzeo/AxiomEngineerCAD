import * as cad from 'replicad';
import {geometryExperiment} from '../lab/kernel.mjs';
import {regenerateExtrusions} from '../extrusion/kernel.mjs';
import {hasExtrusions} from '../extrusion/profile.mjs';
import {planeFrame} from '../sketch/profile.mjs';
import {circleWitness,closedCircularBoundary} from '../sketch/curve-witness.mjs';
import {surfaceReference,referenceDigest} from '../reference/surfaces.mjs';
import {add,sub,scale,dot,cross,unit,rotate} from '../reference/geometry.mjs';
import {STEP_TYPE} from '../step/profile.mjs';
import {hash} from '../native/schema.mjs';
import {patternStep} from '../sketch/curves.mjs';
export {auditManufacturingCoverage,circularWitnesses,conicalRimWitnesses,coneAngleWitnesses} from './manufacturing-coverage.mjs';

const EPS=1e-5;
const separation=(a,b)=>Math.hypot(...sub(a,b));
const parallel=(a,b)=>Math.abs(dot(a,b))>1-1e-8;
const canonical=a=>a.find(x=>Math.abs(x)>1e-8)<0?scale(a,-1):a;
const identifier=(kind,data)=>kind+'-'+referenceDigest(data).slice(0,24);
const near=(a,b)=>Math.abs(a-b)<EPS;
const tuple=vector=>{try{return vector.toTuple();}finally{vector.delete();}};
const boxBounds=shape=>{const box=shape.boundingBox;try{return box.bounds;}finally{box.delete();}};
const cache=new Map();

// Retain geometric descriptors only. OCCT handles and document snapshots never enter this cache.
export async function inspectManufacturingModel(value){
 const graph=value.native?.graph;
 const definition=graph?.definitions.find(d=>d.id===graph.primaryDefinitionId);
 const features=graph?.features.filter(f=>f.definitionId===definition?.id&&!f.disabled)??[];
 const fingerprint=hash({definition:definition?.id??null,kind:definition?.kind??null,features,parameters:graph?.parameters??[],experiment:value.experiment??null});
 const base={profile:'drawing-manufacturing/1',fingerprint,family:'unsupported',features:[],facts:[],planes:[],patterns:[],unknowns:[],boundsMm:null};
 let pending=cache.get(fingerprint);
 if(!pending){
  pending=(async()=>{
   if(definition?.kind!=='part')return {...base,unknowns:[{code:'AssemblyOrUnsupported',message:'Assembly drawings require their own occurrence, interface and BOM coverage.'}]};
   const finishing=[];
   const inspect=shape=>recognize(shape,graph,features,base,finishing);
   if(hasExtrusions(value))return (await regenerateExtrusions(value,{inspectShape:inspect,inspectFeature:(feature,after,before)=>{
    if(!before||!['chamfer','fillet'].includes(feature.data?.finishing?.kind))return;
    const kind=feature.data.finishing.kind,previous=finishSupports(before.shape,kind),next=finishSupports(after.shape,kind);
    for(const candidate of next)if(!previous.some(p=>p.key===candidate.key))finishing.push({...candidate,kind,sourceFeatureId:feature.id});
   }})).analysis;
   if(value.experiment)return (await geometryExperiment(value.experiment.spec,{includeMesh:false,inspectShape:inspect})).analysis;
   return {...base,unknowns:[{code:'NoSolid',message:'No finished solid is available for drawing coverage.'}]};
  })();
  cache.set(fingerprint,pending);
  if(cache.size>12)cache.delete(cache.keys().next().value);
 }
 try{return {...structuredClone(await pending),sourceRevision:value.revision};}
 catch(error){if(cache.get(fingerprint)===pending)cache.delete(fingerprint);throw error;}
}

function edgeKeys(wire){
 const edges=wire.edges;
 try{return new Set(edges.map(e=>e.hashCode));}
 finally{for(const edge of edges)edge.delete();wire.delete();}
}

function supportKey(type,point,normal,geom){
 if(type==='PLANE'){const axis=canonical(unit(normal));return identifier('plane',[axis,dot(point,axis)]);}
 if(geom?.kind==='cylinder'){const axis=canonical(unit(geom.direction));return identifier('cylinder',[axis,sub(geom.origin,scale(axis,dot(geom.origin,axis))),geom.radius]);}
 return null;
}

function finishSupports(shape,kind){
 const all=shape.faces,rows=[];
 try{for(const face of all){
  if(kind==='chamfer'&&face.geomType==='PLANE')rows.push({key:supportKey('PLANE',tuple(face.center),tuple(face.normalAt())),boundsMm:boxBounds(face)});
  if(kind==='fillet'&&face.geomType==='CYLINDRE'){
   const g=surfaceReference(face,cad.measureArea(face))?.geometry,key=supportKey(face.geomType,null,null,g);
   if(key)rows.push({key,boundsMm:boxBounds(face)});
  }
 }}finally{for(const face of all)face.delete();}
 return rows;
}
const boxesMeet=(a,b)=>a[0].every((n,i)=>n<=b[1][i]+EPS&&b[0][i]<=a[1][i]+EPS);

function inspectFaces(shape){
 const result=[],handles=shape.faces;
 try{for(const face of handles){
  const type=face.geomType,edges=face.edges,arcs=[],allKeys=[],vertices=[],areaMm2=cad.measureArea(face);
  try{for(const edge of edges){
   allKeys.push(edge.hashCode);
   if(type==='PLANE')vertices.push(tuple(edge.pointAt(0)),tuple(edge.pointAt(1)));
   if(edge.geomType!=='CIRCLE')continue;
   const points=Array.from({length:13},(_,i)=>tuple(edge.pointAt(i/12)));
   const curve=circleWitness(points);
   if(curve)arcs.push({curve,points,lengthMm:edge.length,key:edge.hashCode});
  }}finally{for(const edge of edges)edge.delete();}
  const point=tuple(face.center),boundsMm=boxBounds(face),faceId=identifier('face',[type,point,areaMm2,boundsMm]);
  if(type==='PLANE'){
   const normal=unit(tuple(face.normalAt()));
   const outer=edgeKeys(face.clone().outerWire());
   result.push({id:faceId,type,areaMm2,point,normal,outer,allKeys,arcs,boundsMm,vertices});
  }else{
   const geometry=surfaceReference(face,areaMm2)?.geometry;
   const vertices=geometry?.kind==='cone'?face.vertices:[];
   try{result.push({id:faceId,type,areaMm2,point,geometry,allKeys,arcs,boundsMm,vertices:vertices.map(v=>v.asTuple())});}
   finally{for(const vertex of vertices)vertex.delete();}
  }
 }}finally{for(const face of handles)face.delete();}
 return result;
}

function groupRims(faces){
 const rims=[];
 for(const face of faces)for(const arc of face.arcs){
  const g=face.geometry,c=arc.curve;
  if(!near(g.radius,c.radiusMm)||!parallel(c.normal,g.direction))continue;
  let rim=rims.find(r=>separation(r.point,c.centerMm)<EPS);
  if(!rim){rim={point:c.centerMm,curve:c,arcs:[]};rims.push(rim);}
  if(!rim.arcs.some(a=>a.key===arc.key))rim.arcs.push(arc);
 }
 return rims.map(r=>({point:r.point,keys:new Set(r.arcs.map(a=>a.key)),full:!!closedCircularBoundary(r.arcs,r.curve),sweep:r.arcs.reduce((n,a)=>n+a.lengthMm/r.curve.radiusMm,0)}));
}

function coaxial(a,b){return parallel(a.axis,b.axis)&&Math.hypot(...cross(sub(a.center,b.center),a.axis))<EPS;}

function conicalFeatures(faces,cylinders,unknowns){
 const cones=[];
 for(const face of faces.filter(f=>f.geometry?.kind==='cone')){
  const g=face.geometry,axis=canonical(g.direction),rims=[];
  for(const arc of face.arcs.filter(a=>parallel(a.curve.normal,axis))){
   const c=arc.curve;
   if(Math.hypot(...cross(sub(c.centerMm,g.origin),axis))>EPS)continue;
   let rim=rims.find(r=>separation(r.point,c.centerMm)<EPS&&near(r.radiusMm,c.radiusMm));
   if(!rim){rim={point:c.centerMm,radiusMm:c.radiusMm,arcs:[]};rims.push(rim);}
   rim.arcs.push(arc);
  }
  const ends=rims.filter(r=>closedCircularBoundary(r.arcs,r.arcs[0].curve)).map(r=>({point:r.point,radiusMm:r.radiusMm,full:true,keys:r.arcs.map(a=>a.key)}));
  // The analytic apex may lie outside the trimmed face. Require an actual vertex.
  if(ends.length===1&&face.vertices.some(p=>separation(p,g.origin)<EPS))ends.push({point:g.origin,radiusMm:0,full:false,keys:[]});
  ends.sort((a,b)=>a.radiusMm-b.radiusMm);
  if(ends.length!==2||ends[1].radiusMm-ends[0].radiusMm<EPS){unknowns.push({code:'TrimmedCone',featureId:face.id,message:'The conical surface has no proven pair of complete rims or bounded apex.'});continue;}
  const [small,big]=ends,axisOut=unit(sub(big.point,small.point)),height=separation(big.point,small.point),angle=2*Math.atan2(big.radiusMm-small.radiusMm,height)*180/Math.PI;
  if(Math.abs(angle-2*g.halfAngle*180/Math.PI)>1e-4){unknowns.push({code:'InconsistentCone',featureId:face.id,message:'The analytic cone and its boundary measurements disagree.'});continue;}
  const radial=sub(sub(g.point,g.origin),scale(axis,dot(sub(g.point,g.origin),axis))),concave=dot(radial,g.normal)<0;
  const joint=small.radiusMm<EPS?big:small;
  const neighbors=cylinders.filter(f=>f.kind==='hole'&&near(f.radiusMm,joint.radiusMm)&&parallel(axisOut,f.axis)&&f.ends.some(t=>separation(joint.point,t.point)<EPS)&&
   faces.some(w=>f.faceIds.includes(w.id)&&joint.keys.some(k=>w.allKeys.includes(k))));
  const entry=faces.some(f=>f.type==='PLANE'&&big.keys.length&&big.keys.every(k=>f.allKeys.includes(k)&&!f.outer.has(k)));
  const associated=neighbors.length===1?neighbors[0]:null;
  const form=associated&&small.radiusMm<EPS&&concave?'drill-point':associated&&small.radiusMm>EPS&&entry&&concave?'countersink':'taper';
  const id=identifier(form,[face.id,small.point,big.point]);
  const cone={id,kind:'cone',form,axis:axisOut,center:scale(add(small.point,big.point),.5),lengthMm:height,includedAngleDeg:angle,
   ends:ends.map(({point,radiusMm,full})=>({point,radiusMm,full})),faceIds:[face.id]};
  if(associated&&form!=='taper'){
   cone.adjacentHole=associated;
   const end=associated.ends.find(e=>separation(e.point,joint.point)<EPS);end.kind=form;
   if(associated.ends.some(e=>e.kind==='open')||associated.ends.some(e=>e.kind==='closed')||associated.ends.some(e=>e.kind==='drill-point')&&associated.ends.some(e=>e.kind==='countersink')){
    associated.termination=associated.ends.some(e=>['closed','drill-point'].includes(e.kind))?'blind':'through';
   }
  }
  cones.push(cone);
 }
 return cones;
}

function cylindricalFeatures(faces,unknowns){
 const cylinders=faces.filter(f=>f.geometry?.kind==='cylinder'),groups=[];
 for(const face of cylinders){
  const g=face.geometry,axis=canonical(unit(g.direction)),offset=sub(g.origin,scale(axis,dot(axis,g.origin)));
  const radial=sub(g.point,g.origin),concave=dot(g.normal,radial)<0;
  const stations=face.arcs.filter(a=>near(a.curve.radiusMm,g.radius)&&parallel(axis,a.curve.normal)).map(a=>dot(axis,a.curve.centerMm));
  const low=Math.min(...stations),high=Math.max(...stations);
  if(!Number.isFinite(low)||high-low<EPS){
   unknowns.push({code:'InterruptedCylinder',featureId:face.id,message:'A trimmed cylindrical wall has no pair of identifiable rim stations. Specify its extent in an auxiliary view.'});
   continue;
  }
  let group=groups.find(b=>b.concave===concave&&near(b.radius,g.radius)&&parallel(b.axis,axis)&&separation(b.offset,offset)<EPS&&near(b.low,low)&&near(b.high,high));
  if(!group){group={axis,offset,radius:g.radius,concave,low,high,faces:[]};groups.push(group);}
  group.faces.push(face);
 }
 const output=[];
 for(const g of groups){
  const rims=groupRims(g.faces).sort((a,b)=>dot(a.point,g.axis)-dot(b.point,g.axis));
  if(rims.length<2)continue;
  if(rims.length>2&&g.concave)unknowns.push({code:'InterruptedCylinder',featureId:g.faces[0].id,message:'This bore has intermediate openings. Identify every communicating port and depth.'});
  const ends=[rims[0],rims.at(-1)].map((r,index)=>{
   const caps=faces.filter(f=>f.type==='PLANE'&&parallel(f.normal,g.axis)&&f.allKeys.some(k=>r.keys.has(k)));
   const cap=caps.length===1?caps[0]:null;
   let kind='unknown';
   if(cap&&r.full){
    const onOuter=[...r.keys].every(k=>cap.outer.has(k)),onInner=[...r.keys].every(k=>!cap.outer.has(k));
    if(onInner)kind='open';
    if(onOuter)kind=cap.allKeys.every(k=>cap.outer.has(k))?'closed':'shoulder';
   }
   const facing=cap?dot(cap.normal,scale(g.axis,index?1:-1)):0;
   return {point:r.point,kind,faceId:cap?.id??null,full:r.full,facing};
  });
  const center=scale(add(ends[0].point,ends[1].point),.5),full=ends.every(e=>e.full);
  const evidence=ends.filter(e=>Math.abs(e.facing)>.999999&&['open','closed'].includes(e.kind)).map(e=>e.kind==='open'?e.facing>0:e.facing<0);
  const concave=evidence.length&&evidence.every(v=>v===evidence[0])?evidence[0]:g.concave;
  const broad=rims.some(r=>r.full||r.sweep>=Math.PI-1e-7);
  const kind=concave&&full?'hole':broad?(concave?'cylindrical-step':'boss'):'round';
  const id=identifier(kind,[g.axis,ends.map(e=>e.point),g.radius]);
  output.push({id,kind,center,axis:g.axis,radiusMm:g.radius,lengthMm:g.high-g.low,ends,full,concave,faceIds:g.faces.map(f=>f.id),termination:'unknown'});
  if(kind==='hole'){
   const rimKeys=new Set(rims.flatMap(r=>[...r.keys]));
   const wallKeys=new Set(g.faces.flatMap(f=>f.allKeys.filter(k=>!rimKeys.has(k))));
   if(faces.some(f=>!g.faces.includes(f)&&f.type!=='PLANE'&&f.allKeys.some(k=>wallKeys.has(k)))){
    unknowns.push({code:'CommunicatingBore',featureId:id,message:'An additional curved boundary intersects this bore. Verify the communicating opening and its location.'});
   }
  }
 }
 for(const a of output.filter(f=>f.kind==='hole')){
  for(const ae of a.ends){
   if(ae.kind!=='open')continue;
   const shared=output.some(b=>b!==a&&b.concave&&coaxial(a,b)&&b.radiusMm>a.radiusMm+EPS&&b.ends.some(be=>be.kind==='shoulder'&&be.faceId===ae.faceId&&separation(ae.point,be.point)<EPS));
   if(shared)ae.kind='shoulder';
  }
  const openings=a.ends.filter(e=>e.kind==='open').length;
  if(openings===2)a.termination='through';
  else if(openings===1&&a.ends.some(e=>e.kind==='closed'))a.termination='blind';
  else if(a.ends.some(e=>e.kind==='shoulder'))a.termination='stepped';
 }
 return output;
}

function recognizePatterns(history,graph,features){
 const patterns=[],holes=features.filter(f=>f.kind==='hole');
 for(const source of history){
  const r=source.data?.repeat;
  if(!r||!['linear','circular'].includes(r.kind))continue;
  const read=(key,unitFactor=1)=>r[key+'ParameterId']?graph.parameters.find(p=>p.id===r[key+'ParameterId'])?.value*unitFactor:r[key];
  const count=read('count'),ref=r.reference?.geometry,axis=ref?.direction??(!r.reference&&['x','y','z'].includes(r.axis)?['x','y','z'].map(v=>+(v===r.axis)):null);
  if(!axis||!Number.isInteger(count)||count<2)continue;
  const signed=(r.reverse?-1:1)*patternStep(r.kind,r.distribution??'step',r.kind==='linear'?read('offsetMm'):read('angleDeg',180/Math.PI)*Math.PI/180,count);
  if(!Number.isFinite(signed)||Math.abs(signed)<EPS)continue;
  for(const seedId of r.sourceFeatureIds??[r.sourceFeatureId]){
   const seed=history.find(f=>f.id===seedId),sketch=history.find(f=>f.id===seed?.data?.sketchId);
   if(!sketch?.data?.entities)continue;
   const fr=planeFrame(sketch,graph);
   for(const entity of sketch.data.entities.filter(e=>e.type==='circle'&&!e.construction&&!e.referenceOnly)){
    const p=add(fr.origin,add(scale(fr.u,entity.center[0]),scale(fr.v,entity.center[1])));
    const seeds=holes.filter(h=>near(h.radiusMm,entity.radius)&&parallel(h.axis,fr.normal)&&Math.hypot(...cross(sub(h.center,p),h.axis))<EPS);
    if(seeds.length!==1)continue;
    const first=seeds[0],members=[];
    for(let n=0;n<count;n++){
     const origin=ref?.origin??[0,0,0],point=r.kind==='linear'?add(first.center,scale(axis,signed*n)):add(origin,rotate(sub(first.center,origin),axis,signed*n));
     const expectedAxis=r.kind==='linear'?first.axis:rotate(first.axis,axis,signed*n);
     const candidates=holes.filter(h=>parallel(h.axis,expectedAxis)&&near(h.radiusMm,first.radiusMm)&&near(h.lengthMm,first.lengthMm)&&h.termination===first.termination&&separation(point,h.center)<EPS);
     if(candidates.length!==1)break;
     members.push(candidates[0].id);
    }
    if(members.length===count&&new Set(members).size===count&&first.termination!=='unknown'){
     const id=identifier('pattern',[source.id,members]);
     if(!patterns.some(p=>p.id===id))patterns.push({id,kind:r.kind,memberIds:members,count,sourceFeatureId:source.id,direction:scale(axis,Math.sign(signed)),...(r.kind==='linear'?{pitchMm:Math.abs(signed)}:{angleDeg:Math.abs(signed)*180/Math.PI,origin:ref?.origin??[0,0,0]})});
    }
   }
  }
 }
 return patterns;
}

// Recover nominal equal spacing from the finished part, including a pattern
// authored inside a sketch or an imported body without feature history.
function coaxialHolePatterns(turning,features,authored){
 const {axis,center}=turning,radial=p=>sub(sub(p,center),scale(axis,dot(sub(p,center),axis)));
 const holes=features.filter(f=>f.kind==='hole'&&parallel(f.axis,axis)&&f.termination!=='unknown'&&
  Math.hypot(...radial(f.center))>EPS&&!authored.some(p=>p.memberIds.includes(f.id)));
 const groups=[];
 for(const hole of holes){
  const p=radial(hole.center),r=Math.hypot(...p);
  let group=groups.find(g=>near(g.radius,r)&&near(g.seed.radiusMm,hole.radiusMm)&&
   near(g.seed.lengthMm,hole.lengthMm)&&g.seed.termination===hole.termination&&
   near(dot(g.seed.center,axis),dot(hole.center,axis)));
  if(!group){group={radius:r,seed:hole,holes:[]};groups.push(group);}
  group.holes.push(hole);
 }
 return groups.flatMap(group=>{
  if(group.holes.length<3)return [];
  const u=unit(radial(group.seed.center)),v=cross(axis,u),angles=group.holes.map(hole=>{
   const p=radial(hole.center);return {hole,angle:(Math.atan2(dot(p,v),dot(p,u))+Math.PI*2)%(Math.PI*2)};
  }).sort((a,b)=>a.angle-b.angle);
  const count=angles.length,step=Math.PI*2/count;
  if(!angles.every(({angle},i)=>near((angles[(i+1)%count].angle-angle+Math.PI*2)%(Math.PI*2),step)))return [];
  const memberIds=angles.map(a=>a.hole.id);
  return [{id:identifier('ring',[turning.id,[...memberIds].sort()]),kind:'circular',memberIds,count,
   direction:axis,origin:center,angleDeg:360/count,inferredFromGeometry:true}];
 });
}

// A native name survives numerical edits only when exactly one authored profile
// still agrees with the finished wall. Coincidence of radii is insufficient.
function nameNativeCylinders(features,history,graph){
 const claims=new Map(),claimed=new Map();
 for(const op of history.filter(f=>f.type==='sketch-extrusion'&&!['finish','repeat','revolve'].includes(f.data?.form))){
  const sketch=history.find(f=>f.id===op.data.sketchId);
  if(!sketch?.data?.entities)continue;
  const frame=planeFrame(sketch,graph);
  for(const entity of sketch.data.entities.filter(e=>e.type==='circle'&&!e.construction&&!e.referenceOnly)){
   const center=add(frame.origin,add(scale(frame.u,entity.center[0]),scale(frame.v,entity.center[1])));
   const matches=features.filter(f=>f.axis&&parallel(frame.normal,f.axis)&&near(f.radiusMm,entity.radius)&&
    Math.hypot(...cross(sub(f.center,center),f.axis))<EPS);
   if(matches.length!==1)continue;
   const candidate=matches[0],sources=claims.get(candidate)??[];
   sources.push({id:identifier(candidate.kind,[op.id,sketch.id,entity.id]),sourceFeatureId:op.id,sourceSketchId:sketch.id,sourceEntityId:entity.id});
   claims.set(candidate,sources);
  }
 }
 for(const [feature,sources] of claims)if(sources.length===1&&!claimed.has(sources[0].id)){
  Object.assign(feature,sources[0]);claimed.set(feature.id,true);
 }
}

function namePatternMembers(patterns,features){
 const sourceByKey=new Map(features.map(f=>[f.id,f])),renamed=new Map();
 for(const p of patterns){
  const seedId=p.memberIds[0];
  p.memberIds.forEach((id,i)=>{
   const f=sourceByKey.get(id);
   if(!i||f.sourceFeatureId||renamed.has(id))return;
   f.id=identifier(f.kind,[p.sourceFeatureId,seedId,i]);
   f.sourceFeatureId=p.sourceFeatureId;f.patternIndex=i;
   renamed.set(id,f.id);
  });
 }
 for(const p of patterns){p.memberIds=p.memberIds.map(id=>renamed.get(id)??id);p.id=identifier('pattern',[p.sourceFeatureId,p.memberIds[0]]);}
}

function manufactureFacts(features,planes,patterns){
 const facts=[];
 const addFact=(feature,kind,label,fields={})=>facts.push({id:feature.id+':'+kind,featureId:feature.id,kind,label,required:true,...fields});
 for(const f of features){
  if(f.kind==='cone'){
   addFact(f,'major-diameter','Major diameter of the cone',{valueMm:2*f.ends[1].radiusMm});
   if(f.ends[0].radiusMm>EPS)addFact(f,'minor-diameter','Minor diameter of the cone',{valueMm:2*f.ends[0].radiusMm});
   addFact(f,'included-angle','Included angle of the conical surface',{valueDeg:f.includedAngleDeg});
   if(f.form==='taper'&&features.some(other=>other!==f&&other.ends&&parallel(other.axis,f.axis)))addFact(f,'axial-location','Axial location of the tapered section');
   continue;
  }
  if(f.kind==='round'){addFact(f,'radius','Radius of the trimmed wall',{valueMm:f.radiusMm});continue;}
  if(f.kind==='chamfer'){addFact(f,'chamfer','Local chamfer size and second distance or angle');continue;}
  addFact(f,'diameter',f.kind==='hole'?'Bore diameter':'Cylindrical diameter',{valueMm:2*f.radiusMm});
  if(f.kind==='hole'){
   addFact(f,'location-u','First independent center location');
   addFact(f,'location-v','Second independent center location');
   addFact(f,'termination','Bore opening and termination');
  }
  if(f.kind==='cylindrical-step'||f.kind==='hole'&&['blind','stepped'].includes(f.termination))addFact(f,'depth',
   f.ends.some(e=>e.kind==='drill-point')?'Full-diameter bore depth to the start of the drill point':'Axial extent of the cylindrical wall',{valueMm:f.lengthMm});
 }
 const involvedCaps=new Set(features.filter(f=>f.kind==='hole').flatMap(f=>f.ends.filter(e=>e.kind==='closed').map(e=>e.faceId)));
 const directions=[];
 for(const plane of planes.filter(p=>!involvedCaps.has(p.id))){
  const axis=canonical(plane.normal);
  let group=directions.find(g=>parallel(g.axis,axis));
  if(!group){group={axis,stations:[]};directions.push(group);}
  const t=dot(plane.point,axis);
  let station=group.stations.find(s=>near(s.t,t));
  if(!station){station={t,planeIds:[]};group.stations.push(station);}
  station.planeIds.push(plane.id);
 }
 for(const {axis,stations} of directions){
  stations.sort((a,b)=>a.t-b.t);
  const [first,...rest]=stations;
  for(const station of rest){
   const id=identifier('planes',[axis,first.t,station.t]);
   facts.push({id,kind:'plane-spacing',featureId:id,label:'Distance between parallel physical faces',required:true,axis,fromMm:first.t,toMm:station.t,valueMm:station.t-first.t,fromPlaneIds:first.planeIds,toPlaneIds:station.planeIds});
  }
 }
 for(const pattern of patterns){addFact(pattern,'count','Number of repeated holes',{value:pattern.count});
  addFact(pattern,pattern.kind==='linear'?'pitch':'angular-pitch',pattern.kind==='linear'?'Linear pattern pitch':'Angular pattern pitch',pattern.kind==='linear'?{valueMm:pattern.pitchMm}:{valueDeg:pattern.angleDeg});}
 return facts;
}

function recognize(shape,graph,history,base,finishing){
 const solids=shape.solids,solidCount=solids.length;for(const solid of solids)solid.delete();
 const unknowns=[],faces=inspectFaces(shape);
 if(solidCount!==1)unknowns.push({code:'MultipleSolids',message:'Separate drawing and interface requirements for each body must be reviewed.'});
 const planes=faces.filter(f=>f.type==='PLANE').map(({id,normal,point,areaMm2,boundsMm})=>({id,normal,point,areaMm2,boundsMm})).sort((a,b)=>b.areaMm2-a.areaMm2);
 const features=cylindricalFeatures(faces,unknowns);
 const cones=conicalFeatures(faces,features,unknowns);
 features.push(...cones);
 for(const f of faces.filter(f=>f.type!=='PLANE'&&!['cylinder','cone'].includes(f.geometry?.kind)))unknowns.push({code:'UnsupportedSurface',featureId:f.id,surfaceKind:f.type,point:f.point,boundsMm:f.boundsMm,message:'The '+f.type.toLowerCase()+' face requires a separate shape definition or approved model-based specification.'});
 const chamferFaces=new Set();
 for(const face of faces){
  const key=supportKey(face.type,face.point,face.normal,face.geometry);
  if(!key)continue;
  const matches=finishing.filter(f=>f.key===key&&boxesMeet(f.boundsMm,face.boundsMm));
  const ids=[...new Set(matches.map(m=>m.sourceFeatureId))];
  if(ids.length!==1)continue;
  if(matches[0].kind==='fillet'){
   const round=features.find(f=>f.faceIds?.includes(face.id));
   if(round){round.kind='round';round.sourceFeatureId=ids[0];}
  }else{
   chamferFaces.add(face.id);
   if(!features.some(f=>f.id===ids[0]))features.push({id:ids[0],kind:'chamfer',sourceFeatureId:ids[0]});
  }
 }
 const localPlaneFacts=[];
 for(const p of planes){
  if(chamferFaces.has(p.id)||planes.some(other=>other!==p&&parallel(p.normal,other.normal)))continue;
  if(features.some(f=>f.ends?.some(e=>e.faceId===p.id)))continue;
  localPlaneFacts.push({id:p.id+':location',kind:'local-plane',featureId:p.id,required:true,
   label:'Location and orientation of the local planar face',normal:p.normal,vertices:faces.find(f=>f.id===p.id).vertices});
 }
 const topologyIds=new Map(features.map(f=>[f.id,f]));
 nameNativeCylinders(features,history,graph);
 const patterns=recognizePatterns(history,graph,features);
 namePatternMembers(patterns,features);
 for(const cone of cones)if(cone.adjacentHole){cone.adjacentHoleId=cone.adjacentHole.id;delete cone.adjacentHole;}
 for(const issue of unknowns)if(topologyIds.has(issue.featureId))issue.featureId=topologyIds.get(issue.featureId).id;
 const boundsMm=boxBounds(shape),spans=sub(boundsMm[1],boundsMm[0]);
 const dominantBoss=features.filter(f=>{
  if(f.kind!=='boss')return false;
  const basis=Math.abs(f.axis[0])<.9?[1,0,0]:[0,1,0],u=unit(cross(f.axis,basis)),v=cross(f.axis,u);
  return [u,v].every(a=>2*f.radiusMm>=.65*dot(spans,a.map(Math.abs)));
 }).sort((a,b)=>b.radiusMm-a.radiusMm)[0];
 if(dominantBoss)patterns.push(...coaxialHolePatterns(dominantBoss,features,patterns));
 const family=dominantBoss?'turned':planes.length?'prismatic':'unsupported',sourceKind=history.some(f=>f.type===STEP_TYPE)?'STEP':'native';
 if(sourceKind==='STEP')unknowns.push({code:'StepProductIntent',severity:'info',message:'The STEP import supplies nominal B-Rep geometry. Approved PMI, fits and material specifications have not been imported as semantic requirements.'});
 return {...base,family,sourceKind,planes,features,patterns,unknowns,solidCount,boundsMm,
   ...(dominantBoss?{turningFeatureId:dominantBoss.id}:{}),
   facts:[...manufactureFacts(features,planes,patterns),...localPlaneFacts]};
}
