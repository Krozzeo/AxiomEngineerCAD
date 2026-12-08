import {hash} from '../native/schema.mjs';
import {circularWitnesses,conicalRimWitnesses} from './manufacturing.mjs';
import {planarFaceWitnesses} from './planar-witnesses.mjs';

export const dot = (a,b) => a.reduce((n,x,i)=>n+x*b[i],0);
export const distance = (a,b) => Math.hypot(...a.map((x,i)=>x-b[i]));
export function viewId(id,suffix) {
  const full=id+'-'+suffix;
  return full.length<=96?full:'vp-'+hash(full).slice(7);
}
const cube=['front','top','right','left','bottom','back'];
const cap = s => s[0].toUpperCase()+s.slice(1);
const directionKey = v => v.map(x=>Math.round(x*1e6)/1e6).join(',');
const unit = v => {const l=Math.hypot(...v);return v.map(x=>x/l);};
function rightVector(normal) {
  const ref=Math.abs(normal[0])<.88?[1,0,0]:[0,1,0];
  return unit(ref.map((x,i)=>x-normal[i]*dot(normal,ref)));
}
export function projectionCandidates(id,model) {
  const definitions=cube.concat('isometric').map(orientation=>({
    id:viewId(id,orientation),name:cap(orientation),orientation,originMm:[0,0],scale:[1,1],hiddenLines:false,border:false
  }));
  const seen=new Set();
  const largestPlaneArea=Math.max(1,...(model.planes??[]).map(p=>p.areaMm2));
  const slots=[...model.features.filter(f=>f.axis).map(f=>({normal:f.axis,importance:f.kind==='hole'?2:1})),
    ...(model.planes??[]).map(p=>({normal:p.normal,importance:p.areaMm2/largestPlaneArea}))];
  for(const {normal} of slots.sort((a,b)=>b.importance-a.importance)) {
    if(Math.max(...normal.map(Math.abs))>1-1e-7)continue;
    for(const dir of [normal,normal.map(n=>-n)]) {
      const key=directionKey(dir);if(seen.has(key)||seen.size>=12)continue;
      seen.add(key);
      definitions.push({id:viewId(id,'aux-'+seen.size),name:'Auxiliary '+seen.size,orientation:'custom',
        direction:dir,right:rightVector(dir),originMm:[0,0],scale:[1,1],hiddenLines:false,border:false});
    }
  }
  return definitions;
}
export function projectPoint(world,view) {
  return [dot(world,view.frame.right),dot(world,view.frame.up)].map((x,i)=>x-view.projectionOriginMm[i]-(view.detailOffsetMm?.[i]??0));
}
export function stationAxis(axis,view) {
  const x=dot(axis,view.frame.right),y=dot(axis,view.frame.up);
  if(Math.abs(x)>1-1e-6)return {index:0,sign:Math.sign(x)};
  if(Math.abs(y)>1-1e-6)return {index:1,sign:Math.sign(y)};
  return null;
}
function area(v){return (v.bounds[2]-v.bounds[0])*(v.bounds[3]-v.bounds[1]);}
function viewInformation(v,m) {
  const support=new Set();
  for(const feature of m.features) {
    if(feature.kind==='cone'){
      for(const [i,end] of feature.ends.entries())if(end.radiusMm>0&&conicalRimWitnesses(feature,v,i).length)support.add(feature.id+'/rim'+i);
      continue;
    }
    if(!feature.axis||!Number.isFinite(feature.radiusMm))continue;
    const witnesses=circularWitnesses(feature,v,m);
    if(witnesses.length)support.add(feature.id);
    if(feature.kind==='hole'&&feature.termination==='blind'&&witnesses.some(w=>feature.ends[w.endIndex]?.kind==='open'))support.add(feature.id+'/entry');
  }
  for(const f of m.facts){
    if(f.kind==='plane-spacing'&&stationAxis(f.axis,v)||f.kind==='local-plane'&&planarFaceWitnesses(f,v).length)support.add(f.id);
  }
  for(const e of v.visible)if(e.chamfer?.featureId)support.add('finish/'+e.chamfer.featureId);
  return support;
}
function weight(fact){
  return fact.endsWith('/entry')?4:1;
}
function union(set,other){for(const v of other)set.add(v);}
function gains(set,other){let n=0;for(const v of other)if(!set.has(v))n+=weight(v);return n;}
export function rankCompositions(probes,model,input) {
  const views=probes.filter(v=>v.orientation!=='isometric'),iso=probes.find(v=>v.orientation==='isometric');
  const turning=model.features.find(f=>f.id===model.turningFeatureId);
  const ring=turning&&model.patterns?.find(p=>p.kind==='circular'&&Math.abs(dot(p.direction,turning.axis))>1-1e-7&&Math.abs(p.count*p.angleDeg-360)<1e-5);
  const info=new Map(views.map(v=>[v.id,viewInformation(v,model)]));
  const maxArea=Math.max(1,...views.map(area)),candidates=[];
  const signature=v=>new Set(v.visible.map(e=>JSON.stringify([e.sourceType,e.points[0].map(x=>+x.toFixed(4)),e.points.at(-1).map(x=>+x.toFixed(4)),e.circle?.radius])));
  for(const primary of views.filter(v=>!input.primaryView||v.orientation===input.primaryView)){
    const support=new Set(info.get(primary.id)),chosen=[primary];
    const add=v=>{if(v&&!chosen.includes(v)){chosen.push(v);union(support,info.get(v.id)??[]);}};
    const radial=ring&&input.views===undefined&&input.sectionThroughCircles!==false&&Math.abs(dot(primary.frame.normal,turning.axis))>1-1e-7;
    const targets=radial?ring.memberIds.flatMap(id=>{
      const feature=model.features.find(f=>f.id===id),edge=feature&&circularWitnesses(feature,primary,model)[0]?.edge;
      return edge?[{feature,edge}]:[];
    }):[];
    let axialCut=null;
    if(radial&&targets.length===ring.count){
      const center=projectPoint(turning.center,primary);
      const cuts=targets.map(({edge})=>{
        const tangent=unit(edge.circle.center.map((x,i)=>x-center[i])),normal2D=[-tangent[1],tangent[0]];
        const members=targets.filter(t=>Math.abs(dot(t.edge.circle.center.map((x,i)=>x-center[i]),normal2D))<1e-5);
        return {baseViewId:primary.id,pointMm:center,normal2D,featureIds:members.map(t=>t.feature.id),axisFeatureId:turning.id};
      });
      axialCut=cuts.sort((a,b)=>b.featureIds.length-a.featureIds.length||
       Math.abs(b.normal2D[0])-Math.abs(a.normal2D[0]))[0];
    }
    if(input.views!==undefined) {
      for(const name of input.views)add(probes.find(v=>v.orientation===name));
    } else if(axialCut){
      for(const fact of model.facts.filter(f=>f.kind==='plane-spacing'&&Math.abs(dot(f.axis,turning.axis))>1-1e-7))support.add(fact.id);
      if(iso)add(iso);
    } else {
      while(true) {
        const ranked=views.filter(v=>!chosen.includes(v)).map(v=>({view:v,gain:gains(support,info.get(v.id))}))
          .filter(v=>v.gain>0).sort((a,b)=>b.gain-a.gain||area(b.view)-area(a.view));
        if(!ranked.length)break;
        add(ranked[0].view);
      }
      // A side view exposes the axial extent even for a smooth turned body.
      if(!chosen.some(v=>Math.abs(dot(primary.frame.normal,v.frame.normal))<.01)) {
        const side=views.filter(v=>Math.abs(dot(primary.frame.normal,v.frame.normal))<.01)
          .sort((a,b)=>b.visible.length-a.visible.length||area(b)-area(a))[0];
        add(side);
      }
      if(iso&&(model.features.some(f=>f.kind==='hole')||chosen.length>2||signature(primary).size>8))add(iso);
    }
    if(input.thicknessView)add(probes.find(v=>v.orientation===input.thicknessView));
    const cutGroups=axialCut?[axialCut,...sectionsFor([primary],{...model,features:model.features.filter(f=>!ring.memberIds.includes(f.id))},input.sectionThroughCircles)]:
     sectionsFor(chosen.filter(v=>v.orientation!=='isometric'),model,input.sectionThroughCircles);
    const primaryScore=[...info.get(primary.id)].reduce((n,f)=>n+weight(f),0);
    const score=[...support].reduce((n,f)=>n+weight(f),0)*15 + primaryScore*3 + area(primary)/maxArea*4
      + Math.min(1,primary.visible.length/(primary.visible.length+primary.hidden.length||1))*2
      - chosen.length*1.5 - cutGroups.length - (primary.orientation==='custom'?.75:0)+(axialCut?45:0);
    candidates.push({primary,views:chosen,cutGroups,score,support:[...support].sort()});
  }
  return candidates.sort((a,b)=>b.score-a.score||cube.indexOf(a.primary.orientation)-cube.indexOf(b.primary.orientation));
}
function sectionsFor(views,model,explicit) {
  if(explicit===false)return [];
  const holes=model.features.filter(f=>f.kind==='hole'||f.kind==='cone'&&f.form!=='taper'),available=new Set(holes
    .filter(f=>explicit||f.kind==='cone'||f.termination!=='through').map(f=>f.id)),sections=[];
  for(const view of views){
    const targets=holes.filter(f=>available.has(f.id)).map(feature=>{
      const witness=feature.kind==='cone'?conicalRimWitnesses(feature,view,1)[0]:circularWitnesses(feature,view,model)[0];
      return witness&&{feature,edge:witness.edge,point:witness.edge.circle.center};
    }).filter(Boolean);
    const unique=targets.filter((t,i)=>!targets.slice(0,i).some(u=>distance(t.point,u.point)<1e-6));
    while(unique.length) {
      let best=null;
      // A cut through this seed is mandatory. Score the distinct directions through
      // it, then continue with uncovered bores rather than enumerating every triple.
      for(const seed of unique.slice(0,1)){
        const along=unique.filter(t=>distance(seed.point,t.point)>1e-6).map(t=>unit(t.point.map((n,i)=>n-seed.point[i])));
        const tangents=[...new Map([[1,0],[0,1],...along].map(t=>[directionKey(t[0]<0?t.map(x=>-x):t),t])).values()];
        for(const tangent of tangents){
          const normal=[-tangent[1],tangent[0]],matches=unique.filter(t=>Math.abs(dot(t.point.map((n,i)=>n-seed.point[i]),normal))<1e-5);
          const merit=matches.length*4+Math.max(Math.abs(tangent[0]),Math.abs(tangent[1]));
          if(!best||merit>best.merit)best={seed,normal,matches,merit};
        }
      }
      const featureIds=targets.filter(t=>Math.abs(dot(t.point.map((n,i)=>n-best.seed.point[i]),best.normal))<1e-5).map(t=>t.feature.id);
      sections.push({baseViewId:view.id,pointMm:best.seed.point,normal2D:best.normal,
        reference:{viewId:view.id,edgeId:best.seed.edge.id,point:'center'},featureIds});
      for(const id of featureIds)available.delete(id);
      for(const match of best.matches)unique.splice(unique.indexOf(match),1);
    }
  }
  return sections;
}
export function summarizeComposition(c) {
  return {primaryView:c.primary.name,viewCount:c.views.length,views:c.views.slice(0,12).map(v=>v.name),recognizedEvidence:c.support.length,
    sectionCount:c.cutGroups.length,sectionTargets:c.cutGroups.slice(0,4).map(s=>s.featureIds.slice(0,4))};
}
