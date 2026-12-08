import {dot,sub,add,scale,unit,cross} from '../reference/geometry.mjs';
import {dimensionWitnesses} from './features.mjs';
import {planarFaceWitnesses} from './planar-witnesses.mjs';

const EPS=1e-5;
const near=(a,b)=>Math.abs(a-b)<EPS;
const distance=(a,b)=>Math.hypot(...sub(a,b));
const parallel=(a,b)=>Math.abs(dot(a,b))>1-1e-7;
const project=(p,v)=>[v.frame.right,v.frame.up].map((a,i)=>dot(p,a)-v.projectionOriginMm[i]-(v.detailOffsetMm?.[i]??0));
const visible=(f,s)=>!f.concealed&&(!f.viewId||s.views.some(v=>v.id===f.viewId&&!v.concealed));

// A projection can show a full circle, an actual trimmed arc, or only a silhouette.
// Only circular projections on a plane perpendicular to the source axis are size witnesses.
function projectedRims(feature,view){
 if(!feature?.axis||!view.frame||!feature.ends?.length||!parallel(feature.axis,view.frame.normal))return [];
 const ordered=feature.ends.map((e,i)=>({i,d:dot(e.point,view.frame.normal)})).sort((a,b)=>b.d-a.d);
 const endIndex=ordered[0].i,center=project(feature.ends[endIndex].point,view);
 if(feature.termination==='blind'&&['closed','drill-point'].includes(feature.ends[endIndex].kind))return [];
 return view.visible.filter(e=>e.circle&&near(e.circle.radius,feature.radiusMm)&&distance(e.circle.center,center)<EPS&&
  (feature.kind!=='round'||!e.circle.full)).map(edge=>({edge,endIndex}));
}

export function conicalRimWitnesses(feature,view,index){
 const rim=feature?.ends?.[index];
 if(feature?.kind!=='cone'||!view?.frame||!rim||rim.radiusMm<EPS||!parallel(view.frame.normal,feature.axis))return [];
 const point=project(rim.point,view);
 return view.visible.filter(edge=>edge.circle?.full&&near(edge.circle.radius,rim.radiusMm)&&distance(edge.circle.center,point)<EPS).map(edge=>({edge,endIndex:index}));
}

function coneFlanks(feature,view){
 if(feature?.kind!=='cone'||!view?.frame||Math.abs(dot(view.frame.normal,feature.axis))>1e-7)return null;
 if(feature.form!=='taper'&&!view.section)return null;
 const axis=[dot(view.frame.right,feature.axis),dot(view.frame.up,feature.axis)],normal=[-axis[1],axis[0]];
 return [-1,1].map(sign=>feature.ends.map(e=>add(project(e.point,view),scale(normal,sign*e.radiusMm))));
}
export function coneAngleWitnesses(feature,view){
 const sides=coneFlanks(feature,view);if(!sides)return null;
 const matches=sides.map(([a,b])=>view.visible.filter(e=>{
  if(e.sourceType!=='LINE')return false;
  const p=e.points[0],q=e.points.at(-1);
  return distance(a,p)<EPS&&distance(b,q)<EPS||distance(a,q)<EPS&&distance(b,p)<EPS;
 }));
 return matches.every(m=>m.length===1)&&matches[0][0]!==matches[1][0]?{first:matches[0][0],second:matches[1][0]}:null;
}

const projectionWitnesses=new WeakMap();
export function circularWitnesses(feature,view,model){
 if(!model)return projectedRims(feature,view);
 let models=projectionWitnesses.get(view);
 if(!models){models=new WeakMap();projectionWitnesses.set(view,models);}
 let matches=models.get(model);
 if(!matches){
  matches=new Map();models.set(model,matches);
  const edges=new Map();
  for(const f of model.features){
   for(const w of projectedRims(f,view)){
    const key=w.edge.id,list=edges.get(key)??[];
    list.push({id:f.id,w,station:dot(f.ends[w.endIndex].point,view.frame.normal)});
    edges.set(key,list);
   }
  }
  for(const rows of edges.values()){
   rows.sort((a,b)=>b.station-a.station);
   if(rows[1]&&near(rows[0].station,rows[1].station))continue;
   const {id,w}=rows[0],found=matches.get(id)??[];
   found.push(w);matches.set(id,found);
  }
 }
 return matches.get(feature?.id)??[];
}

