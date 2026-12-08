import {DIMENSION_STYLE_SCHEMA} from './dimension-settings.mjs';
import {angularSector,sectionLine,viewModel} from './style.mjs';
import {circleThrough} from '../sketch/curves.mjs';
import {dimensionIntent} from '../sketch/dimension-intent.mjs';
// Shared, model-space annotation geometry. Paper scale never changes measured values.
export const DRAWING_FEATURE_TYPES=['dimension','note','centerline','hatch','sketch','table','bom','balloon','geometric'];
export const DIMENSION_MODES=['auto','horizontal','vertical','distance','radial','diametral','angle','cylindrical','arc','chamfer'];
const number={type:'number',minimum:-1e6,maximum:1e6},text={type:'string',minLength:1,maxLength:96},point={type:'array',minItems:2,maxItems:2,items:number};
const object=(properties,required=Object.keys(properties))=>({type:'object',properties,required,additionalProperties:false});
export const DRAWING_REFERENCE_SCHEMA=object({viewId:text,edgeId:text,point:{type:'string',enum:['a','b','mid','center','curve']}},['viewId','edgeId','point']);
DRAWING_REFERENCE_SCHEMA.properties.at={type:'number',minimum:0,maximum:1};
export const FEATURE_SCHEMA=object({id:text,name:text,type:{type:'string',enum:DRAWING_FEATURE_TYPES},viewId:text,positionMm:point,references:{type:'array',maxItems:32,items:DRAWING_REFERENCE_SCHEMA},mode:{type:'string',enum:DIMENSION_MODES},text:{type:'string',maxLength:8192},leader:point,parameterId:text,reference:{type:'boolean'},angleDeg:number,spacingMm:{type:'number',exclusiveMinimum:0,maximum:1e6},widthMm:{type:'number',exclusiveMinimum:0,maximum:10},fill:{type:'boolean'},centerMode:{type:'string',enum:['individual','linear','circular','circular-center','coaxial']},referenceEntities:{type:'array',maxItems:256,items:object({entityId:text,reference:DRAWING_REFERENCE_SCHEMA})},projectionCopies:{type:'array',maxItems:256,items:object({entityId:text,sourceEntityId:text,constraintIds:{type:'array',maxItems:8,items:text}})},sketchData:{type:'object'},items:{type:'array',maxItems:1024,items:object({id:text,type:{type:'string',enum:['point','line','circle','arc','spline']},points:{type:'array',minItems:1,maxItems:1024,items:point},construction:{type:'boolean'}},['id','type','points'])}},['id','name','type','positionMm','references']);
export const SECTION_SCHEMA=object({baseViewId:text,pointMm:point,normal2D:point,side:{type:'integer',enum:[-1,1]},label:text,reference:DRAWING_REFERENCE_SCHEMA},['baseViewId','pointMm','normal2D','side','label']);
export const DETAIL_SCHEMA=object({baseViewId:text,kind:{type:'string',enum:['circle','rectangle']},a:point,b:point,label:text,reference:DRAWING_REFERENCE_SCHEMA},['baseViewId','kind','a','b','label']);
DETAIL_SCHEMA.properties.preserveCurves={type:'boolean'};
// Additive native presentation fields preserve existing drawings unchanged.
const bool={type:'boolean'},freeText={type:'string',maxLength:8192},shortText={type:'string',maxLength:128};
Object.assign(FEATURE_SCHEMA.properties,{
  manufacturingFactIds:{type:'array',maxItems:128,uniqueItems:true,items:{type:'string',minLength:1,maxLength:256}},
  documentRole:{type:'string',enum:['requirement','reference','basic']},
  valueSource:{type:'string',enum:['measurement','parameter','PMI']}
});
Object.assign(FEATURE_SCHEMA.properties,{customRows:{type:'boolean'},centerlineOffsets:{type:'array',minItems:2,maxItems:512,items:{type:'number',minimum:-1e6,maximum:1e6}},angularType:{type:'string',enum:['automatic','acute','obtuse','reflex']},cylindricalAxis:{type:'string',enum:['horizontal','vertical','distance']},visibleColumns:{type:'array',minItems:1,maxItems:32,uniqueItems:true,items:{type:'integer',minimum:0,maximum:31}},concealed:{type:'boolean'},hiddenLabels:{type:'array',maxItems:16,items:{type:'string',maxLength:64}},customDimension:{type:'boolean'},dimensionStyle:DIMENSION_STYLE_SCHEMA,
 decimals:{type:'integer',minimum:0,maximum:9},overrideValue:bool,displayValue:number,pretext:shortText,postext:shortText,arrowOutside:bool,
 tolerance:object({mode:{type:'string',enum:['none','symmetric','deviation','limits','basic']},upper:{type:['number','string'],maxLength:128},lower:{type:['number','string'],maxLength:128}},['mode']),
 textStyle:object({bold:bool,italic:bool,underline:bool,font:{type:'string',enum:['Helvetica','Times','Courier']},textHeight:{type:'number',minimum:1,maximum:30}},[]),overlength:{type:'array',minItems:2,maxItems:4,items:number},centerPoint:bool,
 cells:{type:'array',maxItems:512,items:{type:'array',minItems:1,maxItems:32,items:{type:'string',maxLength:512}}},columnWidths:{type:'array',minItems:1,maxItems:32,items:{type:'number',minimum:5,maximum:1000}},rowHeight:{type:'number',minimum:3,maximum:100},
 rowEdits:{type:'array',maxItems:4096,items:object({key:freeText,code:shortText,name:shortText,material:shortText,notes:freeText},['key'])},bomId:text,itemKey:freeText,
 geometricMode:{type:'string',enum:['tolerance','datum','target']},symbol:{type:'string',enum:['straightness','flatness','circularity','cylindricity','profile','parallelism','perpendicularity','angularity','position','concentricity','symmetry','runout','total-runout']},toleranceValue:{type:'number',minimum:0,maximum:1e6},datum:shortText,datumRefs:{type:'array',maxItems:3,items:shortText},diameterZone:bool,materialCondition:{type:'string',enum:['none','M','L']},targetNumber:{type:'integer',minimum:1,maximum:999},targetDiameter:{type:'number',minimum:0,maximum:1e6}
});
for(const schema of [SECTION_SCHEMA,DETAIL_SCHEMA])Object.assign(schema.properties,{title:shortText,showScale:bool,labelOffset:point,markerLabelOffsets:{type:'array',minItems:2,maxItems:2,items:point}});
Object.assign(SECTION_SCHEMA.properties,{showBackground:bool,hatching:bool,lineLengthMm:{type:'array',minItems:2,maxItems:2,items:{type:'number',minimum:.001,maximum:1e6}},hatchAngle:number,hatchSpacing:{type:'number',exclusiveMinimum:0,maximum:1e6},hatchWidth:{type:'number',exclusiveMinimum:0,maximum:10},hatchFill:bool});
export const delta=(a,b)=>a.map((x,i)=>x-b[i]),distance=(a,b)=>Math.hypot(...delta(a,b));
export function nextViewLabel(views){const used=new Set(views.flatMap(v=>[v.section?.label,v.detail?.label]).filter(Boolean));for(let i=0;;i++){let n=i,label='';do{label=String.fromCharCode(65+n%26)+label;n=Math.floor(n/26)-1;}while(n>=0);if(!used.has(label))return label;}}
export function referencePoint(edge,kind,at){if(at!==undefined){const position=at*(edge.points.length-1),i=Math.floor(position);return edge.points[i].map((x,k)=>x+(position-i)*((edge.points[i+1]?.[k]??x)-x));}if(kind==='center')return edge.circle?.center??null;if(kind==='b')return edge.points.at(-1);if(kind==='a'||kind==='curve')return edge.points[0];if(kind==='mid'&&edge.sourceType==='LINE')return edge.points[0].map((x,i)=>(x+edge.points.at(-1)[i])/2);return edge.points[Math.floor(edge.points.length/2)];}
function equivalentDrawingWitness(a,b,role){
 const same=(x,y)=>!!x&&!!y&&distance(x,y)<1e-6;
 if(a.sourceType!==b.sourceType||!!a.circle!==!!b.circle)return false;
 if(a.circle&&(!same(a.circle.center,b.circle.center)||Math.abs(a.circle.radius-b.circle.radius)>=1e-6||a.circle.full!==b.circle.full))return false;
 if(role!=='curve'&&!same(referencePoint(a,role),referencePoint(b,role)))return false;
 if(a.circle?.full)return true;
 return a.points.length===b.points.length&&(a.points.every((point,i)=>same(point,b.points[i]))||a.points.every((point,i)=>same(point,b.points[b.points.length-1-i])));
}
export function resolveDrawingReference(reference,views){const view=views.find(v=>v.id===reference.viewId),matches=view?[...view.visible,...view.hidden,...(view.witnesses??[])].filter(e=>e.id===reference.edgeId):[];if(!matches.length)return {state:'LostReference'};const edge=matches[0];if(matches.length>1&&!matches.every(other=>equivalentDrawingWitness(edge,other,reference.point)))return {state:'AmbiguousReference'};const point=referencePoint(edge,reference.point,reference.at);return point?{state:'Resolved',view,edge,point,reference}:{state:'LostReference'};}
export function dimensionValue(mode,resolved){
 const a=resolved[0],b=resolved[1];if(!a)throw Error('Select geometry to dimension.');if(resolved.some(r=>r.view?.id!==a.view?.id))throw Error('Dimension references must belong to the same view.');const circular=a.edge.circle;
 if(['radial','diametral','arc'].includes(mode)){if(!circular)throw Error('Select a circular arc or circle.');if(mode==='radial')return {value:circular.radius,prefix:'R',unit:'mm'};if(mode==='arc')return {value:a.edge.lengthMm,prefix:'',unit:'mm'};return {value:circular.radius*2,prefix:'Ø',unit:'mm'};}
 if(mode==='angle'){if(!b||a.edge.sourceType!=='LINE'||b.edge.sourceType!=='LINE')throw Error('Select two straight edges for an angle.');const u=delta(a.edge.points.at(-1),a.edge.points[0]),v=delta(b.edge.points.at(-1),b.edge.points[0]);return {value:Math.acos(Math.max(-1,Math.min(1,(u[0]*v[0]+u[1]*v[1])/(Math.hypot(...u)*Math.hypot(...v)))))*180/Math.PI,prefix:'',unit:'deg'};}
 if(mode==='chamfer'){const c=a.edge.chamfer;if(!c)throw Error('Select an edge proven to belong to a native Chamfer operation.');return {value:c.distanceMm,prefix:'',unit:'mm',chamfer:c,suffix:c.mode==='two-distances'?' × '+Number(c.distance2Mm.toFixed(3)):' × '+Number(c.angleDeg.toFixed(3))+'°'};}
 if(mode==='auto'&&circular&&!b)return {value:circular.radius*2,prefix:'Ø',unit:'mm'};
 const [p,q]=dimensionWitnesses(resolved);if(!b&&a.edge.sourceType!=='LINE')throw Error('Select two points or a straight edge.');return {value:mode==='horizontal'?Math.abs(q[0]-p[0]):mode==='vertical'?Math.abs(q[1]-p[1]):distance(p,q),prefix:mode==='cylindrical'?'Ø':'',unit:'mm',points:[p,q]};
}
// Clip vector segments, retaining the declared source curve tolerance.
export function clipDetail(geometry,detail){
 const center=detail.a,radius=distance(detail.a,detail.b),lo=detail.a.map((x,i)=>Math.min(x,detail.b[i])),hi=detail.a.map((x,i)=>Math.max(x,detail.b[i])),inside=p=>detail.kind==='circle'?distance(p,center)<=radius+1e-8:p.every((x,i)=>x>=lo[i]-1e-8&&x<=hi[i]+1e-8),clip=(a,b)=>{const d=delta(b,a),ts=[0,1];if(detail.kind==='circle'){const w=delta(a,center),A=d[0]**2+d[1]**2,B=2*(w[0]*d[0]+w[1]*d[1]),C=w[0]**2+w[1]**2-radius**2,D=B*B-4*A*C;if(A&&D>=0)ts.push((-B-Math.sqrt(D))/(2*A),(-B+Math.sqrt(D))/(2*A));}else for(let i=0;i<2;i++)if(d[i])for(const bound of [lo[i],hi[i]])ts.push((bound-a[i])/d[i]);const values=ts.filter(t=>t>=0&&t<=1).sort((a,b)=>a-b),out=[];for(let i=1;i<values.length;i++){const x=values[i-1],y=values[i],p=t=>a.map((v,k)=>v+d[k]*t);if(y-x>1e-10&&inside(p((x+y)/2)))out.push([p(x),p(y)]);}return out;};
 const groups={};for(const key of ['visible','hidden'])groups[key]=geometry[key].flatMap(edge=>{
  if(!detail.preserveCurves)return edge.points.slice(1).flatMap((p,i)=>clip(edge.points[i],p).map((points,j)=>({...edge,id:edge.id+':'+i+':'+j,points})));
  if(edge.points.every(inside))return [{...edge,points:edge.points}];
  // Assemble connected clipped segments into the actual trimmed curve. A short
  // fragment of a clipped circle must never masquerade as an entire circular rim.
  const runs=[];
  for(let i=1;i<edge.points.length;i++)for(const [a,b] of clip(edge.points[i-1],edge.points[i])){
   const last=runs.at(-1);if(last&&distance(last.at(-1),a)<1e-8)last.push(b);else runs.push([a,b]);
  }
  return runs.map((points,i)=>({...edge,id:edge.id+':clip:'+i,points,
   ...(edge.circle?{circle:{...edge.circle,full:false}}:{}),
   lengthMm:points.slice(1).reduce((n,p,j)=>n+distance(p,points[j]),0)}));
 });
 const middle=detail.kind==='circle'?center:lo.map((v,i)=>(v+hi[i])/2);for(const edges of Object.values(groups))for(const edge of edges){edge.points=edge.points.map(p=>delta(p,middle));if(edge.circle)edge.circle={...edge.circle,center:delta(edge.circle.center,middle)};}
 const ps=Object.values(groups).flatMap(edges=>edges.flatMap(e=>e.points));if(!ps.length)throw Error('The detail region contains no projected geometry.');return {...groups,frame:geometry.frame,projectionOriginMm:geometry.projectionOriginMm,toleranceMm:geometry.toleranceMm,bounds:detail.kind==='rectangle'?[lo[0]-middle[0],lo[1]-middle[1],hi[0]-middle[0],hi[1]-middle[1]]:[Math.min(...ps.map(p=>p[0])),Math.min(...ps.map(p=>p[1])),Math.max(...ps.map(p=>p[0])),Math.max(...ps.map(p=>p[1]))],detailOffsetMm:middle.map((x,i)=>x+(geometry.detailOffsetMm?.[i]??0))};
}
export function annotationState(feature,views,parameters=[]){
 const refs=feature.references.map(r=>resolveDrawingReference(r,views));if(refs.some(r=>r.state!=='Resolved'))return {state:refs.find(r=>r.state!=='Resolved').state};
 if(feature.type==='dimension'){try{const parameter=feature.parameterId&&parameters.find(p=>p.id===feature.parameterId);if(feature.parameterId&&!parameter)return {state:'LostReference'};const measured=refs.length?dimensionValue(feature.mode??'auto',refs):null;if(feature.mode==='cylindrical'&&refs.length){const axis=feature.cylindricalAxis??inferDrawingDimension(refs,feature.positionMm),actual=dimensionValue(axis==='angle'?'distance':axis,refs);Object.assign(measured,actual,{prefix:'Ø',axis});}if(feature.mode==='angle'&&refs.length===2){const sector=angularSector(refs[0].edge.points,refs[1].edge.points,viewModel(refs[0].view,feature.positionMm),feature.customDimension?feature.dimensionStyle?.angularSector??feature.angularType:feature.angularType);if(sector)measured.value=sector.value;}const result=parameter?{...measured,value:parameter.unit==='rad'?parameter.value*180/Math.PI:parameter.value,prefix:measured?.prefix??'',suffix:measured?.suffix??'',unit:parameter.unit==='rad'?'deg':'mm'}:measured;if(parameter&&measured&&Math.abs(result.value-measured.value)>.001)return {state:'InvalidReference',message:'The parameter does not match the measured geometry. Choose its actual source driver.'};if(!result)throw Error('Select dimension references or a source parameter.');if(!Number.isFinite(result.value))throw Error('The source parameter is not finite.');return {state:'Resolved',...result,refs};}catch(error){return {state:'InvalidReference',message:error.message};}}
 if(['centerline','hatch'].includes(feature.type)&&new Set(feature.references.map(r=>r.viewId)).size>1)return {state:'InvalidReference',message:'References must belong to the same view.'};
 if(feature.type==='centerline'){try{centerlineReferencePaths(refs,feature.centerMode);}catch(error){return {state:'InvalidReference',message:error.message};}}
 if(feature.type==='hatch'){try{closedLoops(refs.flatMap(r=>r.edge.points.slice(1).map((p,i)=>[r.edge.points[i],p])));}catch(error){return {state:'InvalidReference',message:error.message};}}
 return {state:'Resolved',refs};
}

