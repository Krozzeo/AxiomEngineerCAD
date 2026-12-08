import {FORMATS} from './sheets.mjs';
import {dot} from './composition-views.mjs';
import {preferredDrawingScales,titleBlockBounds} from './paper-audit.mjs';
import {compatibleTitleBlock,standardTitleBlock} from './title-block.mjs';

function cellFor(view,primary,projection) {
  const sign=projection==='third-angle'?1:-1;
  const normal=view.frame.normal;
  const rx=dot(normal,primary.frame.right),uy=dot(normal,primary.frame.up);
  if(Math.abs(rx)>.999999)return [Math.sign(rx)*sign,0];
  if(Math.abs(uy)>.999999)return [0,Math.sign(uy)*sign];
  if(dot(normal,primary.frame.normal)<-.999999)return [2,0];
  return null;
}
// Align views in model space rather than rotating text or an already annotated sheet.
export function alignedView(def,computed,primary,projection) {
  if(computed.id===primary.id)return {...def,projection};
  if(computed.orientation==='isometric')return def;
  const result={...def,parentViewId:primary.id,projection};
  const cell=cellFor(computed,primary,projection);
  if(!cell)return result;
  let right;
  if(cell[0]){
    const up=primary.frame.up,n=computed.frame.normal;
    right=[up[1]*n[2]-up[2]*n[1],up[2]*n[0]-up[0]*n[2],up[0]*n[1]-up[1]*n[0]];
  }else right=primary.frame.right;
  if(dot(right,computed.frame.right)<.999999)return {...result,orientation:'custom',direction:computed.frame.normal,right};
  return result;
}
function dimensionAllowance(features,view) {
  const dims=features.filter(f=>f.viewId===view.id&&f.type==='dimension');
  const horiz=dims.filter(f=>f.mode==='horizontal').length,vert=dims.filter(f=>f.mode==='vertical').length;
  const leaders=dims.length-horiz-vert;
  return {x:12+Math.min(vert,8)*5+(leaders?12:0),y:12+Math.min(horiz,8)*5+(leaders?6:0)};
}
function extents(views,features,ratio,turned) {
  return new Map(views.map(v=>{
    const a=dimensionAllowance(features,v),k=v.detail?v.scale[0]/v.scale[1]:turned&&v.orientation==='isometric'?Math.min(ratio,1):ratio;
    return [v.id,{w:(v.bounds[2]-v.bounds[0])*k+2*a.x,h:(v.bounds[3]-v.bounds[1])*k+2*a.y+(v.section||v.detail?8:0)}];
  }));
}
function placeCells(views,primary,projection,aspect,sizes,turned) {
  const cells=new Map(),used=new Set();
  const key=(x,y)=>x+','+y;
  const assign=(v,pos)=>{cells.set(v.id,pos);used.add(key(...pos));};
  assign(primary,[0,0]);
  if(turned){
    const section=views.find(v=>v.section&&v.parentViewId===primary.id),iso=views.find(v=>v.orientation==='isometric');
    if(section)assign(section,[1,0]);
    if(iso)assign(iso,[0,-1]);
  }
  for(const v of views){
    if(v.id===primary.id||v.section||v.detail||v.orientation==='isometric')continue;
    const cell=cellFor(v,primary,projection);
    if(cell&&!used.has(key(...cell)))assign(v,cell);
  }
  for(const v of views.filter(v=>!cells.has(v.id))){
    const base=cells.get(v.parentViewId)??[0,0],candidates=new Map();
    for(const [x,y] of cells.values())for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,1],[1,-1],[-1,-1]]){
      const pos=[x+dx,y+dy],k=key(...pos);if(!used.has(k))candidates.set(k,pos);
    }
    let best;
    for(const pos of candidates.values()){
      const xs=new Map(),ys=new Map();
      for(const [id,[x,y]] of [...cells,[v.id,pos]]){
        const s=sizes.get(id);xs.set(x,Math.max(xs.get(x)??0,s.w));ys.set(y,Math.max(ys.get(y)??0,s.h));
      }
      const w=[...xs.values()].reduce((a,b)=>a+b),h=[...ys.values()].reduce((a,b)=>a+b);
      const compact=Math.max(w/aspect,h),offset=2*Math.hypot(pos[0]-base[0],pos[1]-base[1]);
      const score=compact+offset+(v.orientation==='isometric'?(pos[0]<0?1:0)+(pos[1]<0?1:0):0);
      if(!best||score<best.score)best={score,pos};
    }
    assign(v,best.pos);
  }
  return cells;
}
function planGrid(views,primary,projection,ratio,region,features,turned) {
  const [left,bottom,right,top]=region,w=right-left,h=top-bottom;
  const sizes=extents(views,features,ratio,turned),cells=placeCells(views,primary,projection,w/h,sizes,turned);
  const widths=new Map(),heights=new Map();
  for(const [id,[x,y]] of cells) {
    const s=sizes.get(id);widths.set(x,Math.max(widths.get(x)??0,s.w));heights.set(y,Math.max(heights.get(y)??0,s.h));
  }
  function tracks(map,available,origin) {
    const entries=[...map].sort((a,b)=>a[0]-b[0]),required=entries.reduce((n,r)=>n+r[1],0);
    const rest=Math.max(0,available-required),gutter=rest/(entries.length+1);
    const centers=new Map();let current=origin+gutter;
    for(const [k,size] of entries){centers.set(k,current+size/2);current+=size+gutter;}
    return {centers,overflow:Math.max(0,required-available)};
  }
  const columns=tracks(widths,w,left),rows=tracks(heights,h,bottom),positions=new Map();
  for(const [id,[x,y]] of cells)positions.set(id,[columns.centers.get(x),rows.centers.get(y)]);
  return {positions,sizes,overflow:columns.overflow+rows.overflow,slack:w*h/Math.max(1,[...widths.values()].reduce((a,b)=>a+b)*[...heights.values()].reduce((a,b)=>a+b))};
}
function sheetTitle(value,input,sheet,scale) {
  if(input.titleBlock)return structuredClone(input.titleBlock);
  const g=value.native.graph,definition=g.definitions.find(d=>d.id===g.primaryDefinitionId);
  const previous=g.drawings.filter(d=>d.definitionId===definition.id).flatMap(d=>d.sheets??[]).reverse();
  const matching=previous.flatMap(s=>[s.titleBlock?.template,...(s.titleBlock?.templates??[])]).find(t=>t&&compatibleTitleBlock(t,sheet));
  const template=matching??standardTitleBlock(),material=definition.material;
  return {visible:true,title:input.title??value.metadata.name,number:'',revision:'',template:structuredClone(template),
    values:{scale:scale.join(':'),...(material?.name?{material:material.name}:{})}};
}
function scaleOptions(input,longest,largest) {
  if(input.scale)return [input.scale];
  const entries=[...preferredDrawingScales];
  for(let power=1;power<1000000;power*=10)for(const step of [1,2,5]) {
    const denom=power*step;
    if(denom<=1e6&&!entries.some(([a,b])=>a/b===1/denom))entries.push([1,denom]);
    if(denom<=1e6&&!entries.some(([a,b])=>a/b===denom))entries.push([denom,1]);
  }
  const usefulMax=largest/Math.max(.0001,longest);
  const sorted=entries.sort((a,b)=>b[0]/b[1]-a[0]/a[1]);
  const near=sorted.filter(([a,b])=>a/b<=usefulMax*1.01&&a/b>=Math.min(1,usefulMax)*.012);
  return near.length?near:[sorted.at(-1)];
}
export function layoutOptions(value,input,sheet,views,primary,features,{turned=false}={}) {
  const formats=input.format?[input.format]:Object.keys(FORMATS);
  const orientations=input.pageOrientation?[input.pageOrientation]:['landscape','portrait'];
  const longest=Math.max(.001,primary.bounds[2]-primary.bounds[0],primary.bounds[3]-primary.bounds[1]);
  const smallestCircle=Math.min(Infinity,...primary.visible.filter(e=>e.circle?.full).map(e=>2*e.circle.radius));
  const target=Math.min(170,Math.max(turned?108:54,45+features.length*2));
  const options=[];
  for(const format of formats)for(const orientation of orientations){
    const dims=FORMATS[format],width=orientation==='landscape'?dims[1]:dims[0],height=orientation==='landscape'?dims[0]:dims[1];
    for(const scale of scaleOptions(input,longest,Math.max(width,height))){
      const trial={...sheet,format,widthMm:width,heightMm:height};
      if(input.titleBlock?.template&&!compatibleTitleBlock(input.titleBlock.template,trial))continue;
      trial.titleBlock=sheetTitle(value,input,trial,scale);
      const block=titleBlockBounds(trial),regions=[[13,13,width-13,height-13]];
      if(block)regions.push([13,block[3]+5,width-13,height-13]);
      if(block&&block[0]>50)regions.push([13,13,block[0]-5,height-13]);
      const ratio=scale[0]/scale[1],length=longest*ratio;
      for(const region of regions.filter(r=>r[2]>r[0]&&r[3]>r[1])){
        const layout=planGrid(views,primary,sheet.projection,ratio,region,features,turned);
        if(block&&region===regions[0]&&[...layout.positions].some(([id,[x,y]])=>{
          const size=layout.sizes.get(id);
          return x+size.w/2>block[0]-3&&y-size.h/2<block[3]+3;
        }))continue;
        const insufficient=Math.max(0,Math.log(target/length));
        const fineDetail=Math.max(0,4-smallestCircle*ratio);
        const score=layout.overflow*1000+9*insufficient+fineDetail*2+Math.max(0,Math.log(length/target))*2+
          Math.log(width*height/(210*297))*2+.3*Math.log(Math.max(1,layout.slack))+(turned&&orientation==='portrait'?2:0);
        options.push({score,positions:layout.positions,overflow:layout.overflow,scale,format,width,height,turned,titleBlock:trial.titleBlock});
      }
    }
  }
  return options.sort((a,b)=>a.score-b.score);
}