function sizeMatches(f,record,model){
 if(!record.view||!record.refs.length)return false;
 return circularWitnesses(f,record.view,model).some(w=>w.edge.id===record.refs[0].edge.id);
}

function isSize(record,f,model){
 const a=record.annotation;
 if(a.type!=='dimension'||!sizeMatches(f,record,model))return false;
 if(f.kind==='round')return a.mode==='radial'&&near(a.value,f.radiusMm);
 return (a.mode==='diametral'||(a.mode==='auto'&&record.refs.length===1))&&near(a.value,2*f.radiusMm);
}

function linear(record){
 const {annotation:a,refs,view}=record;
 if(a.type!=='dimension'||!refs.length||!view||!['horizontal','vertical','distance','auto'].includes(a.mode??'auto'))return null;
 const [p,q]=dimensionWitnesses(refs),difference=sub(q,p);
 if(Math.hypot(...difference)<EPS)return null;
 let direction;
 if(a.mode==='horizontal')direction=view.frame.right;
 else if(a.mode==='vertical')direction=view.frame.up;
 else direction=unit(add(scale(view.frame.right,difference[0]),scale(view.frame.up,difference[1])));
 return {points:[p,q],direction};
}

function stationAt(p,v,axis){
 const uv=[dot(v.frame.right,axis),dot(v.frame.up,axis)];
 return uv.reduce((n,k,i)=>n+k*(p[i]+v.projectionOriginMm[i]+(v.detailOffsetMm?.[i]??0)),0);
}

function projectedBounds(plane,view){
 const [lo,hi]=plane.boundsMm,points=[];
 for(const x of [lo[0],hi[0]])for(const y of [lo[1],hi[1]])for(const z of [lo[2],hi[2]])points.push(project([x,y,z],view));
 return [Math.min(...points.map(p=>p[0])),Math.min(...points.map(p=>p[1])),Math.max(...points.map(p=>p[0])),Math.max(...points.map(p=>p[1]))];
}
function stationsEvidence(facts,records,planes,set,issues){
 const families=[];
 for(const fact of facts.filter(f=>f.kind==='plane-spacing')){
  let family=families.find(g=>parallel(g.axis,fact.axis));
  if(!family){family={axis:fact.axis,stations:[],facts:[]};families.push(family);}
  family.facts.push(fact);
  for(const [value,ids] of [[fact.fromMm,fact.fromPlaneIds],[fact.toMm,fact.toPlaneIds]]){
   if(!family.stations.some(s=>near(s.value,value)))family.stations.push({value,ids,links:[]});
  }
 }
 const path=(from,to)=>{
  const queue=[{station:from,ids:[]}],seen=new Set([from]);
  for(let i=0;i<queue.length;i++){
   const {station,ids}=queue[i];if(station===to)return ids;
   for(const link of station.links)if(!seen.has(link.other)){
    seen.add(link.other);queue.push({station:link.other,ids:[...ids,link.id]});
   }
  }
  return [];
 };
 const inFaces=(p,ids,view)=>ids.some(id=>{
  const plane=planes.get(id);if(!plane?.boundsMm)return false;
  const box=projectedBounds(plane,view);
  return p.every((v,i)=>v>=box[i]-EPS&&v<=box[i+2]+EPS);
 });
 for(const family of families){
  for(const r of records){
   if(!r.linear||!parallel(r.linear.direction,family.axis))continue;
   const [a,b]=r.linear.points.map(p=>{
    const t=stationAt(p,r.view,family.axis);
    return family.stations.find(s=>near(s.value,t)&&inFaces(p,s.ids,r.view));
   });
   if(!a||!b||a===b||!near(Math.abs(a.value-b.value),r.annotation.value))continue;
   const established=path(a,b);
   if(established.length&&!r.annotation.reference&&r.annotation.documentRole!=='reference'){
    issues.push({code:established.length===1?'DuplicateRequirement':'ClosedDimensionChain',severity:'warning',sheetId:r.sheetId,viewId:r.view.id,
     annotationIds:[...established,r.annotation.id],message:'The same physical face stations are already defined by a dimension path. Review the driving tolerance chain.'});
   }
   const edge={id:r.annotation.id};
   a.links.push({...edge,other:b});b.links.push({...edge,other:a});
  }
  for(const f of family.facts){
   const from=family.stations.find(s=>near(s.value,f.fromMm)),to=family.stations.find(s=>near(s.value,f.toMm));
   const ids=path(from,to);
   set(f.id,ids,ids.length>1);
  }
 }
}