export function closedLoops(segments){const remaining=segments.map(e=>e.map(p=>[...p])),loops=[];while(remaining.length){const [a,b]=remaining.pop(),points=[a,b];while(distance(points[0],points.at(-1))>1e-6){const end=points.at(-1),i=remaining.findIndex(([a,b])=>distance(end,a)<1e-6||distance(end,b)<1e-6);if(i<0)throw Error('Select a closed boundary for hatching.');const [a,b]=remaining.splice(i,1)[0];points.push(distance(end,a)<1e-6?b:a);}loops.push(points);}return loops;}

// Center geometry is resolved in view/model coordinates; presentation scale is separate.
export function centerlinePaths(edges,mode='individual',patternCenter=null){
 if(!edges.length)throw Error('Select centerline references.');
 if(mode==='coaxial'){
  const first=edges[0].circle;
  if(edges.length<2||!first||edges.some(e=>!e.circle||distance(e.circle.center,first.center)>1e-6))throw Error('Select concentric circular boundaries with a common center.');
  const [x,y]=first.center,r=Math.max(...edges.map(e=>e.circle.radius))+3;
  return [[[x-r,y],[x+r,y]],[[x,y-r],[x,y+r]]];
 }
 const arc=(c,r,start=0,end=Math.PI*2)=>Array.from({length:65},(_,i)=>[c[0]+r*Math.cos(start+(end-start)*i/64),c[1]+r*Math.sin(start+(end-start)*i/64)]);
 if(edges.every(e=>e.circle)){
  const centers=edges.map(e=>e.circle.center);
  if(mode==='circular'||mode==='circular-center'){
   let o=patternCenter;
   if(!o){if(centers.length<3)throw Error('Select three noncollinear hole centers or choose the explicit pattern center mode.');const a=centers[0],b=centers[1],c=centers.find(p=>Math.abs((b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0]))>1e-7);if(!c)throw Error('Circular centers must not be collinear.');const d=2*(a[0]*(b[1]-c[1])+b[0]*(c[1]-a[1])+c[0]*(a[1]-b[1])),q=p=>p[0]**2+p[1]**2;o=[(q(a)*(b[1]-c[1])+q(b)*(c[1]-a[1])+q(c)*(a[1]-b[1]))/d,(q(a)*(c[0]-b[0])+q(b)*(a[0]-c[0])+q(c)*(b[0]-a[0]))/d];}
   const radius=distance(centers[0],o);if(radius<1e-6||centers.some(p=>Math.abs(distance(p,o)-radius)>1e-4))throw Error('Selected centers do not belong to one circular pattern.');
   const paths=edges.map(e=>{const c=e.circle.center,u=delta(c,o).map(x=>x/radius),r=e.circle.radius+3,ps=[c.map((x,i)=>x-u[i]*r),c.map((x,i)=>x+u[i]*r)];ps.axisCenter=c;return ps;});
   const angles=centers.map(p=>Math.atan2(p[1]-o[1],p[0]-o[0])).sort((a,b)=>a-b);for(let i=0;i<angles.length;i++){const start=angles[i],end=i===angles.length-1?angles[0]+Math.PI*2:angles[i+1],mid=(start+end)/2;for(const [a,b]of [[start,mid],[end,mid]]){const ps=arc(o,radius,a,b);ps.shortDash=true;paths.push(ps);}}
   return paths;
  }
  if(edges.length===2&&distance(centers[0],centers[1])<1e-6){const radius=(edges[0].circle.radius+edges[1].circle.radius)/2,first=edges[0];return [first.circle.full&&edges[1].circle.full?arc(centers[0],radius):first.points.map(p=>{const d=delta(p,centers[0]),n=Math.hypot(...d);return centers[0].map((x,i)=>x+d[i]*radius/n);})];}
  const paths=edges.flatMap(e=>{const c=e.circle.center,r=e.circle.radius+3;return [[[c[0]-r,c[1]],[c[0]+r,c[1]]],[[c[0],c[1]-r],[c[0],c[1]+r]]];});if(mode==='linear'&&centers.length>1)paths.push(centers);return paths;
 }
 if(edges.some(e=>e.sourceType!=='LINE')||edges.length>2)throw Error('Select one or two straight edges, or circular geometry.');
 const a=edges[0].points[0],b=edges[0].points.at(-1);if(edges.length===1)return [[a,b]];let c=edges[1].points[0],d=edges[1].points.at(-1);if(distance(a,d)+distance(b,c)<distance(a,c)+distance(b,d))[c,d]=[d,c];return [[a.map((x,i)=>(x+c[i])/2),b.map((x,i)=>(x+d[i])/2)]];
}
export function centerlineReferencePaths(refs,mode){return mode==='circular-center'?centerlinePaths(refs.slice(1).map(r=>r.edge),mode,refs[0]?.point):centerlinePaths(refs.map(r=>r.edge),mode);}

