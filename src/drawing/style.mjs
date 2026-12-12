import {dimensionStyle,formatDimensionNumber,toleranceLabels} from './dimension-settings.mjs';
// Shared paper transforms and annotation presentation for SVG, PDF and picking.
export const BORDER_STYLES={solid:[],dashed:[3,1.5],dotted:[.3,1.2],'chain':[8,1.5,1,1.5],'double-chain':[8,1.5,1,1.5,1,1.5]};
export const TOLERANCE_MODES=['none','symmetric','deviation','limits','basic'];
export const GEOMETRIC_SYMBOLS={straightness:'—',flatness:'▱',circularity:'○',cylindricity:'⌭',profile:'⌒',parallelism:'∥',perpendicularity:'⊥',angularity:'∠',position:'⌖',concentricity:'◎',symmetry:'≡',runout:'↗','total-runout':'⇗'};
export function viewPaper(view,p){const angle=(view.rotationDeg??0)*Math.PI/180,c=Math.cos(angle),s=Math.sin(angle),k=view.scale[0]/view.scale[1];return [view.originMm[0]+(p[0]*c-p[1]*s)*k,view.originMm[1]+(p[0]*s+p[1]*c)*k];}
export function viewModel(view,p){const angle=-(view.rotationDeg??0)*Math.PI/180,c=Math.cos(angle),s=Math.sin(angle),k=view.scale[1]/view.scale[0],x=(p[0]-view.originMm[0])*k,y=(p[1]-view.originMm[1])*k;return [x*c-y*s,x*s+y*c];}
export function paperBounds(view){const [a,b,c,d]=view.bounds,ps=[[a,b],[c,b],[c,d],[a,d]].map(p=>viewPaper(view,p));return [Math.min(...ps.map(p=>p[0])),Math.min(...ps.map(p=>p[1])),Math.max(...ps.map(p=>p[0])),Math.max(...ps.map(p=>p[1]))];}
export function dimensionLabel(feature,result,style=dimensionStyle(feature)){
 const value=feature.overrideValue?feature.displayValue??result.value:result.value,angular=result.unit==='deg',tol=toleranceLabels(feature,style),base=(feature.pretext??'')+style.prefix+(result.prefix??'')+formatDimensionNumber(value,style,angular)+(result.suffix??'')+style.suffix;
 if(feature.mode==='chamfer'&&result.chamfer){const c=result.chamfer,number={...style,decimals:style.chamferDecimals,angularDecimals:style.chamferDecimals},d=formatDimensionNumber(c.distanceMm,number),a=formatDimensionNumber(c.angleDeg,number,true),other=c.mode==='two-distances'?formatDimensionNumber(c.distance2Mm,number):null,pair=style.chamferFormat==='angle-distance'?[a,d]:style.chamferFormat==='two-distances'&&other?[d,other]:[d,a];return (feature.pretext??'')+pair.join(' '+style.chamferSeparator+' ')+(feature.postext??'');}
 const suffix=tol.mode==='symmetric'?' ±'+tol.upper:tol.mode==='fit'?' '+style.fitClass+(style.fitDisplay==='class'?'':' ['+tol.upper+' / '+tol.lower+']'):'';
 if(tol.mode==='limits')return (feature.pretext??'')+style.prefix+(result.prefix??'')+formatDimensionNumber(Number(value)+Number(tol.upper),style,angular)+' / '+formatDimensionNumber(Number(value)+Number(tol.lower),style,angular)+style.suffix+(feature.postext??'');
 const label=base+suffix+(feature.postext??'');return feature.reference&&style.referenceParentheses?'('+label+')':label;
}
export function sectionLine(base,section){const p=viewPaper(base,section.pointMm),t=[-section.normal2D[1],section.normal2D[0]],v=viewPaper({...base,originMm:[0,0],scale:[1,1]},t),span=Math.hypot(base.bounds[2]-base.bounds[0],base.bounds[3]-base.bounds[1])*.6+5,lengths=section.lineLengthMm??[span,span],k=base.scale[0]/base.scale[1];return {center:p,a:p.map((x,i)=>x-v[i]*lengths[0]*k),b:p.map((x,i)=>x+v[i]*lengths[1]*k),tangent:v,normal:[v[1],-v[0]],lengths};}
export function moveView(sheet,id,origin){const view=sheet.views.find(v=>v.id===id),delta=origin.map((x,i)=>x-view.originMm[i]);view.originMm=[...origin];for(const feature of sheet.features??[])if(feature.viewId===id){feature.positionMm=feature.positionMm.map((x,i)=>x+delta[i]);if(feature.leader)feature.leader=feature.leader.map((x,i)=>x+delta[i]);}}

// Resolve the sector under the pointer from both directions of the two lines.
// Coordinates must share one plane; callers transform paper points back to the view.
export {angularSector} from '../geometry/angles.mjs';

export function sectionNormal(anchor,pointer,free=false){
 let x=pointer[0]-anchor[0],y=pointer[1]-anchor[1];if(Math.hypot(x,y)<1e-9)return null;
 if(!free){if(Math.abs(y)<=Math.abs(x)*.15)y=0;else if(Math.abs(x)<=Math.abs(y)*.15)x=0;}
 const length=Math.hypot(x,y);return [x/length,y/length];
}

export function deviationLabels(feature){
 const format=value=>value===undefined||value===null||value===''?'':typeof value==='number'?value.toFixed(feature.decimals??3):String(value);
 return {upper:format(feature.tolerance?.upper),lower:format(feature.tolerance?.lower)};
}

const crossFrame=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unitFrame=v=>{const length=Math.hypot(...v);if(length<1e-12)throw Error('Drawing frame is degenerate.');return v.map(x=>x/length);};
export function paperViewFrame(frame,rotationDeg=0){
 const direction=unitFrame(frame.normal??frame.direction),right=unitFrame(frame.right),up=crossFrame(direction,right),angle=rotationDeg*Math.PI/180,c=Math.cos(angle),s=Math.sin(angle);
 return {direction,right:right.map((x,i)=>x*c-up[i]*s),up:right.map((x,i)=>x*s+up[i]*c)};
}
export function sectionPlacementFrame(frame,normal2D,projection='first-angle',rotationDeg=0){
 const base=paperViewFrame(frame),screen=paperViewFrame(frame,rotationDeg),sign=projection==='third-angle'?1:-1,n=unitFrame(normal2D),direction=base.right.map((x,i)=>(x*n[0]+base.up[i]*n[1])*sign),angle=rotationDeg*Math.PI/180,nx=n[0]*Math.cos(angle)-n[1]*Math.sin(angle),ny=n[0]*Math.sin(angle)+n[1]*Math.cos(angle);
 const dot=screen.right.reduce((sum,x,i)=>sum+x*direction[i],0),right=Math.abs(nx)>=Math.abs(ny)?base.direction.map(x=>x*-Math.sign(nx||1)*sign):unitFrame(screen.right.map((x,i)=>x-dot*direction[i]));
 return {direction,right,side:-sign};
}