function depthWitness(record,feature){
 if(!record.linear||!near(record.annotation.value,feature.lengthMm)||!parallel(record.linear.direction,feature.axis))return false;
 const centers=feature.ends.map(e=>project(e.point,record.view)),points=record.linear.points;
 const onRim=(p,c)=>Math.abs(distance(p,c)-feature.radiusMm)<EPS||
  distance(p,c)<EPS&&record.refs.some(r=>r.reference.point==='center'&&distance(r.point,c)<EPS);
 return [points,[...points].reverse()].some(([a,b])=>onRim(a,centers[0])&&onRim(b,centers[1])&&
  Math.abs(dot(sub(a,centers[0]),[dot(record.view.frame.right,feature.axis),dot(record.view.frame.up,feature.axis)]))<EPS);
}

function throughSection(sheet,feature){
 return sheet.views.filter(v=>{
  if(!v.section||v.concealed||!v.sectionHatch?.length)return false;
  const parent=sheet.views.find(p=>p.id===v.parentViewId);
  if(!parent?.frame||!parallel(parent.frame.normal,feature.axis))return false;
  const center=project(feature.center,parent);
  if(Math.abs(dot(sub(center,v.section.pointMm),v.section.normal2D))>EPS)return false;
  // Both bore wall generators must appear from entrance to exit in the material cut.
  const ends=feature.ends.map(e=>project(e.point,v)),d=sub(ends[1],ends[0]),len=Math.hypot(...d);
  if(!near(len,feature.lengthMm))return false;
  const normal=[-d[1]/len,d[0]/len],segments=v.sectionHatch.flat();
  return [-1,1].every(sign=>{
   const off=scale(normal,sign*feature.radiusMm),a=add(ends[0],off),b=add(ends[1],off);
   return segments.some(([p,q])=>distance(a,p)<EPS&&distance(b,q)<EPS||distance(a,q)<EPS&&distance(b,p)<EPS);
  });
 }).map(v=>v.id);
}

function locationWitnesses(feature,records,model){
 const values=[];
 for(const r of records){
  if(!r.linear||r.refs.length!==2||r.annotation.value<EPS)continue;
  const ordinate=['horizontal','vertical'].includes(r.annotation.mode);
  if(!ordinate&&!r.refs.some(ref=>ref.edge.sourceType==='LINE'&&ref.reference.point==='curve'))continue;
  for(const [i,ref] of r.refs.entries()){
   if(ref.reference.point!=='center'||!sizeMatches(feature,{...r,refs:[ref]},model))continue;
   const other=r.refs[1-i];
   if(other.edge.id===ref.edge.id)continue;
   // A fully defined reference can be a straight physical edge, or an established
   // solid axis. Another arbitrary hole center needs its own origin and pitch.
   if(other.edge.sourceType!=='LINE'&&!model.features.some(b=>['boss','cylindrical-step'].includes(b.kind)&&other.reference.point==='center'&&sizeMatches(b,{...r,refs:[other]},model)))continue;
   values.push({direction:r.linear.direction,id:r.annotation.id});
  }
 }
 return values;
}