export function drawingWitnessViews(views,features=[]){
 const copies=views.map(view=>({...view,witnesses:[]})),byId=new Map(copies.map(view=>[view.id,view]));
 function add(view,id,points,circle){
  view.witnesses.push({id,points,sourceType:circle?'CIRCLE':'LINE',...(circle?{circle}:{}),
   lengthMm:points.slice(1).reduce((sum,p,i)=>sum+distance(p,points[i]),0)});
 }
 for(const derived of views.filter(view=>view.section&&!view.concealed)){
  const parent=byId.get(derived.parentViewId??derived.section.baseViewId);
  if(!parent)continue;
  const {a,b}=sectionLine(parent,derived.section);
  add(parent,'cut:'+derived.id,[a,b].map(point=>viewModel(parent,point)));
 }
 for(const feature of features.filter(feature=>feature.type==='centerline'&&!feature.concealed)){
  const refs=feature.references.map(reference=>resolveDrawingReference(reference,views));
  if(!refs.length||refs.some(ref=>ref.state!=='Resolved'))continue;
  const view=byId.get(refs[0].view.id);
  const arcs=[];
  let paths;
  try{paths=centerlineReferencePaths(refs,feature.centerMode);}catch{continue;}
  for(const [i,points] of paths.entries()){
   if(points.length>2){arcs.push({i,points});continue;}
   if(points.length!==2)continue;
   const [a,b]=points,d=delta(b,a),length=Math.hypot(...d),scale=view.scale[1]/view.scale[0];
   if(!length)continue;
   const u=d.map(x=>x/length),middle=a.map((x,k)=>(x+b[k])/2);
   const ends=feature.centerPoint?[-2,2].map(n=>middle.map((x,k)=>x+n*scale*u[k])):
    [a.map((x,k)=>x-centerlineOffset(feature,i*2)*scale*u[k]),b.map((x,k)=>x+centerlineOffset(feature,i*2+1)*scale*u[k])];
   add(view,'axis:'+feature.id+':'+i,ends);
  }
  if(['circular','circular-center'].includes(feature.centerMode)&&arcs.length){
   const points=arcs[0].points,circle=circleThrough(points[0],points[Math.floor(points.length/2)],points.at(-1));
   if(circle)add(view,'axis:'+feature.id+':circle',Array.from({length:65},(_,i)=>[
    circle.center[0]+circle.radius*Math.cos(i*Math.PI/32),circle.center[1]+circle.radius*Math.sin(i*Math.PI/32)
   ]),{center:circle.center,radius:circle.radius,full:true});
  }else for(const {i,points} of arcs){
   const circle=circleThrough(points[0],points[Math.floor(points.length/3)],points[Math.floor(points.length*2/3)]);
   if(circle)add(view,'axis:'+feature.id+':'+i,points,{center:circle.center,radius:circle.radius,full:distance(points[0],points.at(-1))<1e-6});
  }
 }
 return copies;
}

