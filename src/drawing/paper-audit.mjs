import {dimensionFontMetrics} from './dimension-geometry.mjs';
import {paperBounds} from './style.mjs';

// Ratios are in drawing:model order. A custom ratio may still be requested explicitly.
export const preferredDrawingScales = [
  [1,1000],[1,500],[1,200],[1,100],[1,50],[1,20],[1,10],[1,5],[1,2],
  [1,1],[2,1],[5,1],[10,1],[20,1],[50,1],
];

export function printedScale(scale) {
  const ratio=scale[0]/scale[1],canonical=preferredDrawingScales.find(([n,d])=>
    Math.abs(n/d-ratio)<=Number.EPSILON*8*Math.max(ratio,n/d));
  // Reduce mathematically equal preferred ratios. Custom scales keep their actual
  // value; only changing the reference geometry can change what was printed.
  return (canonical??scale).join(':');
}

export function sheetScale(sheet) {
  const visible=sheet.views.filter(v=>!v.concealed);
  const main=visible.find(v=>!v.parentViewId&&v.orientation!=='isometric')??visible[0];
  return main?.scale??null;
}

export function sameScale(a,b) {
  if(!a||!b)return false;
  const left=a[0]*b[1],right=b[0]*a[1];
  return Math.abs(left-right)<=Number.EPSILON*8*Math.max(left,right);
}

export function titleBlockBounds(sheet) {
  if (!sheet.titleBlock?.visible) return null;
  const t = sheet.titleBlock.template;
  const right = sheet.widthMm - 10;
  return [Math.max(10,right-(t?.widthMm??180)),10,right,10+(t?.heightMm??30)];
}

const round = n => Math.round(n*1000)/1000;
const inside = (b,r,slack=0) => b[0]>=r[0]-slack && b[1]>=r[1]-slack && b[2]<=r[2]+slack && b[3]<=r[3]+slack;
const intersects = (a,b,gap=0) => a[0]<b[2]+gap && a[2]>b[0]-gap && a[1]<b[3]+gap && a[3]>b[1]-gap;
const combine = (a,b) => [Math.min(a[0],b[0]),Math.min(a[1],b[1]),Math.max(a[2],b[2]),Math.max(a[3],b[3])];
const overlap = (a,b) => [Math.max(a[0],b[0]),Math.max(a[1],b[1]),Math.min(a[2],b[2]),Math.min(a[3],b[3])];
const boxOf = points => {
  const box=[Infinity,Infinity,-Infinity,-Infinity];
  for (const [x,y] of points) {box[0]=Math.min(box[0],x);box[1]=Math.min(box[1],y);box[2]=Math.max(box[2],x);box[3]=Math.max(box[3],y);}
  return box;
};

export function printedTextBox(x,y,size,advance,angle,style) {
  const c=Math.cos(angle),s=Math.sin(angle),m=dimensionFontMetrics(style);
  const low=size*m.descent,high=size*m.ascent;
  return [[0,low],[advance,low],[advance,high],[0,high]].map(([dx,dy])=>[x+c*dx-s*dy,y+s*dx+c*dy]);
}

// Project both polygons on the normal of every edge. Handles rotated label rectangles
// and two-point line segments without the false positives of axis-aligned rectangles.
function polygonsMeet(a,b,margin) {
  for(const polygon of [a,b]) {
    for(let i=0;i<polygon.length;i++) {
      const p=polygon[i],q=polygon[(i+1)%polygon.length];
      const nx=q[1]-p[1],ny=p[0]-q[0],len=Math.hypot(nx,ny);
      if(len<1e-12)continue;
      let alo=Infinity,ahi=-Infinity,blo=Infinity,bhi=-Infinity;
      for(const [x,y] of a){const d=x*nx+y*ny;alo=Math.min(alo,d);ahi=Math.max(ahi,d);}
      for(const [x,y] of b){const d=x*nx+y*ny;blo=Math.min(blo,d);bhi=Math.max(bhi,d);}
      if(ahi+margin*len<=blo||bhi+margin*len<=alo)return false;
    }
  }
  return true;
}

