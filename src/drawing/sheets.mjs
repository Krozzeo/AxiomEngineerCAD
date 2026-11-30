import {check} from '../document.mjs';

export const PROFILE='E5.M1-sheets/1';
export const FORMATS={A4:[210,297],A3:[297,420],A2:[420,594],A1:[594,841],A0:[841,1189]};
export const ORIENTATIONS=['front','back','left','right','top','bottom','isometric','custom'];
const string={type:'string',minLength:1,maxLength:96},number={type:'number',minimum:-1e6,maximum:1e6};
const object=(properties,required=Object.keys(properties))=>({type:'object',properties,required,additionalProperties:false});
const vector=(count)=>({type:'array',minItems:count,maxItems:count,items:number});
export const VIEW_SCHEMA=object({id:string,name:string,orientation:{type:'string',enum:ORIENTATIONS},direction:vector(3),right:vector(3),originMm:vector(2),scale:{type:'array',minItems:2,maxItems:2,items:{type:'number',exclusiveMinimum:0,maximum:1e6}},hiddenLines:{type:'boolean'},border:{type:'boolean'},parentViewId:string,projection:{type:'string',enum:['first-angle','third-angle']}},['id','name','orientation','originMm','scale','hiddenLines','border']);
export const SHEET_SCHEMA=object({id:string,name:string,format:{type:'string',enum:[...Object.keys(FORMATS),'Custom']},widthMm:{type:'number',minimum:20,maximum:10000},heightMm:{type:'number',minimum:20,maximum:10000},titleBlock:object({visible:{type:'boolean'},title:{type:'string',maxLength:128},number:{type:'string',maxLength:96},revision:{type:'string',maxLength:32}}),projection:{type:'string',enum:['first-angle','third-angle']},views:{type:'array',maxItems:256,items:VIEW_SCHEMA}});
export function validateDrawing(drawing,graph,entityId){
 const exact=(v,allowed)=>v&&Object.keys(v).every(k=>allowed.includes(k));
 check(exact(drawing,['id','revision','profile','definitionId','sheets'])&&drawing.profile===PROFILE&&graph.definitions.some(d=>d.id===drawing.definitionId),'InvalidNativeGraph','Invalid drawing source definition.');
 check(Array.isArray(drawing.sheets)&&drawing.sheets.length===1,'InvalidNativeGraph','A drawing contains one independently editable sheet.');
 const s=drawing.sheets[0];entityId(s.id);
 check(exact(s,['id','name','format','widthMm','heightMm','titleBlock','projection','views'])&&typeof s.name==='string'&&s.name.length>0&&s.name.length<=96&&[...Object.keys(FORMATS),'Custom'].includes(s.format)&&[s.widthMm,s.heightMm].every(n=>Number.isFinite(n)&&n>=20&&n<=10000),'InvalidNativeGraph','Invalid drawing sheet dimensions.');
 if(s.format!=='Custom'){const expected=FORMATS[s.format];check([s.widthMm,s.heightMm].sort((a,b)=>a-b).every((n,i)=>n===expected[i]),'InvalidNativeGraph','Sheet dimensions do not match its ISO format.');}
 check(['first-angle','third-angle'].includes(s.projection)&&exact(s.titleBlock,['visible','title','number','revision'])&&typeof s.titleBlock.visible==='boolean'&&['title','number','revision'].every(k=>typeof s.titleBlock[k]==='string'&&s.titleBlock[k].length<=({title:128,number:96,revision:32}[k])),'InvalidNativeGraph','Invalid title block or projection.');
 check(Array.isArray(s.views)&&s.views.length<=256,'InvalidNativeGraph','Invalid drawing views.');
 const ids=new Set(s.views.map(v=>v.id));
 for(const v of s.views){entityId(v.id);check(exact(v,['id','name','orientation','direction','right','originMm','scale','hiddenLines','border','parentViewId','projection'])&&typeof v.name==='string'&&v.name.length>0&&v.name.length<=96&&ORIENTATIONS.includes(v.orientation)&&Array.isArray(v.originMm)&&v.originMm.length===2&&v.originMm.every(n=>Number.isFinite(n)&&Math.abs(n)<=1e6)&&Array.isArray(v.scale)&&v.scale.length===2&&v.scale.every(n=>Number.isFinite(n)&&n>0&&n<=1e6)&&typeof v.hiddenLines==='boolean'&&typeof v.border==='boolean','InvalidNativeGraph','Invalid view placement or scale.');
  if(v.orientation==='custom'){check([v.direction,v.right].every(a=>Array.isArray(a)&&a.length===3&&a.every(Number.isFinite)&&Math.abs(Math.hypot(...a)-1)<1e-8)&&Math.abs(v.direction.reduce((n,x,i)=>n+x*v.right[i],0))<1e-8,'InvalidNativeGraph','A custom projection requires orthonormal camera axes.');}
  check(!v.parentViewId||v.parentViewId!==v.id&&ids.has(v.parentViewId)&&['first-angle','third-angle'].includes(v.projection),'LostReference','Projected view source is missing.');
 }
 for(const v of s.views){const seen=new Set();let parent=v;while(parent?.parentViewId){check(!seen.has(parent.id),'InvalidNativeGraph','Cyclic projected views.');seen.add(parent.id);parent=s.views.find(x=>x.id===parent.parentViewId);}}
}
export function sheetCommand(value,name,input){
 const graph=value.native.graph,current=graph.drawings.find(d=>d.id===input.drawingId);
 check(!current||current.profile===PROFILE,'InvalidInput','Legacy drawing layouts use their original editor.');
 if(name==='cad.drawing.sheet.delete.v1'){check(current,'LostReference','Sheet no longer exists.');graph.drawings=graph.drawings.filter(d=>d!==current);return;}
 check(name==='cad.drawing.sheet.set.v1','UnsupportedCapability','Unknown sheet command.');
 const drawing={id:input.drawingId,revision:(current?.revision??-1)+1,profile:PROFILE,definitionId:current?.definitionId??graph.primaryDefinitionId,sheets:[structuredClone(input.sheet)]};
 if(current)graph.drawings.splice(graph.drawings.indexOf(current),1,drawing);else graph.drawings.push(drawing);
}
