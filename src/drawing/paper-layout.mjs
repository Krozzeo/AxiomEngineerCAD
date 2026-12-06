import {auditPrintedSheet} from './paper-audit.mjs';
import {paperBounds,viewPaper} from './style.mjs';
import {renderSheet} from './vector.mjs';

function boxOfInk(items) {
  return items.reduce((b,i)=>[
    Math.min(b[0],i.box[0]),Math.min(b[1],i.box[1]),
    Math.max(b[2],i.box[2]),Math.max(b[3],i.box[3]),
  ],[Infinity,Infinity,-Infinity,-Infinity]);
}

function nearby(box,other) {
  return box[0]<=other[2]+1&&box[2]>=other[0]-1&&box[1]<=other[3]+1&&box[3]>=other[1]-1;
}

function positions(feature,view,sheet) {
  const old=feature.positionMm,candidates=[],seen=new Set();
  const add=(x,y)=>{
    const key=Math.round(x*10)+','+Math.round(y*10);
    if(!Number.isFinite(x+y)||seen.has(key)||x<10||x>sheet.widthMm-10||y<10||y>sheet.heightMm-10)return;
    seen.add(key);candidates.push([x,y]);
  };
  add(...old);
  const box=view?paperBounds(view):[old[0]-4,old[1]-4,old[0]+4,old[1]+4];
  const [l,b,r,t]=box;
  const axis=feature.axis??feature.mode,regular=axis==='horizontal'||axis==='vertical';
  if(regular) {
    const horizontal=axis==='horizontal';
    for(const gap of [5,11,17,23,30,39]){
      for(const shift of [0,-6,6]){
        if(horizontal){add(old[0]+shift,t+gap);add(old[0]+shift,b-gap);}
        else{add(l-gap,old[1]+shift);add(r+gap,old[1]+shift);}
      }
    }
  } else {
    const ref=feature.refs?.[0];
    const witness=ref?.edge?.circle?.center??ref?.point;
    const center=view&&Array.isArray(witness)?viewPaper(view,witness):feature.leader??[(l+r)/2,(b+t)/2];
    const radius=Math.max(0,(ref?.edge?.circle?.radius??0)*(view?view.scale[0]/view.scale[1]:1));
    for(const gap of [8,14,22,34])for(const [dx,dy] of [[1,1],[-1,1],[1,-1],[-1,-1],[1,0],[-1,0],[0,1],[0,-1]]){
      const length=Math.hypot(dx,dy),d=radius+gap;
      add(center[0]+d*dx/length,center[1]+d*dy/length);
    }
    for(const x of [l-7,r+7,(l+r)/2])for(const y of [b-7,t+7])add(x,y);
  }
  candidates.sort((a,b)=>Math.hypot(a[0]-old[0],a[1]-old[1])-Math.hypot(b[0]-old[0],b[1]-old[1]));
  return candidates;
}

function inkCost(sheet,ink,source,id) {
  const result=auditPrintedSheet(sheet,ink,source,{focusId:id,issueLimit:0});
  return result.blockingCount*20+(result.issueCount-result.blockingCount);
}

// Optimize labels on the exact same primitive emitter used for the exported document.
// Only opt-in annotation IDs move so a partial repair preserves explicit manual edits.
export function repairDrawingPlacement(sheet,source={},options={}) {
  const movable=new Set(options.movableIds??[]), byId=new Map((sheet.features??[]).map(f=>[f.id,f]));
  const views=new Map(sheet.views.map(v=>[v.id,v]));
  let scene=renderSheet(sheet,source,{recordInk:true,inkOnly:true}).ink;
  const changes=new Map();
  const renderFeature=(feature)=>renderSheet({...sheet,features:[feature]},source,{
    recordInk:true,inkOnly:true,annotationOnly:true,
  }).ink;
  for(let pass=0;pass<3;pass++){
    const initial=auditPrintedSheet(sheet,scene,source);
    const ids=new Set(initial.issues.flatMap(issue=>issue.objectIds).filter(id=>movable.has(id)));
    if(!ids.size)break;
    let improved=false;
    for(const id of ids) {
      const feature=byId.get(id);
      if(!feature||!['dimension','note','balloon'].includes(feature.type))continue;
      const current=scene.filter(x=>x.id===id),fixed=scene.filter(x=>x.id!==id);
      const initialBox=boxOfInk(current), close=fixed.filter(i=>nearby(initialBox,i.box));
      let best=inkCost(sheet,[...close,...current],source,id);
      if(!best)continue;
      let chosen=null;
      const view=views.get(feature.viewId??feature.references?.[0]?.viewId);
      for(const candidate of positions(feature,view,sheet)){
        if(candidate.every((x,i)=>Math.abs(x-feature.positionMm[i])<1e-8))continue;
        const edited={...feature,positionMm:candidate},ink=renderFeature(edited);
        if(!ink.length)continue;
        const box=boxOfInk(ink),near=fixed.filter(i=>nearby(box,i.box));
        const cost=inkCost(sheet,[...near,...ink],source,id);
        if(cost>=best)continue;
        chosen={edited,ink};best=cost;
        if(cost===0)break;
      }
      if(chosen){
        byId.set(id,chosen.edited);changes.set(id,chosen.edited.positionMm);
        scene=[...fixed,...chosen.ink];improved=true;
      }
    }
    if(!improved)break;
  }
  const final={...sheet,features:(sheet.features??[]).map(f=>byId.get(f.id))};
  const ink=renderSheet(final,source,{recordInk:true,inkOnly:true}).ink;
  return {positions:[...changes].map(([id,positionMm])=>({id,positionMm})),audit:auditPrintedSheet(final,ink,source)};
}
