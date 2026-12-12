import {annotationState,referencePoint} from './features.mjs';
import {viewPaper,paperBounds} from './style.mjs';
import {circularWitnesses,conicalRimWitnesses,coneAngleWitnesses} from './manufacturing.mjs';
import {viewId,stationAxis,projectPoint,dot,distance} from './composition-views.mjs';
import {planarFaceWitnesses,planarAngleWitness} from './planar-witnesses.mjs';

const EPS=1e-5;
const linearModes=['horizontal','vertical'];
const ref=(v,e,point)=>({viewId:v.id,edgeId:e.id,point});
const circular=f=>f.axis&&Number.isFinite(f.radiusMm);
const unique=a=>[...new Set(a)];
function endPoints(view){
  const out=[];
  for(const e of view.visible){
    if(e.circle?.full)continue;
    for(const [point,p] of [['a',e.points[0]],['b',e.points.at(-1)]]){
      out.push({edge:e,point,p,reference:ref(view,e,point)});
    }
  }
  return out;
}
function positionDimension(view,refs,mode,index){
  const edges=refs.map(r=>view.visible.find(e=>e.id===r.edgeId));
  const pts=edges.map((e,i)=>viewPaper(view,referencePoint(e,refs[i].point)));
  const b=paperBounds(view),level=9+7*Math.floor(index/2),other=index%2===1;
  if(mode==='horizontal')return [(pts[0][0]+pts.at(-1)[0])/2,other?b[1]-level:b[3]+level];
  if(mode==='vertical')return [other?b[2]+level:b[0]-level,(pts[0][1]+pts.at(-1)[1])/2];
  if(mode==='distance')return [(pts[0][0]+pts.at(-1)[0])/2+level,(pts[0][1]+pts.at(-1)[1])/2+level];
  const nearest=pts[0],right=nearest[0]>=view.originMm[0];
  return [right?b[2]+4:b[0]-19,nearest[1]+(other?-1:1)*level];
}
function farBoundary(view,axis,desired,near){
  const points=endPoints(view),bestSign=Math.sign(desired),at=view.bounds[axis+(bestSign>0?2:0)];
  const atStation=points.filter(w=>Math.abs(w.p[axis]-at)<EPS && w.edge.sourceType==='LINE');
  atStation.sort((a,b)=>Math.abs(a.p[1-axis]-near[1-axis])-Math.abs(b.p[1-axis]-near[1-axis]));
  return atStation[0]?.reference;
}
function stationPair(view,fact,model){
  const aligned=stationAxis(fact.axis,view);if(!aligned)return null;
  const {index,sign}=aligned;
  const station=s=>s*sign-view.projectionOriginMm[index],pts=endPoints(view);
  const witnessesAt=(s,ids)=>{
    const faces=(model.planes??[]).filter(p=>ids?.includes(p.id));
    const ranked=pts.filter(w=>Math.abs(w.p[index]-station(s))<EPS).map(w=>{
      const centers=faces.map(p=>projectPoint(p.point,view));
      const appearance=w.edge.sourceType==='LINE' && Math.abs(w.edge.points[0][index]-w.edge.points.at(-1)[index])<EPS;
      const off=centers.length?Math.min(...centers.map(p=>Math.abs(p[1-index]-w.p[1-index]))):0;
      return {...w,penalty:(appearance?0:6)+off*.02};
    });
    return ranked.sort((a,b)=>a.penalty-b.penalty).slice(0,6);
  };
  let best;
  for(const a of witnessesAt(fact.fromMm,fact.fromPlaneIds))for(const b of witnessesAt(fact.toMm,fact.toPlaneIds)){
    const score=a.penalty+b.penalty+Math.abs(a.p[1-index]-b.p[1-index])*.1+(view.section?2:0);
    if(!best||score<best.score)best={view,refs:[a.reference,b.reference],mode:linearModes[index],score};
  }
  return best;
}
function depthPair(view,feature){
  const aligned=stationAxis(feature.axis,view);if(!aligned)return;
  const i=aligned.index,j=1-i,pts=endPoints(view),ends=feature.ends.map(e=>projectPoint(e.point,view));
  if(ends.length!==2)return;
  let best;
  for(const side of [-1,1]){
    const choices=ends.map(end=>pts.filter(w=>Math.abs(w.p[i]-end[i])<EPS &&
      Math.abs(w.p[j]-(end[j]+side*feature.radiusMm))<EPS));
    if(choices.some(a=>!a.length))continue;
    const refs=choices.map(c=>c[0].reference);
    const score=view.section?0:3;
    if(!best||score<best.score)best={view,refs,mode:linearModes[i],score};
  }
  return best;
}
function circleBest(feature,views,model){
  const choices=[];
  for(const [order,v] of views.entries()){
    if(v.section||v.orientation==='isometric')continue;
    for(const witness of circularWitnesses(feature,v,model)){
      const entry=feature.ends?.[witness.endIndex]?.kind==='open';
      choices.push({view:v,edge:witness.edge,endIndex:witness.endIndex,score:(entry?0:2)+order*.02-(v.detail ? 0.8 : 0)});
    }
  }
  return choices.sort((a,b)=>a.score-b.score)[0];
}
export function defineDrawingDimensions(id,views,primary,model,graph,input){
  const features=[],warnings=[],ranks=new Map(),idsByKind=(f,...kinds)=>model.facts.filter(q=>q.featureId===f.id&&kinds.includes(q.kind)).map(q=>q.id);
  const fields=new Set(input.dimensions),want=(...intents)=>!input.dimensions||intents.some(k=>fields.has(k));
  const infoViews=[primary,...views.filter(v=>v!==primary&&v.orientation!=='isometric')];
  const circularViews=new Map(model.features.filter(circular).map(f=>[f.id,circleBest(f,infoViews,model)]));
  const seen=new Map();
  function add(name,mode,view,refs,factIds,extra={}){
    if(!refs?.length||!view)return;
    const k=JSON.stringify([mode,refs.map(r=>[r.edgeId,r.point]).sort(),view.id]);
    if(seen.has(k)){const prev=seen.get(k);prev.manufacturingFactIds=unique([...prev.manufacturingFactIds,...factIds]).slice(0,128);return prev;}
    const group=view.id+':'+mode,slot=ranks.get(group)??0;
    const actual={id:viewId(id,'dim-'+features.length),type:'dimension',name,viewId:view.id,
      positionMm:positionDimension(view,refs,mode,slot),references:refs,mode,reference:false,
      customDimension:false,documentRole:'requirement',valueSource:extra.parameterId?'parameter':'measurement',
      manufacturingFactIds:unique(factIds).slice(0,128),...extra};
    const resolved=annotationState(actual,views,graph.parameters);
    if(resolved.state!=='Resolved'){
      warnings.push({intent:name,message:'Witnesses require repair: '+resolved.state,viewId:view.id});return;
    }
    ranks.set(group,slot+1);features.push(actual);seen.set(k,actual);return actual;
  }
  const centerKeys=new Set();
  function centerMark(view,edges,kind='individual',origin=null){
    const references=[...(origin?[ref(view,origin,'center')]:[]),...edges.map(e=>ref(view,e,'center'))];
    const key=view.id+'-'+edges.map(e=>e.id).sort().join('/');
    if(centerKeys.has(key))return;
    const feature={id:viewId(id,'center-'+features.length),name:'Center marks',type:'centerline',viewId:view.id,
      positionMm:viewPaper(view,edges[0].circle.center),references,centerMode:kind};
    if(annotationState(feature,views,graph.parameters).state==='Resolved'){features.push(feature);centerKeys.add(key);}
  }
  for(const fact of model.facts.filter(f=>f.kind==='local-plane')){
    const choices=infoViews.map(view=>({view,pairs:planarFaceWitnesses(fact,view)})).filter(x=>x.pairs.length);
    const best=choices.sort((a,b)=>a.pairs.length-b.pairs.length)[0];
    if(best){for(const pair of best.pairs)add('Local face location',pair.mode,best.view,pair.references,[fact.id]);const angle=planarAngleWitness(fact,best.view);if(angle)add('Local face angle','angle',best.view,angle,[fact.id],{angularType:'acute'});}
  }
  for(const fact of model.facts.filter(f=>f.kind==='plane-spacing')){
    const options=infoViews.filter(v=>!v.detail).map(v=>stationPair(v,fact,model)).filter(Boolean);
    const byPriority=v=>v===primary?0:1;
    options.sort((a,b)=>byPriority(a.view)-byPriority(b.view)||a.score-b.score);
    const preferredThickness=options.find(o=>input.thicknessView&&o.view.id===viewId(id,input.thicknessView));
    const pair=stationAxis(fact.axis,primary)?options[0]:preferredThickness??options[0];
    if(!pair)continue;
    const axis=pair.mode==='horizontal'?0:1;
    const isPrimary=stationAxis(fact.axis,primary),span=pair.view.bounds[axis+2]-pair.view.bounds[axis];
    const envelope=Math.abs(span-fact.valueMm)<EPS;
    const intent=isPrimary?(envelope?(axis?'overall-height':'overall-width'):'profile-edges'):(envelope?'thickness':'profile-edges');
    if(!want(intent))continue;
    const name=envelope?(isPrimary?(axis?'Overall height':'Overall width'):'Thickness'):(axis?'Profile height':'Profile width');
    add(name,pair.mode,pair.view,pair.refs,[fact.id]);
  }
  const idsKnown=(f,...kinds)=>unique([...idsByKind(f,...kinds),...kinds.map(k=>f.id+':'+k).filter(id=>model.facts.some(f=>f.id===id))]);
  const allocated=new Set();
  const patterns=model.patterns??[];
  const patternNodes=new Map();
  for(const group of patterns){
    if(!['linear','circular'].includes(group.kind)||!group.memberIds?.length)continue;
    const members=group.memberIds.map(id=>model.features.find(f=>f.id===id));
    if(members.some(f=>!f||f.kind!=='hole'))continue;
    if(!members.every(f=>f.termination===members[0].termination&&f.termination!=='unknown'&&Math.abs(f.lengthMm-members[0].lengthMm)<EPS&&Math.abs(f.radiusMm-members[0].radiusMm)<EPS))continue;
    // Find a view where the entire physical group is visible in true size.
    const shared=infoViews.filter(v=>!v.section&&!v.detail).map(view=>({view,
      nodes:members.map(f=>({f,edge:circularWitnesses(f,view,model)[0]?.edge}))})).find(x=>x.nodes.every(n=>n.edge?.circle.full));
    if(!shared||shared.nodes.length>32)continue;
    const {view,nodes}=shared;
    const linear=group.kind==='linear',equalCircle=!linear&&Math.abs(group.angleDeg*nodes.length-360)<EPS;
    if(linear)nodes.sort((a,b)=>dot(a.f.center,group.direction)-dot(b.f.center,group.direction));
    else if(equalCircle&&model.turningFeatureId){const center=projectPoint(group.origin,view);const aligned=n=>Math.min(...n.edge.circle.center.map((x,i)=>Math.abs(x-center[i])));nodes.sort((a,b)=>aligned(a)-aligned(b));}
    patternNodes.set(group.id,{view,nodes,linear,equalCircle});
    if(want('circular-diameters')){
      const type=members[0].termination,extra={pretext:nodes.length+'×',postext:(type==='through'?' THRU':'')+(equalCircle?' EQ SP 360°':'')};
      const enlarged=nodes.map(n=>circleBest(n.f,infoViews,model)).find(c=>c?.view.detail);
      const calloutView=enlarged?.view??view,calloutEdge=enlarged?.edge??nodes[0].edge;
      add('Circular diameter','diametral',calloutView,[ref(calloutView,calloutEdge,'curve')],members.flatMap(f=>idsKnown(f,'diameter',...(type==='through'?['termination']:[]))),extra);
      nodes.forEach(n=>allocated.add(n.f.id));
    }
    const axisFeature=!linear&&model.features.find(f=>f.id===model.turningFeatureId);
    const origin=axisFeature&&circularWitnesses(axisFeature,view,model).map(w=>w.edge).find(e=>
      distance(e.circle.center,projectPoint(group.origin,view))<EPS);
    centerMark(view,nodes.map(n=>n.edge),linear?'linear':origin?'circular-center':'circular',origin);
    if(linear&&want('circular-spacing')&&nodes.length>1){
      const axis=stationAxis(group.direction,view),mode=axis?linearModes[axis.index]:'distance';
      const repeat=graph.features.find(f=>f.id===group.sourceFeatureId)?.data?.repeat;
      const total=repeat?.distribution==='total',destination=total?nodes.at(-1):nodes[1];
      const parameter=graph.parameters.find(p=>p.id===repeat?.offsetMmParameterId && Math.abs(p.value-(total?(nodes.length-1)*group.pitchMm:group.pitchMm))<EPS);
      add(total?'Circular pattern span':'Circular center spacing',mode,view,[ref(view,nodes[0].edge,'center'),ref(view,destination.edge,'center')],
        model.facts.filter(f=>f.featureId===group.id).map(f=>f.id),{...(parameter?{parameterId:parameter.id}:{}),...(nodes.length>2?{postext:total?' / '+(nodes.length-1)+' EQ SP':' TYP'}:{})});
    }
  }
  function locate(f,view,edge,patterned){
    const outer=model.features.filter(p=>p.id!==f.id&&['boss','cylindrical-step'].includes(p.kind)&&p.radiusMm>f.radiusMm&&Math.abs(dot(p.axis,f.axis))>.999999)
      .map(p=>({p,edge:circularWitnesses(p,view,model)[0]?.edge})).filter(p=>p.edge)
      .sort((a,b)=>distance(a.edge.circle.center,edge.circle.center)-distance(b.edge.circle.center,edge.circle.center))[0];
    if(outer&&distance(outer.edge.circle.center,edge.circle.center)<EPS){centerMark(view,[outer.edge,edge],'coaxial');return;}
    for(let i=0;i<2;i++){
      const pt=edge.circle.center,datum=outer?ref(view,outer.edge,'center'):farBoundary(view,i,i===0?-1:1,pt);
      if(!datum)continue;
      const d=view.visible.find(e=>e.id===datum.edgeId),p=referencePoint(d,datum.point);
      if(Math.abs(p[i]-pt[i])<EPS){if(outer)centerMark(view,[outer.edge,edge],'linear');continue;}
      add((patterned?'First circular center ':'Circular center ')+(i?'Y':'X'),linearModes[i],view,[datum,ref(view,edge,'center')],idsKnown(f,i?'location-v':'location-u'));
    }
  }
  const locationDone=new Set();
  if(want('circular-locations'))for(const {nodes,view,linear,equalCircle} of patternNodes.values()){
    locate(nodes[0].f,view,nodes[0].edge,true);
    // A tilted step is only located by center pitch if its direction is otherwise constrained.
    const segment=nodes.at(-1).edge.circle.center.map((a,i)=>a-nodes[0].edge.circle.center[i]);
    if(linear&&segment.some(x=>Math.abs(x)<EPS)&&want('circular-spacing'))nodes.forEach(n=>locationDone.add(n.f.id));
    else if(equalCircle&&model.turningFeatureId)nodes.forEach(n=>locationDone.add(n.f.id));else locationDone.add(nodes[0].f.id);
  }
  for(const f of model.features.filter(circular)){
    const candidate=circularViews.get(f.id);if(!candidate)continue;
    const {view,edge}=candidate,isHole=f.kind==='hole',round=f.kind==='round',turning=f.kind==='boss'||f.kind==='cylindrical-step';
    if(want('circular-diameters')&&!allocated.has(f.id)&&!round&&(isHole||turning)){
      const thru=isHole&&f.termination==='through';
      add(isHole?'Circular diameter':'Outside diameter','diametral',view,[ref(view,edge,'curve')],idsKnown(f,'diameter',...(thru?['termination']:[])),thru?{postext:' THRU'}:{});
    }
    if(round&&want('arc-radii')){
      const p=graph.parameters.find(p=>graph.features.some(k=>k.data?.finishing?.kind==='fillet'&&k.data.finishing.parameterId===p.id&&k.id===f.sourceFeatureId)&&Math.abs(p.value-f.radiusMm)<EPS);
      add('Arc radius','radial',view,[ref(view,edge,'curve')],idsKnown(f,'radius'),p?{parameterId:p.id}:{});
    }
    if(isHole&&!locationDone.has(f.id)&&want('circular-locations')){
      const location=view.detail?circleBest(f,infoViews.filter(v=>!v.detail),model):candidate;
      if(location)locate(f,location.view,location.edge,false);
    }
    if(isHole&&!allocated.has(f.id))centerMark(view,[edge]);
  }
  const groupedDepths=new Set();
  for(const f of model.features.filter(circular)){
    if(groupedDepths.has(f.id))continue;
    if(!want('thickness','hole-depths')||!['blind','stepped'].includes(f.termination)&&!['boss','cylindrical-step'].includes(f.kind))continue;
    const opts=infoViews.map(v=>depthPair(v,f)).filter(Boolean).sort((a,b)=>a.score-b.score);
    if(opts.length){
      const p=opts[0],pattern=patterns.find(p=>p.kind==='circular'&&p.memberIds.includes(f.id));
      const members=pattern&&model.turningFeatureId&&f.termination==='blind'?pattern.memberIds.map(id=>model.features.find(other=>other.id===id)):[];
      const group=members.length&&members.every(other=>other?.termination===f.termination&&Math.abs(other.lengthMm-f.lengthMm)<EPS);
      const facts=group?members.flatMap(other=>idsKnown(other,'depth','termination')):idsKnown(f,'depth','length','termination','axial-length');
      add(f.kind==='hole'?(f.ends.some(end=>end.kind==='drill-point')?'Full-diameter bore depth':'Hole depth'):'Axial length',
        p.mode,p.view,p.refs,facts,group?{postext:' (×'+members.length+')'}:{});
      if(group)members.forEach(other=>groupedDepths.add(other.id));
    }
  }
  for(const cone of model.features.filter(f=>f.kind==='cone')){
    if(want('circular-diameters'))for(const [i,end] of cone.ends.entries()){
      if(end.radiusMm<EPS)continue;
      const kind=i?'major-diameter':'minor-diameter',facts=idsKnown(cone,kind);
      const choices=infoViews.flatMap(view=>conicalRimWitnesses(cone,view,i).map(w=>({view,edge:w.edge})));
      // A shoulder shared with a bore or another cone uses its existing callout,
      // even when that callout is placed on a different projection of this rim.
      const existing=features.find(f=>f.type==='dimension'&&f.mode==='diametral'&&choices.some(c=>
        f.references.some(r=>r.viewId===c.view.id&&r.edgeId===c.edge.id)));
      if(existing){existing.manufacturingFactIds=unique([...existing.manufacturingFactIds,...facts]).slice(0,128);continue;}
      if(choices.length){
        const {view,edge}=choices[0];
        add(i?'Cone major diameter':'Cone minor diameter','diametral',view,[ref(view,edge,'curve')],facts);
      }
    }
    if(!want('hole-depths','chamfers','arc-radii'))continue;
    for(const view of infoViews){
      const sides=coneAngleWitnesses(cone,view);
      if(!sides)continue;
      const refs=[ref(view,sides.first,'curve'),ref(view,sides.second,'curve')];
      const angleType=cone.includedAngleDeg>90?'obtuse':'acute';
      const measured=annotationState({type:'dimension',mode:'angle',angularType:angleType,
        references:refs,positionMm:viewPaper(view,projectPoint(cone.ends[1].point,view))},views,graph.parameters);
      if(measured.state!=='Resolved'||Math.abs(measured.value-cone.includedAngleDeg)>EPS)continue;
      add('Cone included angle','angle',view,refs,idsKnown(cone,'included-angle'),{angularType:angleType});
      break;
    }
  }
  if(want('chamfers')){
    const applied=new Set();
    for(const view of infoViews)for(const e of view.visible){
      const chamfer=e.chamfer;if(!chamfer||applied.has(chamfer.featureId))continue;
      const operation=graph.features.find(f=>f.id===chamfer.featureId),pid=operation?.data?.finishing?.parameterId;
      const p=graph.parameters.find(p=>p.id===pid&&Math.abs(p.value-chamfer.distanceMm)<EPS);
      if(add('Chamfer','chamfer',view,[ref(view,e,'curve')],model.facts.filter(f=>f.featureId===chamfer.featureId||f.sourceFeatureId===chamfer.featureId).map(f=>f.id),p?{parameterId:p.id}:{}))applied.add(chamfer.featureId);
    }
  }
  return {features,warnings};
}