export function paperInkRecord(owner,kind,points,fields={}) {
  return {...owner,kind,points,box:boxOf(points),...fields};
}

function describeIssues(issues,w,h) {
  // Fixed paper zones keep inspector links stable even after moving an annotation.
  const zones = new Map();
  for(const issue of issues) {
    const box=issue.regionMm,x=(box[0]+box[2])/2,y=(box[1]+box[3])/2;
    const col=Math.max(0,Math.min(2,Math.floor(3*x/w))),row=Math.max(0,Math.min(2,Math.floor(3*y/h)));
    const zone=String.fromCharCode(65+2-row)+(col+1);
    if(!zones.has(zone))zones.set(zone,{zone,regionMm:box,issueCount:0});
    const record=zones.get(zone);
    record.regionMm=combine(record.regionMm,box);
    record.issueCount++;
  }
  const clamp=(n,max)=>Math.max(0,Math.min(n,max));
  return [...zones.values()].map(z=>({...z,regionMm:[
    clamp(z.regionMm[0]-4,w),clamp(z.regionMm[1]-4,h),
    clamp(z.regionMm[2]+4,w),clamp(z.regionMm[3]+4,h),
  ].map(round)}));
}

export function auditPrintedSheet(sheet,ink,source={},options={}) {
  const {widthMm:w,heightMm:h}=sheet;
  const frame=[10,10,w-10,h-10],title=titleBlockBounds(sheet);
  const issues=[],keys=new Set(),texts=[],strokes=[],envelopes=new Map();
  const limit=options.issueLimit??256;
  const focus=options.focusId;
  let blockingCount=0,issueCount=0;
  const add=(code,severity,ids,region,message,extra={})=>{
    if(focus&&!ids.includes(focus))return;
    const objectIds=[...new Set(ids)].sort(),key=JSON.stringify([code,objectIds,extra.role??'']);
    if(keys.has(key))return;
    keys.add(key);issueCount++;
    if(severity==='error')blockingCount++;
    if(issues.length<limit)issues.push({code,severity,objectIds,regionMm:region.map(round),message,...extra});
  };
  for(const obj of ink) {
    if(obj.type==='frame'||obj.kind==='mask')continue;
    const envelope=envelopes.get(obj.id);
    envelopes.set(obj.id,envelope?combine(envelope,obj.box):obj.box);
    if(!inside(obj.box,frame,.15)) {
      add('OutsidePrintFrame','error',[obj.id],obj.box,'Printed graphics extend beyond the drawing frame.');
    }
    if(obj.kind==='text'){
      texts.push(obj);
      if(obj.unprintable)add('UnsupportedPrintGlyph','error',[obj.id],obj.box,'An unsupported character would print as a question mark.',{labels:[obj.value]});
    }
    else strokes.push(obj);
    if(title&&!obj.titleBlock&&intersects(obj.box,title)&&(
      obj.kind==='text'||inside(obj.box,title)||segmentsEnterRect(obj.points,title))){
      add('TitleBlockOverlap','error',[obj.id,'title-block'],overlap(obj.box,title),'Printed content enters the title block.');
    }
  }
  const ordered=[...texts].sort((a,b)=>a.box[0]-b.box[0]);
  for(let i=0;i<ordered.length;i++){
    const a=ordered[i];
    for(let j=i+1;j<ordered.length&&ordered[j].box[0]<a.box[2]+.4;j++){
      const b=ordered[j];
      if(focus&&a.id!==focus&&b.id!==focus)continue;
      if(!intersects(a.box,b.box,.4)||!polygonsMeet(a.points,b.points,.4))continue;
      if(polygonsMeet(a.points,b.points,-.08))add('TextOverlap','error',[a.id,b.id],combine(a.box,b.box),'Two printed text runs overlap.',{labels:[a.value,b.value]});
      else add('TightTextSpacing','warning',[a.id,b.id],combine(a.box,b.box),'Adjacent labels have less than 0.4 mm of paper clearance.');
    }
  }
  // Sweep only strokes whose bounds can reach the current label; do not treat the
  // intentional contact of an arrow with its witness or two extension lines as faults.
  const sortedStrokes=strokes.sort((a,b)=>a.box[0]-b.box[0]);
  let next=0,active=[];
  for(const text of ordered) {
    active=active.filter(s=>s.box[2]>=text.box[0]-.05);
    while(next<sortedStrokes.length&&sortedStrokes[next].box[0]<=text.box[2]+.05)active.push(sortedStrokes[next++]);
    for(const s of active) {
      if(focus&&s.id!==focus&&text.id!==focus)continue;
      if(!intersects(text.box,s.box,.05))continue;
      if(text.masked&&s.order<text.order)continue;
      // Fraction bars and underlines are part of the same label.
      if(s.id===text.id&&s.role==='label-decoration')continue;
      for(let i=1;i<s.points.length;i++) {
        if(polygonsMeet(text.points,[s.points[i-1],s.points[i]],-.10)){
          add('StrokeThroughText','error',[text.id,s.id],text.box,'A printed line enters a label.',{labels:[text.value]});
          break;
        }
      }
      if(s.kind==='fill'&&s.points.length>2&&inside(text.box,s.box)&&!s.holes?.some(loop=>pointInLoop(text.points[0],loop))&&pointInLoop(text.points[0],s.points)){
        add('FillBehindText','error',[text.id,s.id],text.box,'Text overlaps a filled region.');
      }
    }
  }
  const visible=focus?[]:sheet.views.filter(v=>!v.concealed),scaleRatios=[];
  if(!focus&&title&&visible.length){
    const value=String(sheet.titleBlock.values?.scale??'').trim();
    const declared=/^([\d.]+)\s*:\s*([\d.]+)$/.exec(value);
    if(declared&&!sameScale(sheetScale(sheet),[Number(declared[1]),Number(declared[2])])){
      add('TitleBlockScaleMismatch','error',['title-block'],title,'The primary view and the scale declared in the title block disagree.');
    }
  }
  for(let i=0;i<visible.length;i++){
    const view=visible[i],box=paperBounds(view),[a,b]=view.scale,ratio=a/b;
    scaleRatios.push({viewId:view.id,scale:[a,b],label:printedScale(view.scale)});
    if(!preferredDrawingScales.some(([n,d])=>Math.abs(n/d-ratio)<=Number.EPSILON*8*Math.max(ratio,n/d))){
      const nearest=preferredDrawingScales.reduce((best,s)=>Math.abs(Math.log(s[0]/s[1]/ratio))<Math.abs(Math.log(best[0]/best[1]/ratio))?s:best);
      add('NonPreferredScale','warning',[view.id],box,'The view uses a custom scale. Change its geometry to the suggested ratio unless the custom scale was specified.',{suggestedScale:nearest});
    }
    if(title&&intersects(box,title))add('TitleBlockOverlap','error',[view.id,'title-block'],overlap(box,title),'A view occupies the title block.');
    for(const other of visible.slice(i+1)){
      const otherBox=paperBounds(other);
      if(intersects(box,otherBox))add('ViewOverlap','error',[view.id,other.id],overlap(box,otherBox),'Projected view envelopes overlap.');
    }
  }
  return {sheetId:sheet.id,drawingId:sheet.drawingId,sourceRevision:source.revision,
    widthMm:w,heightMm:h,unit:'mm',origin:'bottom-left',scaleRatios,blockingCount,
    issueCount,issues,omittedIssues:issueCount-issues.length,zones:describeIssues(issues,w,h),
    objectBounds:Object.fromEntries([...envelopes].map(([id,box])=>[id,box.map(round)]))};
}

function pointInLoop(p,loop){
  let inside=false;
  for(let i=0,j=loop.length-1;i<loop.length;j=i++){
    const a=loop[j],b=loop[i];
    if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])inside=!inside;
  }
  return inside;
}

function segmentsEnterRect(points,box){
  const rect=[[box[0],box[1]],[box[2],box[1]],[box[2],box[3]],[box[0],box[3]]];
  return points.some((p,i)=>i>0&&polygonsMeet(rect,[points[i-1],p],-.05));
}
