import {DIMENSION_STYLE_SCHEMA,DIMENSION_TYPES_SCHEMA,DIMENSION_STYLE_LIBRARY_SCHEMA,validateStyleLibrary,dimensionStyle} from '../drawing/dimension-settings.mjs';
import {WORKSHOP_PROFILE_SCHEMA} from '../drawing/workshop-profile.mjs';
import {validate as validateDrawingSettings} from 'axiom-platform/tools';
import {PROFILE as SHEET_PROFILE,validateDrawing} from '../drawing/sheets.mjs';
import {validateSpatial} from '../assembly/native-profile.mjs';
import {definitionGraph} from '../components/context.mjs';
import {STEP_TYPE,validateStepFeature} from '../step/profile.mjs';
import {validateDependencyGraph} from '../parameters/dependencies.mjs';
import {REFERENCE_TYPE,validateReference} from '../reference/profile.mjs';
import {EXTRUSION_TYPE,validateExtrusion} from '../extrusion/profile.mjs';
import {validateParameter,evaluatedGraph} from '../parameters/profile.mjs';
import {SKETCH_TYPE,validateSketch} from '../sketch/profile.mjs';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import pkg from '../../package.json' with {type:'json'};
import lock from '../../package-lock.json' with {type:'json'};
import {check,validateMetadata} from '../document.mjs';
import {recipe,KERNEL} from '../lab/profile.mjs';
import {assemblyRecipe,SPATIAL} from '../assembly/profile.mjs';
import {TYPES,validateIntegration} from '../integration/profile.mjs';
let build={};try{build=JSON.parse(readFileSync(new URL('../../axiom-build.json',import.meta.url),'utf8'));}catch(e){if(e.code!=='ENOENT')throw e;}
export const PROVENANCE={schema:'axiom-native/1',kernel:KERNEL,spatial:SPATIAL,sketch:'PlaneGCS/@salusoft89/planegcs@1.3.0',nodeMajor:Number(process.versions.node.split('.')[0]),wrapper:'replicad@1.2.0',wrapperIntegrity:lock.packages['node_modules/replicad'].integrity,geometryIntegrity:lock.packages['node_modules/replicad-opencascadejs'].integrity,sketchIntegrity:lock.packages['node_modules/@salusoft89/planegcs'].integrity,creator:{version:pkg.version,commit:build.commit??null,channel:build.channel??'development'}};
const compatible=p=>p&&Object.keys(p).every(k=>Object.hasOwn(PROVENANCE,k))&&Object.keys(PROVENANCE).filter(k=>k!=='creator').every(k=>p[k]===PROVENANCE[k])&&keys(p.creator,['version','commit','channel'])&&/^\d+\.\d+\.\d+$/.test(p.creator.version)&&(p.creator.commit===null||/^[a-f0-9]{40}$/.test(p.creator.commit))&&['stable','experimental','development'].includes(p.creator.channel);
export const canonical=value=>JSON.stringify(value,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
export const hash=value=>'sha256:'+createHash('sha256').update(typeof value==='string'||Buffer.isBuffer(value)?value:canonical(value)).digest('hex');
export const keys=(v,allowed)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).every(k=>allowed.includes(k));
const id=x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,96}$/.test(x),text=(x,n=128)=>typeof x==='string'&&x.length>0&&x.length<=n;
export const digest=x=>typeof x==='string'&&/^sha256:[a-f0-9]{64}$/.test(x);
export const docId=x=>typeof x==='string'&&/^engineer-document:\/\/[0-9a-f-]{36}$/.test(x);
function boundedArray(v,n){check(Array.isArray(v)&&v.length<=n,'ResourceLimit','Native graph array exceeds its declared bound.');}
function acyclic(items,edges){const visiting=new Set(),done=new Set();const walk=id=>{check(!visiting.has(id),'DependencyCycle','Cyclic native dependency.');if(done.has(id))return;visiting.add(id);for(const next of edges(id))walk(next);visiting.delete(id);done.add(id);};for(const item of items)walk(item.id);}
function geometry(value){check(keys(value,['profile','kernel','spec'])&&value.profile==='E0.M2-probe-v0'&&value.kernel===KERNEL,'incompatibleVersion','Unsupported historical geometry runtime. Source preserved.');recipe(value.spec);}
export function emptyGraph(){return {primaryDefinitionId:'definition-main',definitions:[{id:'definition-main',name:'Main study',kind:'part',datumRoles:['origin','axis-z','plane-xy']}],parameters:[],features:[],instances:[],drawings:[],sources:[],dependencies:[]};}
export function validateGraph(g,{documentId,versions=[],depth=0,ancestors=[]}={}){
  check(depth<=4&&keys(g,['primaryDefinitionId','definitions','parameters','features','instances','drawings','sources','dependencies','spatial','drawingPreferences']),'InvalidNativeGraph','Unsupported graph fields or dependency depth.');
  if(g.drawingPreferences!==undefined)check(keys(g.drawingPreferences,['projection','dimensionStyle','dimensionTypes','styleLibrary','workshop'])&&['first-angle','third-angle'].includes(g.drawingPreferences.projection),'InvalidNativeGraph','Invalid drawing projection convention.');
  if(g.drawingPreferences?.workshop)validateDrawingSettings(WORKSHOP_PROFILE_SCHEMA,g.drawingPreferences.workshop);
  if(g.drawingPreferences?.dimensionStyle)validateDrawingSettings(DIMENSION_STYLE_SCHEMA,g.drawingPreferences.dimensionStyle);if(g.drawingPreferences?.dimensionTypes)validateDrawingSettings(DIMENSION_TYPES_SCHEMA,g.drawingPreferences.dimensionTypes);
  if(g.drawingPreferences?.styleLibrary){validateDrawingSettings(DIMENSION_STYLE_LIBRARY_SCHEMA,g.drawingPreferences.styleLibrary);validateStyleLibrary(g.drawingPreferences.styleLibrary);}if(g.drawingPreferences)dimensionStyle({},g.drawingPreferences);
  validateSpatial(g.spatial);const limits={definitions:512,parameters:4096,features:1024,instances:1024,drawings:256,sources:4,dependencies:512};const ids=new Set();
  for(const [name,limit]of Object.entries(limits)){boundedArray(g[name],limit);for(const item of g[name]){check(item&&id(item.id)&&!ids.has(item.id),'InvalidNativeGraph','Use globally unique stable entity IDs.');ids.add(item.id);}}
  const defs=new Map(g.definitions.map(d=>[d.id,d])),features=new Map(g.features.map(f=>[f.id,f])),params=new Map(g.parameters.map(p=>[p.id,p])),deps=new Map(g.dependencies.map(d=>[d.id,d]));
  check(defs.has(g.primaryDefinitionId),'LostReference','Missing primary definition.');
  for(const d of g.definitions){check(keys(d,['id','name','kind','datumRoles','material'])&&text(d.name)&&['part','assembly'].includes(d.kind)&&Array.isArray(d.datumRoles)&&d.datumRoles.length<=16&&new Set(d.datumRoles).size===d.datumRoles.length&&d.datumRoles.every(id),'InvalidNativeGraph','Invalid definition or datum roles.');if(d.material)check(keys(d.material,['name','densityKgM3'])&&text(d.material.name)&&Number.isFinite(d.material.densityKgM3)&&d.material.densityKgM3>0,'InvalidNativeGraph','Invalid material name or density.');}
  for(const p of g.parameters){if(p.profile){validateParameter(p,g);continue;}check(keys(p,['id','definitionId','name','unit','value','dependsOn'])&&defs.has(p.definitionId)&&text(p.name)&&['mm','rad','scalar'].includes(p.unit)&&Number.isFinite(p.value)&&Math.abs(p.value)<=1e6&&Array.isArray(p.dependsOn)&&p.dependsOn.length<=16&&p.dependsOn.every(x=>params.has(x)),'InvalidNativeGraph','Invalid literal parameter dependency. Expressions remain E1.');}
  acyclic(g.parameters,x=>params.get(x).dependsOn);
  for(const f of g.features){check(keys(f,['id','definitionId','type','dependsOn','parameterIds','data','selector','disabled'])&&(!Object.hasOwn(f,'disabled')||typeof f.disabled==='boolean')&&defs.has(f.definitionId)&&['geometry-probe','spatial-probe','datum-reference',STEP_TYPE,SKETCH_TYPE,EXTRUSION_TYPE,REFERENCE_TYPE,...TYPES].includes(f.type)&&Array.isArray(f.dependsOn)&&f.dependsOn.length<=16&&f.dependsOn.every(x=>features.has(x)&&features.get(x).definitionId===f.definitionId)&&Array.isArray(f.parameterIds)&&f.parameterIds.every(x=>params.has(x)),'InvalidNativeGraph','Invalid typed feature graph.');
    if(f.type===STEP_TYPE)validateStepFeature(f,definitionGraph(g,f.definitionId));if(f.type===REFERENCE_TYPE)validateReference(f,definitionGraph(g,f.definitionId));if(f.type===EXTRUSION_TYPE)validateExtrusion(f,definitionGraph(g,f.definitionId));if(f.type==='geometry-probe')geometry(f.data);if(f.type==='spatial-probe')assemblyRecipe(f.data);if(f.type==='datum-reference')check(f.selector&&!Object.hasOwn(f,'data'),'LostReference','A reference feature needs an explicit selector.');
    if(f.selector){check(keys(f.selector,['producerId','role','kind','kernel','state'])&&features.has(f.selector.producerId)&&f.dependsOn.includes(f.selector.producerId)&&text(f.selector.role)&&['face','edge','datum'].includes(f.selector.kind)&&f.selector.kernel===KERNEL&&['ResolvedStable','ResolvedReidentified','AmbiguousReference','LostReference'].includes(f.selector.state),'LostReference','Invalid semantic selector; transient indices are not references.');}
  }acyclic(g.features,x=>features.get(x).dependsOn);
  for(const d of g.dependencies){check(keys(d,['id','documentId','definitionId','policy','channel','requestedVersion','effectiveVersion','snapshot','locator','profile','versionNodeId','versionName','versionNotice','pendingVersionUpdate'])&&docId(d.documentId)&&d.documentId!==documentId&&!ancestors.includes(d.documentId)&&id(d.definitionId)&&['Pinned','Latest'].includes(d.policy)&&id(d.channel)&&digest(d.effectiveVersion)&&d.effectiveVersion===hash(d.snapshot)&&typeof d.locator==='string'&&d.locator.length<=256&&!/^[A-Za-z]:|^[/\\]|\\|:/.test(d.locator),'InvalidDependency','Invalid external identity, relative locator or cached snapshot.');
    if(d.versionName!==undefined)check(typeof d.versionName==='string'&&d.versionName.length>0&&d.versionName.length<=96,'InvalidDependency','Invalid logical version name.');
    if(d.profile!==undefined||d.versionNodeId!==undefined||d.versionNotice!==undefined||d.pendingVersionUpdate!==undefined){check(d.profile==='E4.M5-version-binding/1'&&typeof d.versionNodeId==='string'&&/^[a-f0-9-]{36}$/.test(d.versionNodeId),'InvalidDependency','Invalid version-series binding.');if(d.versionNotice)check(keys(d.versionNotice,['deletedNodeId','replacementNodeId','replacementName'])&&[d.versionNotice.deletedNodeId,d.versionNotice.replacementNodeId].every(x=>typeof x==='string'&&/^[a-f0-9-]{36}$/.test(x))&&text(d.versionNotice.replacementName),'InvalidDependency','Invalid deleted-version notice.');if(d.pendingVersionUpdate){const p=d.pendingVersionUpdate;check(keys(p,['selection','sourceHash','issues'])&&typeof p.selection==='string'&&p.selection.length<=96&&digest(p.sourceHash)&&Array.isArray(p.issues)&&p.issues.length<=128&&p.issues.every(i=>keys(i,['id','kind','message'])&&id(i.id)&&['Conflict','MissingReference'].includes(i.kind)&&typeof i.message==='string'&&i.message.length<=1024),'InvalidDependency','Invalid pending component update.');}}
    check(d.policy==='Latest'?!Object.hasOwn(d,'requestedVersion'):d.requestedVersion===d.effectiveVersion,'InvalidDependency','Pinned must retain its requested immutable version.');
    validateContent(d.snapshot,{depth:depth+1,ancestors:[...ancestors,documentId]});check(d.snapshot.documentId===d.documentId&&d.snapshot.graph.definitions.some(x=>x.id===d.definitionId),'LostReference','Cached source identity/definition mismatch.');}
  for(const i of g.instances){check(keys(i,['id','ownerDefinitionId','definitionId','dependencyId','transform'])&&defs.has(i.ownerDefinitionId)&&keys(i.transform,['position','quaternion'])&&Array.isArray(i.transform.position)&&i.transform.position.length===3&&i.transform.position.every(x=>Number.isFinite(x)&&Math.abs(x)<=1e6)&&Array.isArray(i.transform.quaternion)&&i.transform.quaternion.length===4&&i.transform.quaternion.every(Number.isFinite)&&Math.abs(Math.hypot(...i.transform.quaternion)-1)<1e-8,'InvalidNativeGraph','Invalid rigid occurrence transform.');
    check(i.dependencyId?deps.get(i.dependencyId)?.definitionId===i.definitionId:defs.has(i.definitionId),'LostReference','Missing instance definition.');}
  acyclic(g.definitions,x=>g.instances.filter(i=>i.ownerDefinitionId===x&&!i.dependencyId).map(i=>i.definitionId));
  const versionMap=new Map(versions.map(v=>[v.id,v.content]));
  const entityId=x=>{check(id(x)&&!ids.has(x),'InvalidNativeGraph','Duplicate drawing entity ID.');ids.add(x);};
  for(const drawing of g.drawings){if(drawing.profile===SHEET_PROFILE){check(Number.isSafeInteger(drawing.revision)&&drawing.revision>=0,'InvalidNativeGraph','Invalid drawing revision.');validateDrawing(drawing,g,entityId);continue;}check(keys(drawing,['id','revision','sheets','layout'])&&Number.isSafeInteger(drawing.revision)&&drawing.revision>=0,'InvalidNativeGraph','Invalid drawing revision.');boundedArray(drawing.sheets,4);
    if(drawing.layout!==undefined){
      const {layout}=drawing,validList=(items,allowed)=>Array.isArray(items)&&items.length>0&&new Set(items).size===items.length&&items.every(item=>allowed.includes(item));
      check(drawing.id==='drawing-e2-layout'&&keys(layout,['producerId','orientation','views','dimensions'])&&id(layout.producerId)
        &&['portrait','landscape'].includes(layout.orientation)&&validList(layout.views,['top','front'])
        &&validList(layout.dimensions,['width','depth'])&&(!layout.dimensions.includes('width')||layout.views.includes('top'))
        &&(!layout.dimensions.includes('depth')||layout.views.includes('front'))
        &&drawing.sheets.length===1&&drawing.sheets[0]?.size==='A4'&&drawing.sheets[0]?.views?.length===0,
      'InvalidNativeGraph','Invalid E2 drawing layout or dimension-to-view mapping.');
    }
    for(const sheet of drawing.sheets){entityId(sheet.id);check(keys(sheet,['id','size','views','notes'])&&['A0','A1','A2','A3','A4'].includes(sheet.size),'InvalidNativeGraph','Invalid native sheet metadata.');boundedArray(sheet.views,8);boundedArray(sheet.notes,32);
      const views=new Set();for(const view of sheet.views){entityId(view.id);views.add(view.id);check(keys(view,['id','model'])&&keys(view.model,['documentId','definitionId','versionId'])&&view.model.documentId===documentId&&digest(view.model.versionId)&&versionMap.get(view.model.versionId)?.graph.definitions.some(d=>d.id===view.model.definitionId),'LostReference','Drawing binds an explicit retained model version.');}
      for(const note of sheet.notes){entityId(note.id);check(keys(note,['id','viewId','text'])&&views.has(note.viewId)&&text(note.text,1024),'LostReference','Invalid note/source view.');}}
  }
  for(const s of g.sources){check(keys(s,['id','filename','bytes','sha256','base64','translator','fidelity'])&&text(s.filename)&&!/[\\/:]/.test(s.filename)&&Number.isSafeInteger(s.bytes)&&s.bytes>=0&&s.bytes<=32768&&typeof s.base64==='string'&&s.base64.length<=44000&&keys(s.translator,['id','version'])&&text(s.translator.id)&&text(s.translator.version)&&text(s.fidelity,512),'InvalidNativeGraph','Invalid preserved source attachment.');const data=Buffer.from(s.base64,'base64');check(data.length===s.bytes&&data.toString('base64')===s.base64&&hash(data)===s.sha256,'IntegrityError','Source attachment checksum mismatch.');}
  check(g.features.filter(f=>f.type===SKETCH_TYPE).length<=16,'ResourceLimit','At most sixteen editable sketches.');for(const f of g.features)if(f.type===SKETCH_TYPE)validateSketch(f,definitionGraph(g,f.definitionId),ids);
  evaluatedGraph(g);validateDependencyGraph({graph:g});validateIntegration(g);occurrencePaths(g);return g;
}
export function validateContent(c,{depth=0,ancestors=[]}={}){
  check(keys(c,['documentId','metadata','graph','experiment','assembly','provenance','localVersions','verification'])&&docId(c.documentId)&&compatible(c.provenance),'incompatibleVersion','Historical runtime/schema profile is unsupported. Original content preserved.');validateMetadata(c.metadata);
  const {verification,...body}=c;check(verification?.valid===true&&verification.inputHash===hash(body)&&keys(verification,['valid','inputHash','geometry','assembly','contentsChecked','featureEvidence']),'IntegrityError','Immutable content lacks its bound validation evidence.');
  boundedArray(c.localVersions,12);check(depth<=4,'ResourceLimit','Historical dependency closure is too deep.');const ids=new Set();for(const v of c.localVersions){check(keys(v,['id','content'])&&digest(v.id)&&!ids.has(v.id)&&hash(v.content)===v.id,'IntegrityError','Invalid historical local closure.');ids.add(v.id);validateContent(v.content,{depth:depth+1,ancestors});}
  validateGraph(c.graph,{documentId:c.documentId,versions:c.localVersions,depth,ancestors});if(c.experiment)geometry(c.experiment);if(c.assembly)assemblyRecipe(c.assembly);bindings(c);return c;
}
export function bindings(value){const features=value.graph?.features??value.native.graph.features;for(const [key,type]of [['experiment','geometry-probe'],['assembly','spatial-probe']]){const matches=features.filter(f=>f.type===type&&f.definitionId===(value.graph?.primaryDefinitionId??value.native.graph.primaryDefinitionId));check(matches.length<=1&&(!value[key]?matches.length===0:matches.length===1&&canonical(matches[0].data)===canonical(value[key])),'InvalidNativeGraph','Working probe and authoritative primary feature disagree.');}}
export function syncBindings(value){if(value.formatVersion!==1)return value;const g=value.native.graph;
  for(const [key,type,suffix]of [['experiment','geometry-probe','geometry'],['assembly','spatial-probe','spatial']])if(value[key]){let f=g.features.find(f=>f.type===type&&f.definitionId===g.primaryDefinitionId);if(!f){f={id:'feature-'+suffix,definitionId:g.primaryDefinitionId,type,dependsOn:[],parameterIds:[],data:value[key]};g.features.push(f);}f.data=structuredClone(value[key]);}
  return value;
}
export function contentOf(value){const graph=structuredClone(value.native.graph),wanted=new Set(graph.drawings.flatMap(d=>d.sheets.flatMap(s=>s.views.map(v=>v.model?.versionId).filter(Boolean)))),localVersions=value.native.versions.filter(v=>wanted.has(v.id));
  return {documentId:value.documentId,metadata:structuredClone(value.metadata),graph,...(value.experiment?{experiment:structuredClone(value.experiment)}:{}),...(value.assembly?{assembly:structuredClone(value.assembly)}:{}),provenance:PROVENANCE,localVersions:structuredClone(localVersions)};
}
export function validateNative(value){check(value.formatVersion===1&&keys(value,['formatId','formatVersion','documentId','revision','metadata','experiment','assembly','native'])&&keys(value.native,['graph','versions','publications']),'InvalidNativeGraph','Unknown native envelope fields.');
  const n=value.native;boundedArray(n.versions,12);boundedArray(n.publications,24);const ids=new Set();for(const v of n.versions){check(keys(v,['id','content'])&&digest(v.id)&&!ids.has(v.id)&&hash(v.content)===v.id,'IntegrityError','Immutable version bytes/hash changed.');ids.add(v.id);validateContent(v.content);check(v.content.documentId===value.documentId,'LostReference','Foreign local version.');}
  validateGraph(n.graph,{documentId:value.documentId,versions:n.versions});bindings(value);
  const pids=new Set();for(const p of n.publications){check(keys(p,['id','kind','versionId','channel','sequence'])&&id(p.id)&&!pids.has(p.id)&&p.kind==='publication'&&ids.has(p.versionId)&&id(p.channel)&&Number.isSafeInteger(p.sequence)&&p.sequence>0,'InvalidNativeGraph','Invalid publication record.');pids.add(p.id);}
  check(Buffer.byteLength(JSON.stringify(value,null,2)+'\n')<=2*1024*1024,'ResourceLimit','Native document exceeds 2 MiB.');return value;
}
export function upgrade(value){const {provisional,...copy}=structuredClone(value);return syncBindings({...copy,formatVersion:1,native:{graph:emptyGraph(),versions:[],publications:[]}});}
export function occurrencePaths(graph){const paths=[];const walk=(definitionId,path)=>{for(const i of graph.instances.filter(i=>i.ownerDefinitionId===definitionId)){check(paths.length<4096,'ResourceLimit','Expanded occurrences exceed 4096.');const next=[...path,i.id];paths.push({instanceId:i.id,definitionId:i.definitionId,dependencyId:i.dependencyId,path:next});if(!i.dependencyId)walk(i.definitionId,next);}};walk(graph.primaryDefinitionId,[graph.primaryDefinitionId]);return paths;}