export function inferDrawingDimension(resolved,position){
 const entities=resolved.map((r,i)=>r.edge.circle?{id:'ref-'+i,type:r.edge.circle.full?'circle':'arc',center:r.edge.circle.center,radius:r.edge.circle.radius,a:r.edge.points[0],b:r.edge.points.at(-1),clockwise:false}:r.reference?.point==='curve'?{id:'ref-'+i,type:'line',a:r.edge.points[0],b:r.edge.points.at(-1)}:{id:'ref-'+i,type:'point',point:r.point});
 const refs=resolved.map((r,i)=>({entityId:'ref-'+i,role:r.reference?.point==='curve'?'entity':entities[i].type==='point'?'point':r.reference?.point==='center'?'center':r.reference?.point==='b'?'b':'a'}));
 const first=resolved[0]?.view,scale=first?first.scale[0]/first.scale[1]:1,p=position.map((x,i)=>(x-(first?.originMm[i]??0))/scale),intent=dimensionIntent(entities,refs,'smart',{x:p[0],y:p[1]});
 return ({length:'distance',radius:'radial',diameter:'diametral','distance-x':'horizontal','distance-y':'vertical',angle:'angle','line-distance':'distance',distance:'distance'})[intent?.type]??'distance';
}

export function dimensionWitnesses(resolved){
 const a=resolved[0],b=resolved[1],point=r=>r.reference?.point==='curve'&&r.edge.circle?r.edge.circle.center:r.point,line=r=>r?.reference?.point==='curve'&&r.edge.sourceType==='LINE',project=(p,r)=>{const a=r.edge.points[0],b=r.edge.points.at(-1),d=delta(b,a),t=((p[0]-a[0])*d[0]+(p[1]-a[1])*d[1])/(d[0]**2+d[1]**2);return a.map((x,i)=>x+t*d[i]);};
 if(!b)return [a.point,a.edge.points.at(-1)];if(line(a)&&line(b))return [project(b.edge.points[0],a),b.edge.points[0]];if(line(a))return [project(point(b),a),point(b)];if(line(b))return [point(a),project(point(a),b)];return [point(a),point(b)];
}

