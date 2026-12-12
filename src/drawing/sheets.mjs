import {TITLE_BLOCK_SCHEMA,TEMPLATE_SCHEMA} from './title-block.mjs';
import {applySheetPatch} from './patch.mjs';
import {validateDrawingSketch} from './sketch.mjs';
import {validate as validateSchema} from 'axiom-platform/tools';
import {FEATURE_SCHEMA,SECTION_SCHEMA,DETAIL_SCHEMA} from './features.mjs';
import {FRAME_PRESETS,sheetPrintFrame} from './sheet-decorations.mjs';
import {check} from '../document.mjs';

export const PROFILE='E5.M1-sheets/1';
export const FORMATS={A4:[210,297],A3:[297,420],A2:[420,594],A1:[594,841],A0:[841,1189]};
export const ORIENTATIONS=['front','back','left','right','top','bottom','isometric','custom'];
const string={type:'string',minLength:1,maxLength:96},number={type:'number',minimum:-1e6,maximum:1e6};
const object=(properties,required=Object.keys(properties))=>({type:'object',properties,required,additionalProperties:false});
const vector=(count)=>({type:'array',minItems:count,maxItems:count,items:number});
export const VIEW_SCHEMA=object({id:string,name:string,orientation:{type:'string',enum:ORIENTATIONS},direction:vector(3),right:vector(3),originMm:vector(2),scale:{type:'array',minItems:2,maxItems:2,items:{type:'number',exclusiveMinimum:0,maximum:1e6}},hiddenLines:{type:'boolean'},border:{type:'boolean'},section:SECTION_SCHEMA,detail:DETAIL_SCHEMA,parentViewId:string,projection:{type:'string',enum:['first-angle','third-angle']}},['id','name','orientation','originMm','scale','hiddenLines','border']);
Object.assign(VIEW_SCHEMA.properties,{concealed:{type:'boolean'},hiddenEdges:{type:'array',maxItems:10000,items:{type:'string',minLength:1,maxLength:512}},hiddenLabels:{type:'array',maxItems:16,items:{type:'string',maxLength:64}},borderMarginMm:{type:'number',minimum:0,maximum:1000},rotationDeg:{type:'number',minimum:-360,maximum:360},processInterferingSolids:{type:'boolean'},borderType:{type:'string',enum:['solid','dashed','dotted','chain','double-chain']}});
export const SHEET_SCHEMA=object({id:string,name:string,format:{type:'string',enum:[...Object.keys(FORMATS),'Custom']},widthMm:{type:'number',minimum:20,maximum:10000},heightMm:{type:'number',minimum:20,maximum:10000},titleBlock:TITLE_BLOCK_SCHEMA,additionalTitleBlocks:{type:'array',maxItems:64,items:TITLE_BLOCK_SCHEMA},frame:object({preset:{type:'string',enum:Object.keys(FRAME_PRESETS)},margins:{type:'array',minItems:4,maxItems:4,items:{type:'number',minimum:0,maximum:1000}},template:TEMPLATE_SCHEMA},['preset','margins']),projection:{type:'string',enum:['first-angle','third-angle']},views:{type:'array',maxItems:256,items:VIEW_SCHEMA},features:{type:'array',maxItems:1024,items:FEATURE_SCHEMA}},['id','name','format','widthMm','heightMm','titleBlock','projection','views']);
const sparse=schema=>({...schema,required:[]});
export const SHEET_PATCH_SCHEMA=object({fields:sparse(object(Object.fromEntries(Object.entries(SHEET_SCHEMA.properties).filter(([key])=>!['id','views','features'].includes(key))))),upsertViews:{type:'array',maxItems:64,items:VIEW_SCHEMA},removeViews:{type:'array',maxItems:256,items:string},featureChanges:{type:'array',maxItems:64,items:object({id:string,fields:sparse(object(Object.fromEntries(Object.entries(FEATURE_SCHEMA.properties).filter(([key])=>key!=='id')))),removeProperties:{type:'array',maxItems:32,items:{type:'string',enum:Object.keys(FEATURE_SCHEMA.properties).filter(key=>key!=='id')}}},['id','fields'])},removeFeatures:{type:'array',maxItems:1024,items:string}},['fields']);
export function validateDrawing(drawing,graph,entityId){
 const exact=(v,allowed)=>v&&Object.keys(v).every(k=>allowed.includes(k));
 check(exact(drawing,['id','revision','profile','definitionId','sheets'])&&drawing.profile===PROFILE&&graph.definitions.some(d=>d.id===drawing.definitionId),'InvalidNativeGraph','Invalid drawing source definition.');
 check(Array.isArray(drawing.sheets)&&drawing.sheets.length===1,'InvalidNativeGraph','A drawing contains one independently editable sheet.');
 const s=drawing.sheets[0];entityId(s.id);
 check(exact(s,['id','name','format','widthMm','heightMm','titleBlock','additionalTitleBlocks','frame','projection','views','features'])&&typeof s.name==='string'&&s.name.length>0&&s.name.length<=96&&[...Object.keys(FORMATS),'Custom'].includes(s.format)&&[s.widthMm,s.heightMm].every(n=>Number.isFinite(n)&&n>=20&&n<=10000),'InvalidNativeGraph','Invalid drawing sheet dimensions.');
 if(s.format!=='Custom'){const expected=FORMATS[s.format];check([s.widthMm,s.heightMm].sort((a,b)=>a-b).every((n,i)=>n===expected[i]),'InvalidNativeGraph','Sheet dimensions do not match its ISO format.');}
 check(['first-angle','third-angle'].includes(s.projection)&&exact(s.titleBlock,Object.keys(TITLE_BLOCK_SCHEMA.properties))&&typeof s.titleBlock.visible==='boolean'&&['title','number','revision'].every(k=>typeof s.titleBlock[k]==='string'&&s.titleBlock[k].length<=({title:128,number:96,revision:32}[k])),'InvalidNativeGraph','Invalid title block or projection.');
 if(s.frame){validateSchema(SHEET_SCHEMA.properties.frame,s.frame);const [a,b,c,d]=sheetPrintFrame(s);check(c>a&&d>b,'InvalidInput','Frame margins must leave printable space.');}
 if(s.additionalTitleBlocks)validateSchema(SHEET_SCHEMA.properties.additionalTitleBlocks,s.additionalTitleBlocks);
 const blocks=[s.titleBlock,...(s.additionalTitleBlocks??[])];
 check(new Set(blocks.slice(1).map(b=>b.id)).size===blocks.length-1&&blocks.slice(1).every(b=>b.id),'InvalidNativeGraph','Title block instances need unique IDs.');
 for(const block of blocks)validateSchema(TITLE_BLOCK_SCHEMA,block);
 for(const t of [s.frame?.template,...blocks.flatMap(block=>[block.template,...(block.templates??[])])].filter(Boolean)){if(t.sketchData)validateDrawingSketch({id:'sheet-template-sketch',viewId:'title-block-view',sketchData:t.sketchData},graph,()=>{});const ids=new Set(t.items.map(i=>i.id));check(ids.size===t.items.length&&new Set(t.fields.map(f=>f.id)).size===t.fields.length,'InvalidNativeGraph','Duplicate title block element or field.');for(const f of t.annotations)check(['note','dimension'].includes(f.type)&&f.references.every(r=>r.viewId==='title-block-view'&&ids.has(r.edgeId)),'InvalidNativeGraph','Title block annotations must reference their own geometry.');}
 check(Array.isArray(s.views)&&s.views.length<=256,'InvalidNativeGraph','Invalid drawing views.');
 const ids=new Set(s.views.map(v=>v.id));
 for(const v of s.views){validateSchema(VIEW_SCHEMA,v);entityId(v.id);check(exact(v,['id','name','orientation','direction','right','originMm','scale','hiddenLines','border','parentViewId','projection','section','detail','rotationDeg','processInterferingSolids','borderType','borderMarginMm','concealed','hiddenEdges','hiddenLabels'])&&typeof v.name==='string'&&v.name.length>0&&v.name.length<=96&&ORIENTATIONS.includes(v.orientation)&&Array.isArray(v.originMm)&&v.originMm.length===2&&v.originMm.every(n=>Number.isFinite(n)&&Math.abs(n)<=1e6)&&Array.isArray(v.scale)&&v.scale.length===2&&v.scale.every(n=>Number.isFinite(n)&&n>0&&n<=1e6)&&typeof v.hiddenLines==='boolean'&&typeof v.border==='boolean','InvalidNativeGraph','Invalid view placement or scale.');
  check(!(v.section&&v.detail),'InvalidNativeGraph','A view cannot be both section and detail.');if(v.section){validateSchema(SECTION_SCHEMA,v.section);check(v.section.baseViewId===v.parentViewId&&Math.abs(Math.hypot(...v.section.normal2D)-1)<1e-8,'InvalidNativeGraph','Section requires a source view and unit cut normal.');}if(v.section?.reference)check(v.section.reference.viewId===v.parentViewId,'InvalidNativeGraph','Section anchor must belong to its source view.');if(v.detail?.reference)check(v.detail.reference.viewId===v.parentViewId,'InvalidNativeGraph','Detail anchor must belong to its source view.');if(v.detail){validateSchema(DETAIL_SCHEMA,v.detail);check(v.detail.baseViewId===v.parentViewId&&Math.hypot(...v.detail.a.map((x,i)=>x-v.detail.b[i]))>1e-6,'InvalidNativeGraph','Detail region is empty or has no base view.');}
  if(v.orientation==='custom'){check([v.direction,v.right].every(a=>Array.isArray(a)&&a.length===3&&a.every(Number.isFinite)&&Math.abs(Math.hypot(...a)-1)<1e-8)&&Math.abs(v.direction.reduce((n,x,i)=>n+x*v.right[i],0))<1e-8,'InvalidNativeGraph','A custom projection requires orthonormal camera axes.');}
  check(!v.parentViewId||v.parentViewId!==v.id&&ids.has(v.parentViewId)&&['first-angle','third-angle'].includes(v.projection),'LostReference','Projected view source is missing.');
 }
 for(const f of s.features??[]){validateSchema(FEATURE_SCHEMA,f);entityId(f.id);if(f.visibleColumns)check(['table','bom'].includes(f.type)&&f.visibleColumns.every(i=>i<(f.type==='bom'?8:Math.max(...f.cells.map(r=>r.length)))),'InvalidInput','Visible columns must belong to the selected table.');if(f.sketchData)validateDrawingSketch(f,graph,entityId);check(!f.viewId||ids.has(f.viewId),'LostReference','Annotation view is missing.');check(f.references.every(r=>ids.has(r.viewId)),'LostReference','Annotation source view is missing.');}
 for(const v of s.views){const seen=new Set();let parent=v;while(parent?.parentViewId){check(!seen.has(parent.id),'InvalidNativeGraph','Cyclic projected views.');seen.add(parent.id);parent=s.views.find(x=>x.id===parent.parentViewId);}}
}
export function sheetCommand(value,name,input){
 const graph=value.native.graph,current=graph.drawings.find(d=>d.id===input.drawingId);
 check(!current||current.profile===PROFILE,'InvalidInput','Legacy drawing layouts use their original editor.');
 if(name==='cad.drawing.sheet.delete.v1'){check(current,'LostReference','Sheet no longer exists.');graph.drawings=graph.drawings.filter(d=>d!==current);return;}
 if(name==='cad.drawing.sheet.patch.v1'){check(current,'LostReference','Sheet no longer exists.');return sheetCommand(value,'cad.drawing.sheet.set.v1',{drawingId:input.drawingId,sheet:applySheetPatch(current.sheets[0],input.patch)});}
 check(name==='cad.drawing.sheet.set.v1','UnsupportedCapability','Unknown sheet command.');
 const drawing={id:input.drawingId,revision:(current?.revision??-1)+1,profile:PROFILE,definitionId:current?.definitionId??graph.primaryDefinitionId,sheets:[structuredClone(input.sheet)]};
 if(drawing.sheets[0].features?.some(f=>f.type==='note'&&!f.text?.trim())){validateDrawing(drawing,graph,()=>{});drawing.sheets[0].features=drawing.sheets[0].features.filter(f=>f.type!=='note'||f.text?.trim());}
 if(current)graph.drawings.splice(graph.drawings.indexOf(current),1,drawing);else graph.drawings.push(drawing);
}