// Propagate only the measured component from a located center. A center-to-center
// distance by itself leaves translation and, off-axis, rotation undetermined.
function locatedCenters(holes,records,model){
 const known=new Map(holes.map(h=>[h.id,locationWitnesses(h,records,model).map(w=>({direction:w.direction,ids:[w.id]}))]));
 const links=[];
 for(const record of records){
  if(!record.linear||!['horizontal','vertical'].includes(record.annotation.mode)||record.refs.length!==2||record.refs.some(r=>r.reference.point!=='center'))continue;
  const pair=record.refs.map(ref=>holes.filter(h=>sizeMatches(h,{...record,refs:[ref]},model)));
  if(pair.every(a=>a.length===1)&&pair[0][0]!==pair[1][0]){
   const a=pair[0][0],b=pair[1][0];if(!parallel(a.axis,b.axis))continue;
   links.push({a:a.id,b:b.id,direction:record.linear.direction,id:record.annotation.id});
  }
 }
 for(const hole of holes){
  const center=concentricCenterline(hole,records,model);
  if(!center.length)continue;
  const axes=records.find(r=>r.annotation.id===center[0]).view.frame;
  known.get(hole.id).push(...[axes.right,axes.up].map(direction=>({direction,ids:center})));
 }
 for(const r of records.filter(r=>r.annotation.type==='centerline'&&r.annotation.centerMode==='linear'&&r.refs.length===2)){
  for(const [i,ref] of r.refs.entries()){
   const h=holes.find(f=>sizeMatches(f,{...r,refs:[ref]},model)),other=r.refs[1-i];
   if(!h||!model.features.some(f=>['boss','cylindrical-step'].includes(f.kind)&&sizeMatches(f,{...r,refs:[other]},model)))continue;
   const a=ref.edge.circle?.center,b=other.edge.circle?.center;
   if(!a||!b||distance(a,b)<EPS)continue;
   for(const [j,direction] of [r.view.frame.right,r.view.frame.up].entries())if(near(a[j],b[j]))known.get(h.id).push({direction,ids:[r.annotation.id]});
  }
 }
 for(let n=0;n<holes.length;n++){
  let changed=false;
  for(const link of links)for(const [first,second] of [[link.a,link.b],[link.b,link.a]]){
   const from=known.get(first),to=known.get(second),one=from.find(w=>parallel(w.direction,link.direction));
   if(to.some(w=>parallel(w.direction,link.direction)))continue;
   let used=one?[one]:[];
   if(!one&&from[0]){const secondAxis=from.find(w=>!parallel(w.direction,from[0].direction));if(secondAxis)used=[from[0],secondAxis];}
   if(!used.length)continue;
   to.push({direction:link.direction,ids:[...new Set([...used.flatMap(w=>w.ids),link.id])]});changed=true;
  }
  if(!changed)break;
 }
 return known;
}

function countLabel(record){
 const match=/^\s*(\d+)\s*[x×]\s*$/i.exec(record.annotation.pretext??'');
 return match?Number(match[1]):1;
}
const throughLabel=r=>/\b(THRU|THROUGH|PASANTE)\b/i.test(r.annotation.postext??'');

function matchesPitch(p,r,features,model){
 if(p.kind!=='linear'||!r.linear||!parallel(r.linear.direction,p.direction)||r.refs.length!==2||r.refs.some(x=>x.reference.point!=='center'))return false;
 const indices=r.refs.map(ref=>p.memberIds.findIndex(id=>circularWitnesses(features.get(id),r.view,model).some(e=>e.edge.id===ref.edge.id)));
 const intervals=Math.abs(indices[1]-indices[0]);
 return indices.every(i=>i>=0)&&intervals>0&&near(r.annotation.value,p.pitchMm*intervals)&&
  (intervals===1||intervals===p.count-1);
}