export function drawingRegionReferences(view,point){
 const edges=view.visible,segments=edges.flatMap(e=>e.points.slice(1).map((p,i)=>[e.points[i],p])),loops=closedLoops(segments),inside=(p,loop)=>{let result=false;for(let i=0,j=loop.length-1;i<loop.length;j=i++){const a=loop[i],b=loop[j];if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])result=!result;}return result;},area=loop=>Math.abs(loop.slice(1).reduce((s,p,i)=>s+loop[i][0]*p[1]-loop[i][1]*p[0],0)),outer=loops.filter(l=>inside(point,l)).sort((a,b)=>area(a)-area(b))[0];
 if(!outer)throw Error('Choose a closed projected region or select its boundary edges.');
 const chosen=loops.filter(l=>l===outer||inside(l[0],outer)),same=(a,b)=>distance(a,b)<1e-6,belongs=e=>chosen.some(loop=>loop.slice(1).some((b,i)=>same(e.points[0],loop[i])&&same(e.points[1],b)||same(e.points[0],b)&&same(e.points[1],loop[i])));
 return edges.filter(belongs).map(e=>({viewId:view.id,edgeId:e.id,point:'curve'}));
}

export function presentationFeatures(features,views,parameters,previous=[]){views=drawingWitnessViews(views,features);return features.map(f=>{const result={...f,...annotationState(f,views,parameters)};if(f.type==='bom')result.rows=previous.find(p=>p.id===f.id)?.rows??[];if(f.type==='balloon'){const bom=features.find(b=>b.id===f.bomId&&b.type==='bom'),row=bom&&previous.find(b=>b.id===bom.id)?.rows?.find(r=>r.key===f.itemKey);result.item=row?.item;result.state=row?'Resolved':'LostReference';}return result;});}

export function centerlineOffset(feature,index){return feature.centerlineOffsets?.[index]??feature.overlength?.[(Math.floor(index/2)%2)*2+index%2]??0;}
export function resizeCenterlineExtensions(feature,paths,index,delta,{mirror=false,scale=false}={}){const offsets=Array.from({length:paths.length*2},(_,i)=>centerlineOffset(feature,i)),length=i=>distance(paths[Math.floor(i/2)][0],paths[Math.floor(i/2)].at(-1))/2;if(scale){const half=length(index)+offsets[index],factor=Math.max(.001,half+delta)/Math.max(.001,half);return offsets.map((value,i)=>paths[Math.floor(i/2)].length===2?(length(i)+value)*factor-length(i):value);}offsets[index]+=delta;if(mirror)offsets[index^1]+=delta;return offsets;}