function angularPitchEvidence(pattern,records,sizes,features,model){
 if(pattern.kind!=='circular'||!near(pattern.count*pattern.angleDeg,360))return null;
 const callouts=sizes.filter(r=>/\b(EQ(?:UALLY)?\s*SP(?:ACED)?|EQU[IÍ]DISTANTES)\b/i.test(r.annotation.postext??'')&&
   /360\s*°/.test(r.annotation.postext??''));
 for(const callout of callouts){
  const view=callout.view;
  if(!parallel(view.frame.normal,pattern.direction))continue;
  const center=project(pattern.origin,view);
  const members=pattern.memberIds.map(id=>circularWitnesses(features.get(id),view,model).map(w=>w.edge));
  if(members.some(edges=>!edges.length))continue;
  const row=records.find(r=>r.view===view&&r.annotation.type==='centerline'&&['circular','circular-center'].includes(r.annotation.centerMode)&&
   members.every(edges=>r.refs.some(ref=>edges.some(e=>e.id===ref.edge.id))));
  if(!row)continue;
  const explicit=row.annotation.centerMode==='circular-center'&&distance(center,row.refs[0].point)<EPS&&
   model.features.some(f=>f.kind==='boss'&&sizeMatches(f,{...row,refs:[row.refs[0]]},model));
  return {ids:[callout.annotation.id,row.annotation.id],centerLocated:explicit};
 }
 return null;
}

function redundantDimensions(records){
 const issues=[],seen=new Map(),parents=new Map();
 const root=id=>{let top=id;while(parents.has(top)&&parents.get(top)!==top)top=parents.get(top);parents.set(id,top);return top;};
 for(const r of records){
  const a=r.annotation;
  if(a.type!=='dimension'||!r.refs.length||a.reference||a.documentRole==='reference')continue;
  const keys=r.refs.map(ref=>ref.edge.id+'/'+ref.reference.point);
  const key=JSON.stringify([r.sheetId,r.view.id,a.mode,[...keys].sort()]);
  if(seen.has(key)){issues.push({code:'DuplicateRequirement',severity:'warning',sheetId:r.sheetId,viewId:r.view.id,annotationIds:[seen.get(key),a.id],message:'Two requirements dimension the same geometric witnesses.'});continue;}
  seen.set(key,a.id);
  if(!r.linear||keys.length!==2||!['horizontal','vertical'].includes(a.mode))continue;
  const components=keys.map(k=>root(JSON.stringify([r.sheetId,r.view.id,a.mode,k])));
  if(components[0]===components[1])issues.push({code:'ClosedDimensionChain',severity:'warning',sheetId:r.sheetId,viewId:r.view.id,annotationIds:[a.id],message:'The endpoints of this driving dimension are already connected by dimensions in the same direction. Review the tolerance chain or mark an auxiliary dimension.'});
  else parents.set(components[0],components[1]);
 }
 return issues;
}

function concentricCenterline(f,records,model){
 return records.filter(r=>r.annotation.type==='centerline'&&r.annotation.centerMode==='coaxial'&&r.refs.some(ref=>sizeMatches(f,{...r,refs:[ref]},model))&&
  model.features.some(b=>['boss','cylindrical-step'].includes(b.kind)&&parallel(f.axis,b.axis)&&Math.hypot(...cross(sub(f.center,b.center),f.axis))<EPS&&
   r.refs.some(ref=>sizeMatches(b,{...r,refs:[ref]},model)))).map(r=>r.annotation.id);
}

// Recompute the associations from the resolved references every time. A stale factId,
// an annotation name or a coincident numerical value alone is never coverage.
export function auditManufacturingCoverage(model,computedSheets){
 const coverage=[],issues=[],records=[];
 const fix=(feature,kind,code,severity,message,annotationIds=[])=>{
  issues.push({featureId:feature.id,factId:kind?feature.id+':'+kind:undefined,code,severity,message,annotationIds});
 };
 for(const unknown of model.unknowns)issues.push({severity:'error',...unknown});
 for(const sheet of computedSheets)for(const a of sheet.features??[]){
  if(!visible(a,sheet)||a.state!=='Resolved'||a.overrideValue)continue;
  if(a.documentRole==='reference')continue;
  const refs=a.refs??[];
  const view=sheet.views.find(v=>v.id===(a.viewId??refs[0]?.view?.id));
  if(!view||view.concealed||refs.some(r=>!vRefVisible(r)))continue;
  const rec={annotation:a,sheetId:sheet.id,refs,view};
  rec.linear=linear(rec);
  records.push(rec);
 }
 const features=new Map(model.features.map(f=>[f.id,f])),facts=new Map(model.facts.map(f=>[f.id,f])),evidence=new Map();
 const set=(id,values,derived=false)=>{
  const selected=[...new Set(values)];
  if(!selected.length||!facts.has(id))return;
  const previous=evidence.get(id);
  if(previous){previous.evidence=[...new Set([...previous.evidence,...selected])];if(!derived)previous.status='covered';}
  else evidence.set(id,{evidence:selected,status:derived?'derived':'covered'});
 };
 const planes=new Map(model.planes.map(p=>[p.id,p]));
 stationsEvidence(model.facts,records,planes,set,issues);
 for(const fact of model.facts.filter(f=>f.kind==='local-plane')){
  for(const sheet of computedSheets)for(const view of sheet.views){
   if(view.concealed)continue;
   const requirements=planarFaceWitnesses(fact,view);
   if(!requirements.length)continue;
   const matches=requirements.map(pair=>records.find(r=>r.sheetId===sheet.id&&r.view===view&&r.linear&&
    r.annotation.mode===pair.mode&&near(r.annotation.value,pair.value)&&
    pair.points.every(point=>r.linear.points.some(actual=>distance(point,actual)<EPS))));
   if(matches.every(Boolean))set(fact.id,matches.map(r=>r.annotation.id));
  }
 }
 const sizeRows=new Map();
 const locationsById=locatedCenters(model.features.filter(f=>f.kind==='hole'),records,model);
 for(const f of model.features){
  if(f.kind==='cone'){
   const endFacts=['minor-diameter','major-diameter'];
   for(const [i,end] of f.ends.entries()){
    if(end.radiusMm<EPS)continue;
    const matches=records.filter(r=>r.annotation.type==='dimension'&&
     (r.annotation.mode==='diametral'||r.annotation.mode==='auto'&&r.refs.length===1)&&near(r.annotation.value,2*end.radiusMm)&&
     conicalRimWitnesses(f,r.view,i).some(w=>w.edge.id===r.refs[0]?.edge.id));
    set(f.id+':'+endFacts[i],matches.map(r=>r.annotation.id));
   }
   const angle=records.filter(r=>{
    if(r.annotation.mode!=='angle'||!near(r.annotation.value,f.includedAngleDeg))return false;
    const pair=coneAngleWitnesses(f,r.view);
    return pair&&[pair.first,pair.second].every(edge=>r.refs.some(ref=>ref.edge.id===edge.id));
   });
   set(f.id+':included-angle',angle.map(r=>r.annotation.id));
   const axial=records.filter(r=>{
    if(!r.linear||!parallel(r.linear.direction,f.axis)||!near(r.annotation.value,f.lengthMm))return false;
    const sides=coneFlanks(f,r.view);
    return sides?.some(([p,q])=>[r.linear.points,[...r.linear.points].reverse()].some(([a,b])=>distance(a,p)<EPS&&distance(b,q)<EPS));
   });
   const endSizes=endFacts.filter((_,i)=>f.ends[i].radiusMm>EPS).map(k=>evidence.get(f.id+':'+k));
   if(axial.length&&endSizes.every(Boolean))set(f.id+':included-angle',[...endSizes.flatMap(s=>s.evidence),...axial.map(r=>r.annotation.id)],true);
   const baseFacts=model.facts.filter(fact=>fact.kind==='plane-spacing'&&parallel(fact.axis,f.axis)&&f.ends.some(e=>
    [fact.fromMm,fact.toMm].some(t=>near(t,dot(e.point,fact.axis)))));
   set(f.id+':axial-location',baseFacts.flatMap(b=>evidence.get(b.id)?.evidence??[]),true);
   continue;
  }
  if(f.kind==='chamfer'){
   set(f.id+':chamfer',records.filter(r=>r.annotation.mode==='chamfer'&&r.refs.some(ref=>ref.edge.chamfer?.featureId===f.sourceFeatureId)).map(r=>r.annotation.id));
   continue;
  }
  const sizes=records.filter(r=>isSize(r,f,model));sizeRows.set(f.id,sizes);
  set(f.id+(f.kind==='round'?':radius':':diameter'),sizes.map(r=>r.annotation.id));
  const multiple=sizes.filter(r=>countLabel(r)>1);
  for(const r of multiple)if(!model.patterns.some(p=>p.memberIds.includes(f.id)&&p.count===countLabel(r)))fix(f,'diameter','UnprovenHoleGroup','error','The grouped callout is not supported by a verified pattern with this number of matching holes.',[r.annotation.id]);
  if(f.kind!=='hole'&&f.kind!=='cylindrical-step')continue;
  const depths=records.filter(r=>depthWitness(r,f)).map(r=>r.annotation.id);
  set(f.id+':depth',depths);
  if(f.kind!=='hole')continue;
  const locations=locationsById.get(f.id);
  if(locations.length){
   const seed=Math.abs(f.axis[0])<.9?[1,0,0]:[0,1,0],firstAxis=unit(sub(seed,scale(f.axis,dot(f.axis,seed))));
   const ordered=[...locations].sort((a,b)=>Math.abs(dot(b.direction,firstAxis))-Math.abs(dot(a.direction,firstAxis)));
   const k=Math.abs(dot(ordered[0].direction,firstAxis))<EPS?'v':'u';
   set(f.id+':location-'+k,ordered[0].ids,ordered[0].ids.length>1);
   const other=ordered.find(e=>!parallel(e.direction,ordered[0].direction));
   if(other)set(f.id+':location-'+(k==='u'?'v':'u'),other.ids,other.ids.length>1);
  }
  const through=sizes.filter(throughLabel).map(r=>r.annotation.id);
  if(f.termination==='through'){
   set(f.id+':termination',through);
   set(f.id+':termination',computedSheets.flatMap(s=>throughSection(s,f)),true);
  }else{
   if(through.length)fix(f,'termination','ContradictoryTermination','error','The drawing says THROUGH but the final solid does not establish this hole as through.',through);
   if(f.termination==='blind')set(f.id+':termination',depths,true);
  }
 }
 // A counterbore shoulder requires a second measured coaxial bore. A single
 // depth number does not identify either the smaller diameter or its end.
 for(const f of model.features.filter(f=>f.kind==='hole'&&f.termination==='stepped')){
  const steps=f.ends.filter(e=>e.kind==='shoulder');
  const companions=steps.map(e=>model.features.find(b=>b!==f&&b.kind==='hole'&&parallel(f.axis,b.axis)&&
    Math.hypot(...cross(sub(f.center,b.center),f.axis))<EPS&&
    b.ends.some(be=>be.faceId===e.faceId&&distance(be.point,e.point)<EPS)));
  if(!steps.length||companions.some(b=>!b))continue;
  const needed=[f,...companions].flatMap(b=>[b.id+':depth',b.id+':diameter']);
  const entries=needed.map(id=>evidence.get(id));
  if(entries.every(Boolean))set(f.id+':termination',entries.flatMap(e=>e.evidence),true);
 }
 for(const pattern of model.patterns){
  const rows=pattern.memberIds.flatMap(id=>sizeRows.get(id)??[]).filter(r=>{
   if(countLabel(r)!==pattern.count)return false;
   const groupView=r.view.detail?computedSheets.find(s=>s.id===r.sheetId)?.views.find(v=>v.id===r.view.parentViewId&&!v.concealed):r.view;
   if(!groupView||!pattern.memberIds.every(id=>circularWitnesses(features.get(id),groupView,model).length))return false;
   return !r.view.detail||records.some(mark=>mark.view===groupView&&mark.annotation.type==='centerline'&&pattern.memberIds.every(id=>
    circularWitnesses(features.get(id),groupView,model).some(w=>mark.refs.some(ref=>ref.edge.id===w.edge.id))));
  }),ids=rows.map(r=>r.annotation.id);
  set(pattern.id+':count',ids);
  const angular=angularPitchEvidence(pattern,records,rows,features,model);
  if(angular)set(pattern.id+':angular-pitch',angular.ids,true);
  const members=pattern.memberIds.map(id=>features.get(id));
  if(pattern.kind==='circular'&&members.every(f=>f?.termination==='blind'&&near(f.lengthMm,members[0].lengthMm))){
   const grouped=records.filter(r=>Number(r.annotation.postext?.match(/\(\s*[×x]\s*(\d+)\s*\)/i)?.[1])===pattern.count&&
    members.some(f=>depthWitness(r,f))).map(r=>r.annotation.id);
   for(const f of members){set(f.id+':depth',grouped,true);set(f.id+':termination',grouped,true);}
  }
  const pitch=records.filter(r=>matchesPitch(pattern,r,features,model)).map(r=>r.annotation.id);
  set(pattern.id+':pitch',pitch);
  for(const id of pattern.memberIds){
   set(id+':diameter',ids,true);
   if(features.get(id).termination==='through')set(id+':termination',rows.filter(throughLabel).map(r=>r.annotation.id),true);
  }
  const fullyLocated=pattern.memberIds.map(id=>['diameter','location-u','location-v'].map(k=>evidence.get(id+':'+k)));
  if(fullyLocated.every(rows=>rows.every(Boolean))){
   const locEvidence=fullyLocated.flat().flatMap(r=>r.evidence);
   set(pattern.id+':count',locEvidence,true);
   set(pattern.id+(pattern.kind==='circular'?':angular-pitch':':pitch'),locEvidence,true);
  }
  if(!ids.length||!pitch.length&&!angular?.centerLocated)continue;
  const resolvedMember=pattern.memberIds.find(id=>evidence.has(id+':location-u')&&evidence.has(id+':location-v'));
  if(!resolvedMember)continue;
  const locationIds=['u','v'].flatMap(k=>evidence.get(resolvedMember+':location-'+k).evidence);
  const directionShown=angular?.centerLocated||rows.some(r=>r.view.frame&&[r.view.frame.right,r.view.frame.up].some(a=>parallel(a,pattern.direction)));
  if(directionShown)for(const id of pattern.memberIds)for(const k of ['u','v'])if(!evidence.has(id+':location-'+k))set(id+':location-'+k,[...locationIds,...ids,...pitch,...(angular?.ids??[])],true);
 }
 for(const fact of model.facts){
  const result=evidence.get(fact.id)??{status:'missing',evidence:[]};
  coverage.push({...fact,factId:fact.id,...result});
  if(result.status==='missing'&&fact.required){
   const feature=features.get(fact.featureId);
   const candidates=feature?.axis?computedSheets.flatMap(s=>s.views.filter(v=>!v.concealed&&circularWitnesses(feature,v).length).map(v=>v.id)):[];
   issues.push({code:'MissingManufacturingFact',severity:'error',featureId:fact.featureId,factId:fact.id,message:fact.label+' is not established on this drawing.',
    ...(candidates.length?{viewId:candidates[0]}:{}),annotationIds:[]});
  }
 }
 for(const issue of redundantDimensions(records))if(!issues.some(existing=>existing.code===issue.code&&existing.annotationIds?.some(id=>id===issue.annotationIds.at(-1))))issues.push(issue);
 return {coverage,issues};
}

function vRefVisible(ref){return ref.edge&&ref.view?.visible?.some(e=>e.id===ref.edge.id);}
