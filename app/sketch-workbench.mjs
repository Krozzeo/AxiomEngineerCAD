import {editContextBar} from './edit-context-bar.mjs';
import {equationInspector} from './sketch-equation.mjs';
import {sketchTransforms} from './sketch-transform.mjs';
import {commandColumn,commandGrid,commandMenu,sizeCommand} from './ribbon-sizes.mjs';
import {segmentPath} from './segment-path.mjs';
import {arcFromPoints,circular,circularSegments,nearestParameter,polygonPoints,sketchPrimitive,rectanglePoints,splineSegments,interpolatedSplines,pointOn,equationSegments} from '/curves.mjs';
import {dragSnapExclusions} from './sketch-snap.mjs';
import {sketchHits} from './sketch-picking.mjs';
import {createSelectionMenu} from './selection-menu.mjs';
import {createConvertEntities} from './convert-entities.mjs';
import {sketchExternalReferences} from './sketch-external.mjs';
import {externalGeometry} from '/external-geometry.mjs';
import {searchSelect} from './search-select.mjs';
import {referenceName,relatesSelection,relationName} from '/sketch-references.mjs';
import {createSketchTargets} from './sketch-targets.mjs';
import {createSketchDimensions} from './sketch-dimensions.mjs';
import {M5_PROFILE,suggestedRelations,dimensions,measure,isImplicitReference,pointAt,splineHandleRoles,entityForReference,wholeReference} from '/relation-kinds.mjs';
import {createSketchManager} from './sketch-manager.mjs';
import {solvePreview,warmSketchSolver,previewTimings} from './sketch-solver-client.mjs';
import './interaction-workbench.mjs';
import {editorDocument as document} from './editor-document.mjs';
import {icon} from './icons.mjs';
import {api,context,invoke,mutate as commandMutation} from './cad-commands.mjs';
import {project,screenRay,normalView,normalTarget,fitCamera} from './cad-camera.mjs';
const $=id=>document.getElementById(id),ns='http://www.w3.org/2000/svg',v=window.engineerViewport,r=v.renderer,modelCanvas=r.canvas;
let canvas=modelCanvas,paperSession=null,paperAnnotation=null,paperAnnotationHost=null;
const editorFrame=()=>paperSession?paperSession.frame():r.presentedFrame;
const referenceScene=()=>paperSession?paperSession.scene:r.scene;
const panel=document.createElement('section');panel.id='edit-sketch-editor';panel.hidden=true;panel.innerHTML='<svg id="edit-sketch-canvas" preserveAspectRatio="none" role="application" tabindex="0" aria-label="Sketch geometry in Model"></svg><p id="edit-sketch-status" role="status"></p>';panel.prepend(editContextBar(document,{nameId:'edit-sketch-heading',supportId:'edit-sketch-support',actions:[{id:'edit-sketch-fit',label:'Fit sketch'},{id:'edit-sketch-align',label:'Normal to · F8'},{id:'edit-sketch-exit',label:'Exit sketch'}]}));canvas.parentElement.append(panel);
const ribbon=document.querySelector('[data-operations=Sketch]');ribbon.innerHTML='<button id="edit-sketch-open">'+icon('sketch')+' Edit sketch</button><label hidden>Support<select id="edit-sketch-plane"><option value="xy">Front (XY)</option><option value="xz">Top (XZ)</option><option value="yz">Right (YZ)</option><option value="selection">Selected planar face</option></select></label><button id="edit-sketch-convert" hidden>Convert legacy document</button><button id="edit-sketch-new">'+icon('sketch')+' New sketch</button><div id="edit-sketch-tools"></div><label><input id="edit-sketch-construction" type="checkbox"> Construction</label><button id="edit-sketch-cancel" aria-label="Cancel draft" title="Cancel draft" disabled>'+icon('close')+'</button>';
const inspector=document.createElement('section');inspector.id='edit-sketch-inspector';inspector.hidden=true;inspector.innerHTML='<input id="edit-sketch-inspector-heading" aria-label="Selection name" maxlength="128"><p id="edit-sketch-plane-info"></p><p id="edit-sketch-dof"></p><form id="edit-sketch-edit"><strong id="edit-sketch-entity-type"></strong><div id="edit-sketch-fields"></div><label class="sketch-construction-toggle"><input id="edit-sketch-entity-construction" type="checkbox">Constructive</label><div class="sketch-inspector-actions"><button type="submit" id="edit-sketch-update">Update geometry</button><button type="button" id="edit-sketch-delete">Delete</button></div></form><section id="edit-sketch-relations"><header class="sketch-section-heading"><h4 id="edit-sketch-value-heading">Constraints</h4><button id="edit-sketch-constraint-delete" title="Delete selected relation" aria-label="Delete selected relation" hidden></button><button id="edit-sketch-constraints-clear" title="Clear related constraints" aria-label="Clear related constraints"></button></header><div id="edit-sketch-constraint-list" role="listbox" aria-label="Related constraints"></div><h5 id="sketch-targets-heading" hidden>Targets</h5><div id="sketch-constraint-targets"></div><form id="edit-sketch-dimension-edit" hidden><label>Value <span id="sketch-dimension-unit">(mm)</span><input id="edit-sketch-dimension-value" type="number" step="any"></label><button id="edit-sketch-dimension-update" type="submit">Update dimension</button><button id="sketch-edit-expression" type="button" hidden>Edit parameter expression</button></form><label class="sketch-construction-toggle"><input id="edit-sketch-reference" type="checkbox">Reference</label><section id="sketch-relation-suggestions"><h4>Add relations</h4><div id="sketch-relation-choices"></div></section></section><button id="edit-sketch-delete-sketch">Delete sketch</button>';$('inspector-content').append(inspector);
const fallbackPreviewTimings=[];
let relationHover=null,targetHover=null,inspectionRefs=[],current=null,items=[],selected=null,mode='select',anchor=null,hover=null,base=null,busy=false,editDraft=false,diagnosis=null,diagnosisKey=null,diagnosing=null,transition=null,drag=null,preview=null,previewTask=null,previewTarget=null,previewSequence=0,committingDrag=false,featureTarget=null,seenRevision=-1,retainedCamera=null,refreshing=false;
let openingSketch=false,externalPicking=false;
const externalRefs=sketchExternalReferences({getState:()=>current?{id:current.sketchId,revision:current.documentRevision,frame:current.localFrame??current.frame,items:current.items}:null,getScene:()=>paperSession?referenceScene():window.engineerDefinitionScene?.(r.scene)??r.scene,onCandidate:entity=>{items=[...items,entity];}});
function convertSources(){
 if(paperSession)return selectionRefs().map(ref=>items.find(e=>e.id===ref.entityId)?.external).filter(Boolean).map(target=>({target}));
 const candidates=v.entities(),targets=selectionRefs().map(ref=>items.find(e=>e.id===ref.entityId)).filter(isImplicitReference).map(e=>e.external);
 if(['datum','vertex','edge','face'].includes(v.selection?.kind))targets.push(v.selection);
 return targets.map(target=>({target,selectionId:candidates.find(e=>e.kind===target.kind&&e.producerId===target.producerId&&e.role===target.role&&JSON.stringify(e.occurrencePath)===JSON.stringify(target.occurrencePath))?.selectionId}));
}
const internalAnchor=c=>c.driving&&['fixed','radius'].includes(c.type)&&c.refs.length===1&&items.some(e=>e.id===c.refs[0].entityId&&e.referenceOnly);
const inheritedLinkedDimension=c=>!c.driving&&current?.operations?.some(o=>o.kind==='transform'&&o.inherited?.includes(c.id));

const externalButton=document.createElement('button');externalButton.id='sketch-external-reference';externalButton.innerHTML=icon('convert')+' Convert Entities';externalButton.title='Convert selected external references into ordinary sketch geometry with projection relations';ribbon.append(externalButton);
const converter=createConvertEntities({button:externalButton,getState:()=>current?{id:current.sketchId,frame:current.frame,context:current.editContext}:null,getScene:referenceScene,mutate,selectMode:()=>document.querySelector('[data-sketch-tool=select]').click(),status:text=>status(text),onActive:active=>{externalPicking=active;inspector.hidden=active;if(active)document.querySelector('.proof-inspector').hidden=true;},onHover:id=>{hoverSequence++;window.engineerHoverReference?.(id);},onSelected:ids=>{window.engineerSketchReferences?.(ids);draw();},initialSelection:convertSources});
async function addExternal(target,selectionId){converter.pick(target,selectionId);}
let trimStroke=null,previousSpline=null,upstreamHover=null,upstreamHoverRole=null;
let queuedPlacements=0,placementEpoch=0,placementTicket=0,optimisticAnchor=null,optimisticCursor=null;
const optimisticEntities=[];
const queuedTools=new Set(['point','line','circle','rectangle','midpoint-line','center-rectangle']);
let placementPoints=[],arcStart=null,arcStartSnap=null,draftPoint=null,anchorSnap=null,cursorSnap=null,lastSketchPointer=null;
const status=text=>{$('edit-sketch-status').textContent=text;$('wb-hint').textContent=text;};
const selectedRef=()=>selected?.kind==='component'?{entityId:selected.entityId,role:selected?.role}:null;
const point=(e,role)=>role==='midpoint'?e.a.map((n,i)=>(n+e.b[i])/2):e[role];
const refs=e=>e.type==='point'?['point']:e.type==='line'?['a','b','midpoint']:e.type==='circle'?['center']:e.type==='arc'?['a','b','center']:e.type==='spline'?['a','b','control1','control2']:e.type==='equation-curve'?['a','b']:[];
const error=fn=>event=>{try{Promise.resolve(fn(event)).catch(e=>status(e.message));}catch(e){status(e.message);}};
function action(id,fn){$(id).addEventListener('click',error(fn));}

const paperName=document.createElement('input');
paperName.setAttribute('aria-label','Template name');
paperName.maxLength=128;
paperName.hidden=true;
inspector.prepend(paperName);
paperName.addEventListener('change',error(()=>{
 const name=paperName.value.trim();
 if(!name)throw Error('Enter a template name.');
 paperSession.rename(name);current.name=name;
 $('edit-sketch-heading').textContent=name;
}));
paperName.addEventListener('keydown',event=>{if(event.key==='Enter')paperName.blur();});
function updatePaperName(){
 paperName.hidden=!paperSession||!!selected||mode!=='select';
 if(!paperName.hidden&&document.activeElement!==paperName)paperName.value=current.name;
}
const paperButtons=['Note','Input field'].map((name,index)=>{
 const button=document.createElement('button');
 button.type='button';button.hidden=true;button.className='operation-command';
 button.innerHTML=icon(index?'parameters':'drawing')+'<span>'+name+'</span>';
 button.onclick=()=>{
  ribbon.querySelector('[data-sketch-tool=select]').click();
  paperAnnotation={place:index?paperSession.addField:paperSession.addNote,kind:index?'field':'note'};
  status('Click the sheet to place '+name.toLowerCase()+'.');
 };
 $('edit-sketch-cancel').before(button);return button;
});
function readPaper(data,bindings=null,bindingNames=null){
 const drivers=paperSession.drivers();
 bindings??=Object.fromEntries(drivers.map(d=>[d.constraintId,d.parameterId??d.constraintId]));
 bindingNames??=Object.fromEntries(drivers.map(d=>[d.constraintId,d.expression??current.parameters.find(p=>p.id===d.parameterId)?.name??d.parameterId]));
 current={...current,profile:data.profile,plane:data.plane,items:data.entities,constraints:data.constraints,
  operations:sketchOperations(data),bindings,bindingNames,documentRevision:current.documentRevision+1};
 current.editContext={...current.editContext,expectedDocumentRevision:current.documentRevision};
 items=externalRefs.merge(current.items);preview=null;renderList();
}
let paperMutation=null;
function mutatePaper(name,inputs){
 if(paperMutation)throw Error('Finish the current operation first.');
 const job=changePaper(name,inputs).finally(()=>{if(paperMutation===job)paperMutation=null;});
 paperMutation=job;return job;
}
async function changePaper(name,inputs){
 if(busy)throw Error('Finish the current operation first.');
 if(previewTask)await previewTask;
 const session=paperSession;
 busy=true;editDraft=false;anchor=hover=base=null;
 try{
  const before=session.snapshot();
  const result=await session.change(name,externalRefs.inputs(inputs,current.editContext));
  if(session!==paperSession)return result;
  paperUndo.push(before);paperRedo.length=0;
  readPaper(result.data,result.bindings,result.bindingNames);await getDiagnosis();draw();
  status('Template sketch updated. Apply Sheet to save.');
  return result;
 }finally{busy=false;}
}
const modelParent=modelCanvas.parentElement;
const paperFrame={origin:[0,0,0],u:[1,0,0],v:[0,1,0],normal:[0,0,1]};
let paperHandlers=null;
const paperUndo=[],paperRedo=[];
async function openPaper(session){
 if(current)await exit();
 if(transition)await transition;
 previousRibbonTab=document.querySelector('.ribbon-tabs [aria-selected=true]')?.textContent.trim()??null;
 const editContext=await context();
 paperSession=session;canvas=session.canvas;paperUndo.length=paperRedo.length=0;
 const parent=canvas.parentElement;parent.append(panel);
 dimensionUI.mount(canvas);
 const pointer=event=>{if(canvas.contains(event.target)||panel.contains(event.target))onDown(event);};
 const suppress=event=>{if(!event.target.closest?.('.sketch-heading')){event.preventDefault();event.stopImmediatePropagation();}};
 parent.addEventListener('pointerdown',pointer,true);
 canvas.addEventListener('click',suppress,true);
 canvas.addEventListener('drawing-navigation-changed',draw);
 paperHandlers=()=>{parent.removeEventListener('pointerdown',pointer,true);canvas.removeEventListener('click',suppress,true);
  canvas.removeEventListener('drawing-navigation-changed',draw);};
 current={sketchId:session.id,name:session.name,frame:paperFrame,localFrame:paperFrame,editContext,
  definitionId:session.definitionId,documentRevision:-1,bindings:{},bindingNames:{},parameters:session.parameters,
  constraintsAvailable:true};
 externalRefs.clear();inspectionRefs=[];selected=null;mode='select';diagnosis=null;diagnosisKey=null;
 panel.hidden=false;canvas.dataset.sketchEditing='true';
 $('edit-sketch-heading').textContent=session.name;
 $('edit-sketch-support').textContent=session.support;
 $('edit-sketch-exit').textContent='Finish template';
 for(const button of paperButtons)button.hidden=false;
 document.querySelector('.ribbon-tabs button:nth-child(3)').click();
 window.engineerDock.openPanel('inspector');inspector.hidden=false;
 document.querySelector('.proof-inspector').hidden=true;
 readPaper(session.data());
 ribbon.querySelector('[data-sketch-tool=select]').click();
 updateSketchActions();
 status('Editing '+session.support+' · F8 fits the sheet.');
 await getDiagnosis();draw();
}
function closePaper(){
 if(transition)return transition;
 const session=paperSession;
 if(paperAnnotationHost)paperAnnotationHost.hidden=true;
 paperAnnotationHost=null;
 transition=(async()=>{
  await placeTask;await previewTask;await paperMutation?.catch(()=>{});
  draftCancel();paperHandlers?.();paperHandlers=null;
  delete canvas.dataset.sketchEditing;
  canvas=modelCanvas;paperSession=paperAnnotation=null;current=null;items=[];selected=null;inspectionRefs=[];
  modelParent.append(panel);dimensionUI.mount(modelCanvas);panel.hidden=true;inspector.hidden=true;
  paperName.hidden=true;toolHelp.hidden=true;
  $('edit-sketch-exit').textContent='Exit sketch';
  for(const button of paperButtons)button.hidden=true;
  if(previousRibbonTab){
   [...document.querySelectorAll('.ribbon-tabs button')].find(button=>button.textContent.trim()===previousRibbonTab)?.click();
   previousRibbonTab=null;
  }
  updateSketchActions();manager.render();await session.finish();
 })().finally(()=>transition=null);
 return transition;
}
// Coalesce only concurrent reads of the same source revision; never retain completed data.
const sketchReads=new Map();
async function inspect(id){const editContext=await context(),key=editContext.scope.sessionId+':'+editContext.expectedDocumentRevision+':'+id;if(sketchReads.has(key))return sketchReads.get(key);const request=inspectSource(id,editContext);sketchReads.set(key,request);const clear=()=>{if(sketchReads.get(key)===request)sketchReads.delete(key);};request.then(clear,clear);return request;}
async function inspectSource(id,editContext){const [meta,source]=await Promise.all([invoke('sketch.inspect',{sketchId:id,offset:0,limit:1,maxBytes:14000},'ReadOnly',editContext),api('document')]);const snapshot=source.document.native.graph.features.find(f=>f.id===id);if(!snapshot)throw Error('The sketch is no longer present.');const all=snapshot.data.entities,constraints=snapshot.data.constraints??[];if(source.document.revision!==meta.documentRevision)throw Error('Source changed while reading sketch. Reopen it before editing.');const bindings=Object.fromEntries((source.document.native?.graph.parameters??[]).flatMap(p=>(p.targets??[]).filter(t=>t.kind==='dimension'&&t.sketchId===id).map(t=>[t.constraintId,p.id])));const parameters=(source.document.native?.graph.parameters??[]).filter(p=>p.profile&&(p.definitionId===null||p.definitionId===meta.definitionId||p.definitionId===source.document.native.graph.primaryDefinitionId)),bindingNames=Object.fromEntries(Object.entries(bindings).map(([id,parameterId])=>[id,parameters.find(p=>p.id===parameterId)?.name??parameterId]));const data=source.document.native.graph.features.find(f=>f.id===id).data;
 return {...meta,localFrame:meta.frame,frame:window.engineerComponentContext?.definitionId===snapshot.definitionId?window.engineerComponentFrame(meta.frame):meta.frame,items:all,constraints,editContext,bindings,bindingNames,parameters,operations:sketchOperations(data)};}
function sketchOperations(data){
 const all=data.entities;
 return [
  ...(data.conversions??[]).map(o=>({...o,name:'Convert Entities',kind:'convert',entities:o.entityIds.map(id=>all.find(e=>e.id===id))})),
  ...all.filter(e=>e.converted&&!(data.conversions??[]).some(o=>o.entityIds.includes(e.id))).map(e=>({id:'legacy-'+e.id,name:'Convert Entities',kind:'convert',entities:[e]})),
  ...(data.mirrors??[]).map(o=>({...o,name:'Mirror Entities',kind:'transform'})),
  ...(data.patterns??[]).map(o=>({...o,name:o.mode==='circular'?'Circular Sketch Pattern':'Sketch Pattern',kind:'transform'})),
  ...all.filter(e=>e.type==='equation-curve').map(e=>({...e,name:'Equation Driven Curve',kind:'equation'}))
 ];
}
async function getDiagnosis(){const key=current?.sketchId+':'+current?.documentRevision;if(key===diagnosisKey)return;if(diagnosing){await diagnosing;if(current&&current.sketchId+':'+current.documentRevision!==diagnosisKey)return getDiagnosis();return;}diagnosing=loadDiagnosis().finally(()=>diagnosing=null);return diagnosing;}
const solverData=()=>({profile:current.profile,entities:items,constraints:[...(current.constraints??[]),...externalRefs.anchors()]});
async function loadDiagnosis(){if(!current?.constraintsAvailable)return;const id=current.sketchId,revision=current.documentRevision,ctx=current.editContext;let result;try{result=await solvePreview(solverData());}catch(error){if(paperSession){result={...await paperSession.solve(),previewFallback:true};}else{result={...await invoke('sketch.diagnostics',{sketchId:id},'ReadOnly',ctx),entityStates:{},pointStates:{},conflicts:[],lost:[],redundant:[],references:[],previewFallback:true,previewFallbackReason:error.message};for(const projection of ['entities','constraints']){let offset=0;do{const page=await invoke('sketch.diagnostics',{sketchId:id,projection,offset,limit:25,maxBytes:14000},'ReadOnly',ctx);for(const item of page.items)if(projection==='entities'){result.entityStates[item.id]=item.state;if(item.referenceDOF){result.evidence??={};result.evidence.referenceDOF??={};for(const [role,dof]of Object.entries(item.referenceDOF))result.evidence.referenceDOF[item.id+':'+role]=dof;}if(item.coordinates){result.evidence??={};result.evidence.coordinateStates??={};for(const [key,state]of Object.entries(item.coordinates))result.evidence.coordinateStates[item.id+':'+key]=state;}for(const [role,state]of Object.entries(item.points))result.pointStates[item.id+':'+role]=state;}else {if(item.state==='Inconsistent')result.conflicts.push(item.id);if(item.state==='LostReference')result.lost.push(item.id);if(item.state==='RedundantConsistent')result.redundant.push(item.id);if(item.value!==undefined)result.references.push({id:item.id,value:item.value});}offset=page.nextOffset;}while(offset!==null);}}}if(current?.sketchId===id&&current.documentRevision===revision){diagnosis=result;diagnosisKey=id+':'+revision;renderDiagnostics();if(!editDraft){renderRelations();renderFields();}draw();}}
async function mutate(name,inputs,ctx){
 if(paperSession)return mutatePaper(name,inputs);if(busy)throw Error('Finish the current operation first.');if(previewTask)await previewTask;if(busy)throw Error('Finish the current operation first.');busy=true;editDraft=false;anchor=hover=base=null;if(name!=='sketch.drag')preview=null;panel.setAttribute('aria-busy','true');inspector.inert=true;ribbon.inert=true;try{let result;try{result=await commandMutation(name,externalRefs.inputs(inputs,ctx??current?.editContext),ctx??current?.editContext);}catch(error){await refresh(true);if(current)await getDiagnosis();throw error;}await refresh(true);await Promise.all([current?getDiagnosis():null,queuedPlacements>1?null:rebuild()]);status(result.validation?.diagnostics?.status==='Inconsistent'?'Relation conflict · last-good geometry retained. Select the red relation to inspect or remove it.':'Validated working revision. Save to persist.');return result;}finally{busy=false;panel.removeAttribute('aria-busy');inspector.inert=false;ribbon.inert=false;}}
async function rebuild(){if(paperSession){draw();return;}for(let attempt=0;attempt<50;attempt++){try{await v.build({reuseCurrent:true});break;}catch(error){if(!/projectBusy/.test(error.message)||attempt===49)throw error;await new Promise(resolve=>setTimeout(resolve,100));}}for(let i=0;i<300;i++){const d=await api('document'),state=await api('proof/status');if(state.current&&state.job?.state==='completed'&&v.proof?.manifestId===state.manifestId&&v.proof?.revision===d.status.revision){await r.serial;return;}if(state.job&&['failed','cancelled'].includes(state.job.state))throw Error(state.job.error?.message??'Model rebuild failed.');await new Promise(resolve=>setTimeout(resolve,16));}throw Error('Model rebuild remains pending. Inspect Activity.');}
async function refresh(force=false){if(paperSession)return;if((refreshing||busy||committingDrag)&&!force)return;refreshing=true;try{const source=await api('document');if(source.status.revision<seenRevision)return;seenRevision=source.status.revision;$('edit-sketch-convert').hidden=source.document.formatVersion===1;if(current){const f=source.document.native?.graph.features.find(f=>f.id===current.sketchId&&f.type==='sketch-primitives');if(!f){await exit({build:false});return;}if((editDraft||anchor||drag||busy||committingDrag)&&!force){if(source.status.revision!==current.documentRevision)status('Document changed elsewhere. Reopen the sketch before applying this draft.');return;}const requested=current.sketchId,inspected=await inspect(requested);if(current?.sketchId!==requested||inspected.documentRevision<current.documentRevision||(!force&&(editDraft||anchor||drag||busy||committingDrag)))return;current=inspected;r.activeSketchFrame=current.frame;items=externalRefs.merge(current.items);preview=null;if(selected?.kind==='component'&&!items.some(e=>e.id===selected.entityId))selected=null;if(selected?.kind==='constraint'&&!current.constraints.some(c=>c.id===selected.constraintId))selected=null;renderList();await getDiagnosis();draw();}}finally{refreshing=false;}}
let previousRibbonTab=null;
async function open(id,{focus=true,upgrade=true,remote=false,alignView=true}={}){if(paperSession)await closePaper();if(window.engineerFeatureConstruction?.()||window.engineerMateConstruction||window.engineerAssemblyConstruction)throw Error('Apply or cancel the current operation before editing a sketch.');if(!id)throw Error('Select a sketch in Manager first.');if(!current&&previousRibbonTab===null)previousRibbonTab=document.querySelector('.ribbon-tabs [aria-selected=true]')?.textContent.trim()??null;dimensionUI.cancel();targetEditor.cancel();if(busy)throw Error('Finish the current operation first.');busy=true;openingSketch=true;if(!remote)window.dispatchEvent(new CustomEvent('engineer-local-view-change'));updateSketchActions();panel.setAttribute('aria-busy','true');inspector.inert=true;ribbon.inert=true;try{converter.cancel();externalRefs.clear();current=await inspect(id);window.dispatchEvent(new CustomEvent('engineer-document-changed',{detail:await api('document')}));if(!remote)window.dispatchEvent(new CustomEvent('engineer-local-view-change'));if(upgrade&&current.profile!==M5_PROFILE){await commandMutation('sketch.upgrade',{sketchId:id,profile:M5_PROFILE},current.editContext);current=await inspect(id);}await invoke('sketch.edit.begin',{sketchId:id},'MainMutation',current.editContext);updateSketchActions();items=current.items;inspectionRefs=[];r.activeSketchFrame=current.frame;mode='select';$('model-content').dataset.constructionTool='select';selected=null;editDraft=false;anchor=hover=base=draftPoint=anchorSnap=cursorSnap=lastSketchPointer=null;panel.hidden=false;$('model-content').dataset.sketchEditing='true';document.body.classList.add('editing-sketch');canvas.hidden=false;$('proof-source').value='';$('edit-sketch-heading').textContent=current.name;$('edit-sketch-support').textContent=planeLabel(current.plane);for(const b of ribbon.querySelectorAll('[data-sketch-tool]'))b.setAttribute('aria-pressed',String(b.dataset.sketchTool==='select'));if(focus){window.engineerDock.openPanel('model');if(!document.body.classList.contains('separated-panel'))window.engineerDock.openPanel('inspector');}document.querySelector('.ribbon-tabs button:nth-child(3)').click();window.dispatchEvent(new CustomEvent('engineer-sketch-selection',{detail:null}));await v.clear();toolHelp.hidden=true;inspector.dataset.creation='false';inspector.hidden=converter.active;document.querySelector('.proof-inspector').hidden=true;renderList();await getDiagnosis();await rebuild();if(alignView)await align({toggle:false,remote});window.dispatchEvent(new CustomEvent('engineer-visibility-changed'));status('Editing on '+planeLabel(current.plane)+' · F8 or double middle click aligns to this plane.');}finally{openingSketch=false;busy=false;panel.removeAttribute('aria-busy');inspector.inert=false;ribbon.inert=false;updateSketchActions();}}
function exit({build=true,remote=false}={}){if(queuedPlacements)return placeTask.then(()=>exit({build,remote}));if(paperSession)return closePaper();if(transition)return transition;transition=(async()=>{const finishedId=current?.sketchId;if(current&&!remote){const s=await api('cad/status');if(s.editingSketchId===current.sketchId)await commandMutation('sketch.edit.finish',{sketchId:current.sketchId},await context());}if(!remote)window.dispatchEvent(new CustomEvent('engineer-local-view-change'));previewSequence++;hoverSequence++;window.engineerSketchReferences?.([]);window.engineerHoverReference?.(0);converter.cancel();transform.cancel();equationTool.cancel();mode='select';toolHelp.hidden=true;for(const b of ribbon.querySelectorAll('[data-sketch-tool]'))b.setAttribute('aria-pressed','false');externalRefs.clear();current=null;inspectionRefs=[];r.activeSketchFrame=null;items=[];selected=anchor=hover=base=drag=preview=draftPoint=anchorSnap=cursorSnap=lastSketchPointer=null;editDraft=false;panel.hidden=true;delete $('model-content').dataset.sketchEditing;delete $('model-content').dataset.constructionTool;document.body.classList.remove('editing-sketch');inspector.hidden=true;document.querySelector('.proof-inspector').hidden=false;if(build)await rebuild();window.dispatchEvent(new CustomEvent('engineer-visibility-changed'));manager.render();modelStatus.hidden=true;dimensionUI.cancel();targetEditor.cancel();if(!remote&&finishedId){const item=window.engineerSourceItems?.().find(i=>i.id===finishedId);if(item)await window.engineerSelectSource(item);}updateSketchActions();if(previousRibbonTab){[...document.querySelectorAll('.ribbon-tabs button')].find(b=>b.textContent.trim()===previousRibbonTab)?.click();previousRibbonTab=null;}})().finally(()=>transition=null);return transition;}
function planeLabel(p){if(p.kind==='datum'&&p.producerId)return window.engineerSourceItems?.().find(i=>i.producerId===p.producerId)?.name??'Reference plane';if(p.role?.startsWith('planar:'))return 'Planar face · '+(window.engineerSourceItems?.().find(i=>i.id===p.producerId)?.name??p.producerId);return p.kind==='datum'?({xy:'Front (XY)',xz:'Top (XZ)',yz:'Right (YZ)'}[p.role]):p.producerId+' · '+p.role+' planar face';}
function align({toggle=true,remote=false}={}){if(!current)return;if(paperSession)return paperSession.reset();return r.orient({...normalTarget(r.camera,current.frame.normal,{toggle,right:current.frame.u}),center:[...current.frame.origin],pan:[0,0]},{remote});}
function world(p){return current.frame.origin.map((n,i)=>n+current.frame.u[i]*p[0]+current.frame.v[i]*p[1]);}
function fit(){if(!current)return;if(paperSession)return paperSession.reset();const ps=items.filter(e=>!e.referenceOnly).flatMap(e=>circular(e)?[[e.center[0]-e.radius,e.center[1]-e.radius],[e.center[0]+e.radius,e.center[1]+e.radius]]:refs(e).map(k=>point(e,k))).map(world);return r.orient({...fitCamera(ps,canvas.width/canvas.height),...normalView(current.frame.normal,{right:current.frame.u})});}
function coordinate(event){if(event.sketchCoordinate)return [...event.sketchCoordinate];if(paperSession)return paperSession.coordinate(event);const rect=canvas.getBoundingClientRect(),frame=r.presentedFrame,ray=screenRay(frame?.camera??r.camera,(event.clientX-rect.left)/rect.width,(event.clientY-rect.top)/rect.height,frame?frame.width/frame.height:canvas.width/canvas.height,frame?.projection??r.projection),dot=(a,b)=>a.reduce((s,n,i)=>s+n*b[i],0),den=dot(ray.direction,current.frame.normal);if(Math.abs(den)<1e-8)throw Error('The sketch plane is edge-on. Press F8 to align.');const t=dot(current.frame.origin.map((n,i)=>n-ray.origin[i]),current.frame.normal)/den,q=ray.origin.map((n,i)=>n+t*ray.direction[i]-current.frame.origin[i]);if(t<0)throw Error('The support plane is behind the camera. Press F8 to align.');return [dot(q,current.frame.u),dot(q,current.frame.v)].map(n=>Math.round(n*1e6)/1e6);}
function draftCancel(){paperAnnotation=null;paperSession?.previewAnnotation?.(null);placementEpoch++;optimisticEntities.length=0;optimisticAnchor=optimisticCursor=null;equationTool.cancel();converter.cancel();dimensionUI.cancel();targetEditor.cancel();if(current)renderRelations();previewSequence++;arcStart=arcStartSnap=null;placementPoints=[];previousSpline=upstreamHover=null;marquee=trimStroke=null;transform.cancel();draftPoint=anchorSnap=cursorSnap=null;anchor=hover=base=drag=preview=null;draw();status('Draft cancelled. Stored geometry is unchanged.');}
const sketchTools=['select','point','line','circle','rectangle','arc','polygon','spline','control-spline','equation-curve','split','trim','midpoint-line','center-rectangle','three-rectangle','three-circle','three-arc'];
const toolNames={spline:'Spline','control-spline':'Control Point Spline','equation-curve':'Equation Driven Curve','midpoint-line':'Midpoint Line','center-rectangle':'Center Rectangle','three-rectangle':'3-Point Rectangle','three-circle':'3-Point Circle','three-arc':'3-Point Arc'};
const multiClick={'control-spline':4,'three-rectangle':3,'three-circle':3,'three-arc':3};
let polygonSides=6,marquee=null;

const optionBox=document.createElement('div');optionBox.className='sketch-tool-options';
optionBox.innerHTML='<label data-tool-option="polygon" hidden>Polygon sides <input id="sketch-polygon-sides" type="number" min="3" max="12" value="6"></label><label data-tool-option="arc" hidden><input id="sketch-arc-major" type="checkbox"> Major arc</label>';
const toolHelp=document.createElement('section');toolHelp.id='sketch-tool-help';toolHelp.hidden=true;
const helpTitle=document.createElement('h3'),helpText=document.createElement('p');
toolHelp.append(helpTitle,helpText,optionBox);inspector.prepend(toolHelp);
const sidesInput=optionBox.querySelector('#sketch-polygon-sides');
sidesInput.addEventListener('keydown',event=>{
 if(event.key!=='Enter')return;event.preventDefault();
 if(sidesInput.checkValidity())polygonSides=sidesInput.valueAsNumber;
 sidesInput.value=polygonSides;sidesInput.select();draw();
});
sidesInput.addEventListener('change',()=>{if(sidesInput.checkValidity()){polygonSides=sidesInput.valueAsNumber;draw();}});

optionBox.addEventListener('input',()=>draw());
const instructions={'equation-curve':'Set the equation and its interval, then Apply.',spline:'Place three points on the spline. Hold Shift at an endpoint to continue with tangent continuity.',select:'Select or drag a point or segment.',point:'Click the support plane to place a point.',line:'Choose the start point, then the end.',circle:'Choose the center, then a point on the circle.',rectangle:'Choose opposite corners.',arc:'Choose the arc center, the start, then the end.',polygon:'Choose the polygon center and its first vertex.',split:'Click inside the line or arc at the split location.',trim:'Click the part of a line or arc to remove between intersections.',
 'control-spline':'Click the start, two control points and the end to create a cubic spline.',
 'midpoint-line':'Click the midpoint, then one endpoint. The other endpoint is reflected across the midpoint.',
 'center-rectangle':'Click the center, then an outer corner.',
 'three-rectangle':'Click two corners of the first edge, then place the opposite edge.',
 'three-circle':'Click three distinct points on the circumference.',
 'three-arc':'Click the start, an intermediate point and the end of the arc.'};
for(const tool of sketchTools){
 const b=document.createElement('button');b.dataset.sketchTool=tool;
 const name=toolNames[tool]??tool[0].toUpperCase()+tool.slice(1);
 b.innerHTML=icon(tool)+' '+name;
 b.addEventListener('click',event=>{
  if(!current&&tool!=='select')return;
  if(event.isTrusted)window.dispatchEvent(new CustomEvent('engineer-local-view-change'));
  mode=tool;$('model-content').dataset.constructionTool=tool;dimensionUI.cancel();draftCancel();
  for(const x of ribbon.querySelectorAll('[data-sketch-tool]'))x.setAttribute('aria-pressed',String(x===b||x.closest('.ribbon-split')?.contains(b)&&x.parentElement===b.closest('.ribbon-split')));
  for(const option of optionBox.children)option.hidden=option.dataset.toolOption!==mode;
  if(tool==='equation-curve'){
   choose(null);window.engineerDock.openPanel('inspector');equationTool.open().catch(error=>status(error.message));return;
  }
  toolHelp.hidden=tool==='select';inspector.dataset.creation=String(!toolHelp.hidden);
  if(!toolHelp.hidden){
   choose(null);helpTitle.textContent=name;helpText.textContent=instructions[tool];
   window.engineerDock.openPanel('inspector');
   if(tool==='polygon'){sidesInput.value=polygonSides;sidesInput.focus();sidesInput.select();}
  }
  status(instructions[tool]);
 });
 $('edit-sketch-tools').append(b);
}
async function sketchParameters(){
 if(paperSession)return current.parameters;
 const {document:source}=await api('document'),graph=source.native.graph;
 const definition=graph.features.find(f=>f.id===current?.sketchId)?.definitionId;
 return graph.parameters.filter(p=>!p.definitionId||p.definitionId===definition);
}
const equationTool=equationInspector({document,host:inspector,mutate,context:()=>current,parameters:sketchParameters,
 construction:()=>$('edit-sketch-construction').checked,select:id=>{ribbon.querySelector('[data-sketch-tool=select]').click();if(id)choose({kind:'component',entityId:id,role:'entity'});},status,
 onActive:active=>{inspector.dataset.operation=String(active);draw();}});
const transform=sketchTransforms({document,host:inspector,ribbon,getState:()=>current?{id:current.sketchId,items,context:current.editContext}:null,
 selected:()=>selectionRefs(),selectMode:()=>ribbon.querySelector('[data-sketch-tool=select]').click(),label:ref=>refLabel(ref),mutate,
 parameters:sketchParameters,
 openInspector:()=>window.engineerDock.openPanel('inspector'),redraw:draw,status,onActive:active=>{inspector.dataset.operation=String(active);inspector.hidden=false;document.querySelector('.proof-inspector').hidden=true;}
});
function choose(value,{clearModel=true,remote=false,add=false,dimensionInput=false}={}){if(transform.consume(value))return;if(!dimensionInput&&dimensionUI.consume(value))return;if(targetEditor.consume(value)){window.dispatchEvent(new CustomEvent('engineer-local-view-change'));return;}if(add&&value?.kind==='component'){const refs=selectionRefs(),index=refs.findIndex(r=>r.entityId===value.entityId&&r.role===value.role);if(index>=0)refs.splice(index,1);else if(refs.length<16)refs.push({entityId:value.entityId,role:value.role});value=refs.length===1?{kind:'component',...refs[0]}:refs.length?{kind:'components',refs}:null;}if(!remote)window.dispatchEvent(new CustomEvent('engineer-local-view-change'));editDraft=false;selected=value;toolHelp.hidden=mode==='select'||mode==='equation-curve'||!!value;inspector.dataset.creation=String(!toolHelp.hidden);if(value?.kind==='component')inspectionRefs=[{entityId:value.entityId,role:value.role}];else if(value?.kind==='components')inspectionRefs=structuredClone(value.refs);else if(value===null)inspectionRefs=[];if(clearModel){window.dispatchEvent(new CustomEvent('engineer-sketch-selection',{detail:value}));if(!paperSession)v.clear().catch(()=>{});document.querySelector('.proof-inspector').hidden=true;inspector.hidden=false;}renderList();draw();}
const selectionRefs=()=>['components','operation'].includes(selected?.kind)?selected.refs:selected?.kind==='component'?[{entityId:selected.entityId,role:selected?.role}]:[];
const manager=createSketchManager({async editOperation(operation){
 if(operation.kind==='convert')return converter.edit(operation);
 if(operation.kind==='transform')return transform.edit(operation);
 ribbon.querySelector('[data-sketch-tool=equation-curve]').click();return equationTool.open(operation);
},getState:()=>current?{id:current.sketchId,items:items.filter(e=>!e.referenceOnly&&(!e.external||e.converted)),selected,operations:current.operations,allItems:items}:null,select:(ref,options)=>{
 if(mode!=='select')ribbon.querySelector('[data-sketch-tool=select]').click();
 choose(ref,options);
},hover:ref=>{hover=ref;draw();},removeOperation:operationId=>mutate('sketch.operation.delete',{sketchId:current.sketchId,operationId}),remove:entityIds=>mutate('sketch.entities.delete',{sketchId:current.sketchId,entityIds}),construction:async(id,construction)=>{const entity=structuredClone(items.find(e=>e.id===id));entity.construction=construction;await mutate('sketch.entity.update',{sketchId:current.sketchId,entity,unit:'mm'});}});
function renderList(){manager.render();if(!current)return;updatePaperName();$('edit-sketch-plane-info').textContent=planeLabel(current.plane);renderFields();renderRelations();renderDiagnostics();}
const modelStatus=document.createElement('p');modelStatus.id='sketch-model-status';modelStatus.hidden=true;canvas.parentElement.append(modelStatus);
const dimensionUI=createSketchDimensions({canvas,getState:()=>current?{id:current.sketchId,items:preview??items,constraints:current.constraints.filter(c=>!internalAnchor(c)&&!inheritedLinkedDimension(c)&&!(c.name==='On edge'&&c.refs.some(ref=>items.find(e=>e.id===ref.entityId)?.converted))),selected,mode,diagnosis,frame:current.frame,context:current.editContext}:null,coordinate,select:choose,mutate,redraw:draw,status,pickComponent:hit,pickExternal,isBound:id=>current?.bindings?.[id]??false,bindingName:id=>current?.bindingNames?.[id]??null,focusValue:focusDimensionValue});
function organizeSketchRibbon(){
 const tool=name=>ribbon.querySelector('[data-sketch-tool="'+name+'"]');
 const split=(name,alternatives)=>commandMenu(tool(name),alternatives.map(tool));
 const smart=$('sketch-dimension-tool');
 const dimensionMenu=commandMenu(smart,[...ribbon.querySelectorAll('[data-dimension-tool]')],'large');
 ribbon.prepend(sizeCommand($('edit-sketch-new'),'large'),sizeCommand($('edit-sketch-open'),'large'),dimensionMenu,sizeCommand(tool('select'),'large'));
 const tools=$('edit-sketch-tools');
 tools.replaceChildren(commandGrid([
  [split('line',['midpoint-line']),split('rectangle',['center-rectangle','three-rectangle']),split('circle',['three-circle'])],
  [split('arc',['three-arc']),tool('polygon'),split('spline',['control-spline','equation-curve'])],
  [tool('split'),tool('trim'),tool('point')]
 ]));
 const construction=$('edit-sketch-construction'),label=construction.parentElement;
 construction.role='switch';construction.setAttribute('aria-label','Construction');label.className='sketch-construction-control';
 label.replaceChildren(construction);label.insertAdjacentHTML('afterbegin',icon('construction'));label.title='Construction geometry';
 ribbon.append(commandColumn([externalButton,$('sketch-mirror'),commandMenu($('sketch-pattern'),[$('sketch-circular-pattern')],'medium')]),sizeCommand($('edit-sketch-cancel'),'large'));
}
organizeSketchRibbon();
const targetEditor=createSketchTargets({getState:()=>current?{id:current.sketchId,items,constraints:current.constraints,selected,context:current.editContext}:null,mutate,render:()=>{renderRelations();draw();},status,onDraft:active=>editDraft=active,onHover:ref=>{targetHover=ref;draw();}});
function renderDiagnostics(){if(!current)return;const ref=inspectionRefs.length===1?inspectionRefs[0]:null,dof=ref?diagnosis?.evidence?.referenceDOF?.[ref.entityId+':'+ref.role]:null;$('edit-sketch-dof').hidden=!selected;$('edit-sketch-dof').textContent=ref?String(dof??'?')+' DOF':selected?.kind==='components'?'Multiple components':selected?.kind==='constraint'?'Relation':diagnosis?diagnosis.status+' · '+(diagnosis.remainingDOF??'?')+' DOF'+(diagnosis.conflicts.length?' · conflicts: '+diagnosis.conflicts.join(', '):'')+(diagnosis.lost?.length?' · missing: '+diagnosis.lost.join(', '):''):'Solve pending';$('edit-sketch-dof').dataset.solveStatus=diagnosis?.status??'Pending';modelStatus.hidden=false;modelStatus.textContent=diagnosis?diagnosis.status+' · '+(diagnosis.remainingDOF??'?')+' DOF':'Solve pending';}
function renderFields(){const ref=inspectionRefs.length===1?inspectionRefs[0]:null,e=items.find(e=>e.id===ref?.entityId);$('edit-sketch-edit').hidden=!e;if(!e)return;const pointOnly=['point','a','b','center','control1','control2','midpoint'].includes(ref.role),keys=pointOnly?[ref.role]:['point','a','b','center','control1','control2','radius'];$('edit-sketch-entity-type').textContent=referenceName(items,ref);$('edit-sketch-entity-construction').parentElement.hidden=ref.role!=='entity'&&e.type!=='point';$('edit-sketch-entity-construction').checked=e.construction;$('edit-sketch-entity-construction').disabled=!!e.referenceOnly;const root=$('edit-sketch-fields');root.replaceChildren();for(const k of keys){const value=k==='midpoint'?point(e,k):e[k];if(value===undefined)continue;const row=document.createElement('div');row.className='sketch-coordinate-row';const title=document.createElement('span');title.textContent={center:'C:',a:'A:',b:'B:',point:'P:',midpoint:'M:',control1:'C1:',control2:'C2:',radius:'Ø:'}[k];row.append(title);for(const [i,n]of(Array.isArray(value)?value:[value]).entries()){const label=document.createElement('label'),input=document.createElement('input');input.type='number';input.step='any';input.required=true;input.value=k==='radius'?n*2:n;input.dataset.field=k;input.dataset.coordinate=i;input.dataset.factor=k==='radius'?'2':'1';input.id='edit-sketch-value-'+k+'-'+i;input.readOnly=!!e.referenceOnly||(diagnosis?.evidence?.coordinateStates?.[e.id+':'+k+(k==='radius'?'':':'+i)]??(k==='midpoint'?diagnosis?.pointStates?.[e.id+':midpoint']:null))==='FullyDefined';input.title=input.readOnly?'Value locked by driving relations':'Editable coordinate';label.textContent=k==='radius'?'':i?'Y':'X';label.append(input);row.append(label);}root.append(row);}}
function relatedConstraints(){return inspectionRefs.length?current.constraints.filter(c=>!internalAnchor(c)&&relatesSelection(c,inspectionRefs,items)):selected?.kind==='constraint'?current.constraints.filter(c=>c.id===selected.constraintId):[];}
const refLabel=ref=>referenceName(items,ref);
function renderRelations(){const root=$('edit-sketch-constraint-list');root.replaceChildren();const cs=(current.constraints??[]).filter(c=>!internalAnchor(c)),visible=relatedConstraints();for(const c of visible){const b=document.createElement('button');b.type='button';b.dataset.constraintId=c.id;b.setAttribute('aria-pressed',String(selected?.constraintId===c.id));b.setAttribute('role','option');b.setAttribute('aria-selected',String(selected?.constraintId===c.id));let value=dimensions.includes(c.type)?c.driving?c.value:diagnosis?.references.find(m=>m.id===c.id)?.value:null;b.textContent=(c.name??c.type)+(value!==null&&value!==undefined?' · '+Number(c.type==='angle'?value*180/Math.PI:value).toFixed(2).replace(/\.00$/,'')+(c.type==='angle'?'°':' mm'):'')+(!c.driving?' (reference)':'');b.title=c.refs.map(refLabel).join(' ↔ ');b.className='sketch-relation';b.dataset.state=diagnosis?.lost?.includes(c.id)?'lost':diagnosis?.conflicts.includes(c.id)?'conflict':'valid';if(b.dataset.state==='lost')b.textContent+=' · Missing reference';if(b.dataset.state==='conflict')b.textContent+=' · Conflict';b.addEventListener('pointerenter',()=>{relationHover=c.id;draw();});b.addEventListener('pointerleave',()=>{relationHover=null;draw();});b.addEventListener('click',()=>choose({kind:'constraint',constraintId:c.id}));root.append(b);}
 $('edit-sketch-constraint-delete').innerHTML=icon('delete');$('edit-sketch-constraints-clear').innerHTML=icon('clear');$('edit-sketch-constraint-delete').hidden=selected?.kind!=='constraint';$('edit-sketch-constraints-clear').disabled=!visible.length;
 const c=cs.find(c=>c.id===selected?.constraintId),dim=c&&dimensions.includes(c.type),bound=c&&current.bindings?.[c.id];inspector.classList.toggle('dimension-inspector',!!dim);$('edit-sketch-constraint-list').hidden=!!dim;$('edit-sketch-relations').hidden=!selected;$('edit-sketch-reference').parentElement.hidden=!dim;$('edit-sketch-reference').checked=dim?!c.driving:false;$('edit-sketch-reference').disabled=!!bound;targetEditor.draw();renderTitle();
 $('edit-sketch-value-heading').textContent=dim?'Value':'Constraints';const form=$('edit-sketch-dimension-edit');form.hidden=!dim;if(dim){form.replaceChildren();const unit=document.createElement('span');unit.id='sketch-dimension-unit';unit.textContent=c.type==='angle'?'(deg)':'(mm)';unit.hidden=true;const wanted=c.type==='angle'?'rad':'mm',options=(current.parameters??[]).filter(p=>p.unit===wanted||p.unitMode==='auto'&&!(p.targets?.length)).map(p=>({value:p.id,label:p.name})),control=searchSelect({document,field:'dimension-driver',label:'Value or parameter',options,value:bound??'',allowNumber:true,disabled:!c.driving,onSelect:id=>{setDimensionParameter(c,id).catch(error=>status(error.message));},onExpression:source=>{setDimensionExpression(c,source).catch(error=>status(error.message));},onLiteral:value=>{setDimensionLiteral(c,value).catch(error=>status(error.message));}});control.input.id='edit-sketch-dimension-value';if(!bound){const shown=c.driving?c.value:diagnosis?.references.find(r=>r.id===c.id)?.value??c.value;control.setLiteral(c.type==='angle'?shown*180/Math.PI:shown);}const row=document.createElement('div');row.className='sketch-dimension-driver';const table=document.createElement('table');table.id='sketch-dimension-value-table';const cell=table.insertRow().insertCell();cell.append(control.element);row.append(table);const source=document.createElement('button');source.type='button';source.id='sketch-edit-expression';source.title='Go to source';source.setAttribute('aria-label','Go to source');source.innerHTML=icon('separate');source.onclick=()=>window.dispatchEvent(new CustomEvent('engineer-open-dimension-source',{detail:{parameterId:bound,sketchId:current.sketchId,constraintId:c.id}}));row.append(source);form.append(unit,row);}
 const choices=$('sketch-relation-choices');choices.replaceChildren();const refs=selectionRefs(),single=refs.length===1&&wholeReference(refs[0])&&entityForReference(items,refs[0])?.type==='line'&&!isImplicitReference(entityForReference(items,refs[0])),types=refs.length===2?suggestedRelations(items,refs):single?['horizontal','vertical']:[];
 if(equationBodyContact(refs))types.push('equation-tangent');if(refs.length&&refs.every(ref=>{const entity=items.find(e=>e.id===ref.entityId);return !isImplicitReference(entity)&&entity?.type!=='equation-curve';}))types.push('fixed');for(const type of types){const b=document.createElement('button');b.type='button';b.dataset.addRelation=type;b.innerHTML=icon('constraint-'+type)+'<span></span>';b.querySelector('span').textContent=({fixed:'Fix selected','horizontal-points':'Horizontal','vertical-points':'Vertical','point-on-line':'Coincident with line','equal-curve-length':'Equal curve length'}[type]??type[0].toUpperCase()+type.slice(1));b.addEventListener('click',error(()=>addGeometric(type)));choices.append(b);}$('sketch-relation-suggestions').hidden=!types.length;
}
function focusDimensionValue(){const input=$('edit-sketch-dimension-value');if(input&&!input.disabled){input.focus({preventScroll:true});input.select();}}
async function setDimensionLiteral(c,value){if(!c.driving)throw Error('Reference dimensions are measured and cannot drive.');if(!Number.isFinite(value))throw Error('Enter a finite dimension value.');const constraint={...c,value:c.type==='angle'?value*Math.PI/180:value};await mutate('sketch.constraint.update',{sketchId:current.sketchId,constraint,...(current.bindings?.[c.id]?{unbind:true}:{})});choose({kind:'constraint',constraintId:c.id});focusDimensionValue();}
async function setDimensionExpression(c,valueExpression){if(!c.driving)throw Error('Reference dimensions cannot drive.');await mutate('sketch.constraint.update',{sketchId:current.sketchId,constraint:c,unbind:true,valueExpression});choose({kind:'constraint',constraintId:c.id});focusDimensionValue();}
async function setDimensionParameter(c,parameterId){if(!c.driving)throw Error('Make the dimension driving before binding a parameter.');const previous=current.bindings?.[c.id];if(previous===parameterId)return;const target={kind:'dimension',sketchId:current.sketchId,constraintId:c.id};await mutate('parameter.bind',{parameterId,target,enabled:true,...(previous?{previousParameterId:previous,previousTarget:target}:{})});choose({kind:'constraint',constraintId:c.id});focusDimensionValue();}
function equationBodyContact(refs){
 if(refs.length!==2||!refs.every(wholeReference))return null;
 const shapes=refs.map(ref=>entityForReference(items,ref)),index=shapes.findIndex(e=>e?.type==='equation-curve'),other=shapes[1-index];
 if(index<0||!other||other.type!=='line'&&!circular(other))return null;
 const equation=shapes[index],distance=point=>{
  if(circular(other))return Math.abs(Math.hypot(...point.map((n,i)=>n-other.center[i]))-other.radius);
  const dx=other.b[0]-other.a[0],dy=other.b[1]-other.a[1];
  return Math.abs(dx*(point[1]-other.a[1])-dy*(point[0]-other.a[0]))/Math.hypot(dx,dy);
 };
 const possible=['a','b'].filter((_,i)=>equation.tangents?.[i]).map(role=>({role,distance:distance(pointAt(items,{entityId:equation.id,role}))})).sort((a,b)=>a.distance-b.distance);
 if(!possible.length)return null;
 return refs.map((ref,i)=>i===index?{...ref,role:possible[0].role}:ref);
}
async function addGeometric(type){const selectedRefs=selectionRefs(),refs=type==='equation-tangent'?equationBodyContact(selectedRefs)??selectedRefs:selectedRefs;if(!refs.length)return;const constraints=[];if(type==='fixed'){const points=new Map();for(const ref of refs){const e=items.find(e=>e.id===ref.entityId);if(splineHandleRoles(ref.role)){for(const role of splineHandleRoles(ref.role))points.set(e.id+':'+role,{entityId:e.id,role});}else if(ref.role!=='entity')points.set(ref.entityId+':'+ref.role,ref);else {for(const role of e.type==='line'?['a','b']:e.type==='circle'?['center']:['point'])points.set(e.id+':'+role,{entityId:e.id,role});if(e.type==='circle')constraints.push({id:'relation-'+crypto.randomUUID(),type:'radius',refs:[{entityId:e.id,role:'entity'}],driving:true,value:e.radius});}}for(const ref of points.values())constraints.push({id:'relation-'+crypto.randomUUID(),type:'fixed',refs:[ref],driving:true,value:point(items.find(e=>e.id===ref.entityId),ref.role)});}else constraints.push({id:'relation-'+crypto.randomUUID(),type,refs:structuredClone(refs),driving:true,value:null});await mutate('sketch.constraints.add',{sketchId:current.sketchId,constraints});choose({kind:'constraint',constraintId:constraints.at(-1).id});}
function svg(tag,attributes,parent=$('edit-sketch-canvas')){const n=document.createElementNS(ns,tag);for(const [k,value]of Object.entries(attributes))n.setAttribute(k,String(value));parent.append(n);return n;}
warmSketchSolver();
function linkedOperation(id){return current?.operations?.find(o=>o.kind==='transform'&&o.generated?.includes(id));}
function sketchEntityState(id){
 const operation=linkedOperation(id),state=diagnosis?.entityStates?.[id];
 if(!operation?.mode||!diagnosis?.valid)return state;
 const reference=operation.reference;
 const fixedPoint=reference&&diagnosis.pointStates?.[reference.entityId+':'+reference.role]==='FullyDefined';
 const fixedDirection=reference&&diagnosis.entityStates?.[reference.entityId]==='FullyDefined';
 return (operation.mode==='circular'?fixedPoint:fixedDirection)&&operation.entityIds.every(id=>diagnosis.entityStates?.[id]==='FullyDefined')?'FullyDefined':state;
}
const colors={UnderDefined:'#0000ff',FullyDefined:'#000000',Inconsistent:'#ff0000',LostReference:'#00a000',SingularOrIndeterminate:'#ff0000'};
function draw(){$('edit-sketch-cancel').disabled=!(current&&(anchor||drag||marquee||trimStroke||mode==='equation-curve'||converter.active||transform.active||dimensionUI.active||editDraft));if(!current||panel.hidden)return;const sourceRefs=selected?.kind==='constraint'?current.constraints.find(c=>c.id===selected.constraintId)?.refs??[]:selectionRefs();const targets=sourceRefs.map(ref=>items.find(e=>e.id===ref.entityId)?.external).filter(Boolean);window.engineerSketchReferences?.(converter.active?converter.selections:v.entities().filter(e=>targets.some(t=>e.kind===t.kind&&e.producerId===t.producerId&&e.role===t.role&&JSON.stringify(e.occurrencePath)===JSON.stringify(t.occurrencePath))).map(e=>e.id));const frame=editorFrame();if(!frame)return;const rect=canvas.getBoundingClientRect(),parent=panel.parentElement.getBoundingClientRect();Object.assign(panel.style,{left:(rect.left-parent.left)+'px',top:(rect.top-parent.top)+'px',width:rect.width+'px',height:rect.height+'px'});const root=$('edit-sketch-canvas');root.replaceChildren();root.setAttribute('viewBox',`0 0 ${frame.width} ${frame.height}`);const scale=frame.width/Math.max(1,rect.width),p=q=>project(world(q),frame.matrix,frame.width,frame.height),activeConstraint=current.constraints?.find(c=>c.id===selected?.constraintId),affected=new Set(activeConstraint?.refs.filter(ref=>ref.role==='entity').map(r=>r.entityId));const hoverConstraint=current.constraints?.find(c=>c.id===relationHover),relatedHover=new Set(hoverConstraint?.refs.filter(ref=>ref.role==='entity').map(r=>r.entityId));
 if(trimStroke){svg('polyline',{points:trimStroke.points.map(q=>p(q).slice(0,2).join(',')).join(' '),fill:'none',stroke:'#ff8000','stroke-width':2*scale,'stroke-dasharray':4*scale},root);}
 if(paperSession){
  const [cx,cy]=p([0,0]);
  svg('path',{d:`M${cx-5} ${cy}H${cx+5}M${cx} ${cy-5}V${cy+5}`,stroke:'#3d697c','stroke-width':1.5},root);
 }
 const managerHovered=hover?.kind==='components'?hover.refs:[],externalManagerHover=managerHovered.filter(ref=>items.find(e=>e.id===ref.entityId)?.referenceOnly);
 const featureSelected=v.selection?.kind==='feature'&&v.selection.producerId===current.sketchId,featureHovered=window.engineerHoveredSource?.()?.id===current.sketchId;const drawOne=(e,draft=false)=>{if(e.referenceOnly||e.external&&!e.converted)return;const active=transform.highlighted.some(ref=>ref.entityId===e.id&&ref.role==='entity')||featureSelected||selected?.entityId===e.id&&selected?.role==='entity'||selectionRefs().some(ref=>ref.entityId===e.id&&ref.role==='entity')||affected.has(e.id),over=featureHovered||hover?.refs?.some(ref=>ref.entityId===e.id)||relatedHover.has(e.id)||targetHover?.entityId===e.id&&targetHover?.role==='entity'||hover?.entityId===e.id&&hover?.role==='entity',baseColor=colors[sketchEntityState(e.id)]??'#0000ff',color=draft==='pending'?'#0000ff':draft==='operation'?'#e9bf00':draft==='active-reference'?'#7979ff':active?'#7979ff':over||draft?'#ff8000':baseColor;if(e.referenceOnly&&!active&&!over&&!selectionRefs().some(ref=>ref.entityId===e.id)&&!activeConstraint?.refs.some(ref=>ref.entityId===e.id)&&!hoverConstraint?.refs.some(ref=>ref.entityId===e.id))return;let seg=[];if(e.type==='line')seg=[[e.a,e.b]];else if(e.type==='rectangle'){const q=rectanglePoints(e.a,e.b,e.corner)??[];seg=q.map((a,i)=>[a,q[(i+1)%4]]);}else if(e.type==='spline')seg=splineSegments(e);else if(e.type==='equation-curve')seg=equationSegments(e);else if(circular(e))seg=circularSegments(e);else if(e.type==='polygon'){const q=polygonPoints(e.center,e.vertex,e.sides);seg=q.map((a,i)=>[a,q[(i+1)%q.length]]);}const d=segmentPath(seg,p),g=svg('g',{'data-sketch-entity':draft==='pending'?'pending':e.id??'draft'});
 if(!draft&&e.type==='spline'&&selectionRefs().some(ref=>ref.entityId===e.id))for(const [endpoint,control] of [['a','control1'],['b','control2']]){
  const [a,b]=[p(e[endpoint]),p(e[control])],angle=Math.atan2(b[1]-a[1],b[0]-a[0]),wing=5*scale;
  const tips=[angle-.55,angle+.55].map(theta=>[b[0]-Math.cos(theta)*wing,b[1]-Math.sin(theta)*wing]);
  const role='handle-'+endpoint,selectedHandle=selectionRefs().some(ref=>ref.entityId===e.id&&ref.role===role)||activeConstraint?.refs.some(ref=>ref.entityId===e.id&&ref.role===role);
  svg('path',{d:segmentPath([[a,b],[b,tips[0]],[b,tips[1]]],q=>q),stroke:selectedHandle?'#7979ff':hover?.entityId===e.id&&hover.role===role?'#ff8000':'#657d96',fill:'none','stroke-width':1.5*scale},g);
 }if(d){svg('path',{d,stroke:color,fill:'none','stroke-width':(active?3:1.8)*scale,...(e.construction?{'stroke-dasharray':`${7*scale} ${4*scale}`}:{})},g);if(!draft)svg('path',{d,stroke:'transparent',fill:'none','stroke-width':14*scale,'pointer-events':'stroke','data-sketch-hit':e.id,'data-role':'entity'},g);}if((draft==='operation'||draft==='active-reference'||draft==='pending')&&e.type==='point'){const [cx,cy]=p(e.point);svg('circle',{cx,cy,r:3.5*scale,fill:color},g);}if(!draft)for(const role of refs(e)){if(role.startsWith('control')&&!selectionRefs().some(ref=>ref.entityId===e.id))continue;const a=p(e.type==='equation-curve'?pointAt([e],{entityId:e.id,role}):point(e,role)),isSelected=selectionRefs().some(ref=>ref.entityId===e.id&&ref.role===role)||activeConstraint?.refs.some(ref=>ref.entityId===e.id&&ref.role===role),isHover=targetHover?.entityId===e.id&&targetHover?.role===role||hoverConstraint?.refs.some(ref=>ref.entityId===e.id&&ref.role===role)||hover?.entityId===e.id&&hover?.role===role,pc=isSelected||active||featureSelected||affected.has(e.id)?'#7979ff':isHover||featureHovered?'#ff8000':(sketchEntityState(e.id)==='FullyDefined'?colors.FullyDefined:colors[diagnosis?.pointStates?.[e.id+':'+role]])??baseColor;if(e.type!=='point'&&!active&&!over&&!isSelected&&!isHover&&!selectionRefs().some(ref=>ref.entityId===e.id)&&hover?.entityId!==e.id)continue;svg(role==='midpoint'?'rect':'circle',{...(role==='midpoint'?{x:a[0]-3.5*scale,y:a[1]-3.5*scale,width:7*scale,height:7*scale}:{cx:a[0],cy:a[1],r:(isSelected?5:3.5)*scale}),fill:pc,stroke:pc,'stroke-width':scale,'data-sketch-point':e.id,'data-role':role},g);svg('circle',{cx:a[0],cy:a[1],r:8*scale,fill:'transparent','pointer-events':'all','data-sketch-hit':e.id,'data-role':role},g);}};
 for(const e of preview??items)drawOne(e);
 for(const ref of externalManagerHover){
  const entity=items.find(e=>e.id===ref.entityId);
  drawOne({...entity,referenceOnly:false,external:undefined},true);
 }
 for(const e of transform.preview())drawOne(e,'operation');
 for(const ref of transform.highlighted){
  const entity=items.find(e=>e.id===ref.entityId);
  if(!entity)continue;
  if(ref.role==='entity'){if(entity.referenceOnly)drawOne({...entity,referenceOnly:false,external:undefined},'active-reference');}
  else{const value=pointAt(items,ref);if(value)drawOne({type:'point',point:value},'active-reference');}
 }
 for(const ref of sourceRefs){
  const entity=items.find(e=>e.id===ref.entityId);
  if(!entity?.referenceOnly||!['silhouette','sketch'].includes(entity.external?.kind))continue;
  if(ref.role==='entity')drawOne({...entity,referenceOnly:false,external:undefined},'active-reference');
  else{const value=pointAt(items,ref);if(value)drawOne({type:'point',point:value},'active-reference');}
 }
 for(const geometry of converter.highlighted)drawOne(geometry,'active-reference');
 if(upstreamHover){
  drawOne(upstreamHover,true);
  const marker=upstreamHover.type==='point'?upstreamHover.point:
   ['a','b','center'].includes(upstreamHoverRole)?upstreamHover[upstreamHoverRole]:null;
  if(marker){const [cx,cy]=p(marker);svg('circle',{cx,cy,r:4*scale,fill:'#ff8000'},root);}
 }
 if(marquee?.moved){
  const a=marquee.start,b=marquee.end,x=Math.min(a[0],b[0]),y=Math.min(a[1],b[1]);
  svg('rect',{x,y,width:Math.abs(a[0]-b[0]),height:Math.abs(a[1]-b[1]),fill:'#428bd333',stroke:'#4389c8','stroke-width':scale,'data-marquee':'true'},root);
 }
 if(anchor&&draftPoint){
 if(mode==='spline'){
  const points=[...placementPoints,draftPoint].filter((q,i,a)=>!i||Math.hypot(...q.map((n,k)=>n-a[i-1][k]))>1e-7);
  for(const span of interpolatedSplines(points,$('edit-sketch-construction').checked,previousSpline))drawOne(span,true);
 }else drawOne(candidate(anchor,draftPoint),true);const a=p(anchor);svg('circle',{cx:a[0],cy:a[1],r:3*scale,fill:'#ff8000','data-sketch-anchor':'true'});}if(cursorSnap){const q=p(cursorSnap.coordinate);svg('circle',{cx:q[0],cy:q[1],r:9*scale,fill:'none',stroke:'#009c62','stroke-width':2*scale,'data-sketch-snap':'true'});const text=svg('text',{x:q[0]+12*scale,y:q[1]-10*scale,fill:'#006b46','font-size':11*scale,'pointer-events':'none'});text.textContent=cursorSnap.label??(cursorSnap.ref.entityId==='origin:reference-frame'?'Coincident · Origin':'Coincident · '+refLabel(cursorSnap.ref));}for(const entity of optimisticEntities)drawOne(entity,'pending');if(optimisticAnchor&&optimisticCursor&&queuedTools.has(mode)&&queuedPlacements>0&&(!anchor||Math.hypot(...optimisticAnchor.map((n,i)=>n-anchor[i]))>1e-7)){const a=optimisticAnchor,b=optimisticCursor;drawOne(mode==='circle'?{type:'circle',center:a,radius:Math.hypot(...b.map((n,i)=>n-a[i]))}:mode==='point'?{type:'point',point:b}:{type:['rectangle','center-rectangle'].includes(mode)?'rectangle':'line',a:['center-rectangle','midpoint-line'].includes(mode)?a.map((n,i)=>2*n-b[i]):a,b},'pending');}dimensionUI.draw(root,frame);
}
function candidate(a,b){
 const common={type:mode,construction:$('edit-sketch-construction').checked};
 if(mode==='arc'){
  const arc=arcStart&&arcFromPoints(a,arcStart,b);
  if(!arc)return {...common,type:'line',a,b};
  if($('sketch-arc-major').checked)arc.clockwise=!arc.clockwise;
  return {...common,...arc};
 }
 if(mode==='polygon')return {...common,center:a,vertex:b,sides:polygonSides};
 if(multiClick[mode]){
  const points=[...placementPoints,b],start=points[0],end=points.at(-1);
  if(points.length<multiClick[mode])return {...common,type:'line',a:start,b:end};
  const [,middle,third]=points;
  return sketchPrimitive(common,mode,start,middle,third,end)??{...common,type:'line',a:start,b:end};
 }
 return sketchPrimitive(common,mode,a,b);}
function snapPosition(event,{exclude=null,offset=[0,0]}={}){const raw=coordinate(event).map((n,i)=>n+offset[i]);if(event.ctrlKey)return {coordinate:raw,ref:null};const frame=editorFrame(),box=canvas.getBoundingClientRect();if(!frame)return {coordinate:raw,ref:null};const candidates=[],excluded=drag?dragSnapExclusions(items,current.constraints,drag.ref,preview):new Set(),goal=project(world(raw),frame.matrix,frame.width,frame.height);for(const e of (drag?items:preview??items)){if(e.referenceOnly||e.external&&!e.converted||e.id===exclude)continue;for(const role of refs(e))if(e.type!=='equation-curve'&&(!role.startsWith('control')||selectionRefs().some(ref=>ref.entityId===e.id))&&!excluded.has(e.id+':'+role))candidates.push({coordinate:point(e,role),ref:{entityId:e.id,role}});}candidates.push({coordinate:[0,0],ref:{entityId:'origin:reference-frame',role:'point'}});for(const candidate of candidates){const q=project(world(candidate.coordinate),frame.matrix,frame.width,frame.height);candidate.distance=Math.hypot((goal[0]-q[0])*box.width/frame.width,(goal[1]-q[1])*box.height/frame.height);if(q[2]<0||q[2]>1)candidate.distance=Infinity;}candidates.sort((a,b)=>(a.ref.entityId==='origin:reference-frame'&&a.distance<=12?-1:b.ref.entityId==='origin:reference-frame'&&b.distance<=12?1:a.distance-b.distance));if(candidates[0]?.distance<=12)return candidates[0];if(anchor&&mode==='line'&&!exclude){const dx=raw[0]-anchor[0],dy=raw[1]-anchor[1],length=Math.hypot(dx,dy);if(length>1e-8){if(Math.abs(dy)/length<Math.sin(Math.PI/36))return {coordinate:[raw[0],anchor[1]],ref:null,alignment:'horizontal'};if(Math.abs(dx)/length<Math.sin(Math.PI/36))return {coordinate:[anchor[0],raw[1]],ref:null,alignment:'vertical'};}}return {coordinate:raw,ref:null};}
let placeTask=Promise.resolve();
 async function place(event){
 if(mode==='split'||mode==='trim'){
  const picked=localHits(event).find(hit=>hit.ref.role==='entity'),entity=items.find(e=>e.id===picked?.ref.entityId);
  if(!entity||!['line','arc'].includes(entity.type))throw Error('Click the line or arc to '+mode+'.');
  const fraction=nearestParameter(entity,coordinate(event));
  if(!(fraction>0&&fraction<1))throw Error('Choose a point inside the curve.');
  await mutate('sketch.'+mode,{sketchId:current.sketchId,entityId:entity.id,newEntityId:'primitive-'+crypto.randomUUID(),fraction});return;
 }
 const owner=current,tool=mode,first=anchor,local=snapPosition(event);let snapped=local;
 if(!event.ctrlKey&&(!local.ref||local.ref.entityId!=='origin:reference-frame'&&originAt(event)))snapped=await externalPlacement(event,local,true);
 if(event.placementEpoch!==undefined&&event.placementEpoch!==placementEpoch)return;if(!current||current!==owner||mode!==tool||anchor!==first||busy)return;
 const q=snapped.coordinate;cursorSnap=snapped.ref?snapped:null;
 if(mode==='spline'){
  const last=placementPoints.at(-1);
  if(last&&Math.hypot(...q.map((n,i)=>n-last[i]))<1e-7)throw Error('Choose a distinct spline point.');
  placementPoints.push(q);anchor=placementPoints[0];draftPoint=q;base??=current.editContext;
  if(placementPoints.length<2||!previousSpline&&placementPoints.length===2&&!event.shiftKey){draw();return;}
  const previous=previousSpline,entities=interpolatedSplines(placementPoints,$('edit-sketch-construction').checked,previous)
   .map(entity=>({...entity,id:'primitive-'+crypto.randomUUID()}));
  const ctx=base;placementPoints=[];previousSpline=null;
  await mutate('sketch.spline.chain',{sketchId:current.sketchId,entities,...(previous?{previousId:previous.id}:{})},ctx);
  choose({kind:'component',entityId:entities.at(-1).id,role:'entity'});
  if(event.shiftKey){previousSpline=items.find(e=>e.id===entities.at(-1).id);placementPoints=[previousSpline.b];anchor=draftPoint=previousSpline.b;base=current.editContext;draw();}
  return;
 }
 if(multiClick[mode]){
  if(placementPoints.length<multiClick[mode]-1){
   placementPoints.push(q);anchor=placementPoints[0];draftPoint=q;base??=current.editContext;
   draw();status(instructions[mode]+' '+placementPoints.length+' of '+multiClick[mode]+' points placed.');return;
  }
  const entity=candidate(anchor,q);
  if(entity.type==='line')throw Error('Choose three noncollinear points.');
  entity.id='primitive-'+crypto.randomUUID();const ctx=base??current.editContext;
  placementPoints=[];anchor=base=draftPoint=null;
  await mutate('sketch.entity.add',{sketchId:current.sketchId,entity,unit:'mm'},ctx);return;
 }

 if(mode==='arc'&&anchor&&!arcStart){
  if(Math.hypot(q[0]-anchor[0],q[1]-anchor[1])<=.01)throw Error('Choose a point away from the center.');
  arcStart=q;arcStartSnap=snapped.ref;draftPoint=q;draw();status('Choose the arc end.');return;
 }
 if(mode==='arc'&&arcStart){
  const entity=candidate(anchor,q);
  if(entity.type!=='arc')throw Error('Choose a distinct end angle.');
  const ctx=base??current.editContext;entity.id='primitive-'+crypto.randomUUID();
  const snaps=[['center',anchorSnap],['a',arcStartSnap],['b',snapped.ref]].filter(([,to])=>to).map(([fromRole,to])=>({fromRole,to}));
  anchor=base=arcStart=arcStartSnap=anchorSnap=draftPoint=null;
  await mutate('sketch.entity.add',{sketchId:current.sketchId,entity,unit:'mm',...(snaps.length?{snaps}:{})},ctx);
  choose({kind:'component',entityId:entity.id,role:'entity'});return;
 }
 if(mode==='polygon'&&anchor){
  const {center,vertex,sides,construction}=candidate(anchor,q),id='primitive-'+crypto.randomUUID(),ctx=base??current.editContext;
  anchor=base=anchorSnap=draftPoint=null;
  await mutate('sketch.polygon',{sketchId:current.sketchId,id,center,vertex,sides,construction},ctx);
  choose({kind:'component',entityId:id,role:'entity'});return;
 }
if(!anchor&&mode!=='point'){anchor=q;anchorSnap=snapped.ref;draftPoint=q;base=current.editContext;draw();status('Choose the second point. Ctrl temporarily disables Snap; Escape cancels.');return;}const entity={id:'primitive-'+crypto.randomUUID(),...candidate(anchor,q)},ctx=base??current.editContext,snaps=[];if(mode==='point'&&snapped.ref)snaps.push({fromRole:'point',to:snapped.ref});if(!['point','center-rectangle'].includes(mode)&&anchorSnap)snaps.push({fromRole:mode==='circle'?'center':mode==='midpoint-line'?'midpoint':'a',to:anchorSnap});if(mode!=='point'&&snapped.ref)snaps.push({fromRole:mode==='circle'?'circumference':'b',to:snapped.ref});anchor=hover=base=null;draftPoint=anchorSnap=cursorSnap=null;await mutate('sketch.entity.add',{sketchId:current.sketchId,entity,unit:'mm',...(snaps.length?{snaps}:{}),...(snapped.alignment?{alignment:snapped.alignment}:{})},ctx);choose({kind:'component',entityId:entity.id,role:entity.type==='point'?'point':'entity'});if(mode==='line'&&event.shiftKey){anchor=[...entity.b];anchorSnap={entityId:entity.id,role:'b'};draftPoint=[...anchor];base=current.editContext;status('Chain: choose the next endpoint. Hold Shift to continue; Escape cancels the next segment.');draw();}}
function pointerPosition(event){const box=canvas.getBoundingClientRect();const frame=editorFrame();return [(event.clientX-box.left)*(frame?.width??box.width)/box.width,(event.clientY-box.top)*(frame?.height??box.height)/box.height];}
function originAt(event){if(paperSession){const [x,y]=pointerPosition(event),frame=editorFrame();if(!frame)return null;const [a,b]=project([0,0,0],frame.matrix,frame.width,frame.height);return Math.hypot(x-a,y-b)<=12;}return r.candidates(...pointerPosition(event),{specialOnly:true}).find(c=>c.role==='origin');}
function localHits(event){return sketchHits({items,frame:editorFrame(),support:current.frame,canvas,handles:new Set(selectionRefs().map(ref=>ref.entityId))},event);}
function hit(event){return originAt(event)?null:localHits(event)[0]?.ref??null;}
async function sourceAt(event,candidate){
 if(paperSession||!current||busy||event.altKey||$('proof-mode').value!=='Select')return null;
 const id=current.sketchId,revision=current.documentRevision,box=canvas.getBoundingClientRect();
 if(event.clientX<box.left||event.clientX>box.right||event.clientY<box.top||event.clientY>box.bottom)return null;
 if(!candidate&&r.info.state!=='ready'&&!originAt(event)&&!r.referencePick?.(...pointerPosition(event)))return null;
 const picked=candidate??await r.pick(...pointerPosition(event));
 if(!picked.selectionId||current?.sketchId!==id||current.documentRevision!==revision)return null;
 const kind=picked.kind??r.kind(picked.selectionId);if(!['vertex','edge','face','datum'].includes(kind))return null;
 const proof=v.proof;if(!proof)return null;
 const target=proof.revision===current.documentRevision?await api('proof/pick',{operationId:crypto.randomUUID(),manifestId:proof.manifestId,expectedRevision:proof.revision,selectionId:picked.selectionId,kind}):v.entities().find(item=>item.id===picked.selectionId&&item.kind===kind);
 if(!target||current?.sketchId!==id||current.documentRevision!==revision)return null;
 return {target,picked};
}
let sourceCache=null;
 async function externalPlacement(event,local,commit=false,epoch){
  if(!current||busy)return local;
  const sequence=epoch??++hoverSequence,owner=current,tool=mode,start=anchor;
  const eligible=()=>current===owner&&mode===tool&&anchor===start&&(commit||sequence===hoverSequence);
  try{
   const picked=paperSession?null:r.info.state==='ready'?await r.pick(...pointerPosition(event)):r.referencePick?.(...pointerPosition(event));
   if(!eligible())return local;
   const origin=originAt(event),overLocal=!origin&&localHits(event).length>0;
   const kind=picked?.kind??r.kind(picked?.selectionId);
   const projected=!overLocal&&!origin?projectedReferenceAt(event):null;
   if(projectedEndpoint(projected,kind)||projected&&!['vertex','edge','datum'].includes(kind)){
    upstreamHover=projected?.geometry??null;upstreamHoverRole=projected?.role??null;
    if(projected&&!local.ref&&!event.ctrlKey){
     const {geometry,role,target}=projected,q=coordinate(event),radial=mode==='circle'&&anchor&&role==='entity';
     const parameter=geometry.type!=='point'?nearestParameter(geometry,radial?anchor:q):null;
     const xy=pointAt([geometry],{entityId:geometry.id,role})??(parameter===null?null:pointOn(geometry,parameter));
     if(xy&&(!radial||Math.hypot(...xy.map((n,i)=>n-anchor[i]))>1e-7)){
      upstreamHover=geometry;
      const ref=commit?externalRefs.resolve(target,role):{entityId:'external-hover',role};
      if(ref)return {coordinate:xy,ref:{entityId:ref.entityId,role},label:'Snap · '+geometry.name};
     }
    }
   }else upstreamHover=null;
   window.engineerHoverReference?.(overLocal?0:picked?.selectionId??0);
   if(overLocal||event.ctrlKey||local.ref&&(local.ref.entityId==='origin:reference-frame'||!origin)||!picked?.selectionId||!['vertex','edge','datum'].includes(picked.kind??r.kind(picked.selectionId)))return local;
   const key=v.proof?.manifestId+':'+picked.selectionId+':'+(picked.componentRole??'');
   if(sourceCache?.key!==key){const promise=sourceAt(event,picked);sourceCache={key,promise};promise.catch(()=>{if(sourceCache?.promise===promise)sourceCache=null;});}
   const source=await sourceCache.promise;if(!source||!eligible())return local;
   const target=source.target,geometry=externalGeometry(r.scene,target,owner.frame),q=coordinate(event);let role=picked.componentRole??(geometry.type==='point'?'point':'entity'),xy;
   if(geometry.type==='point'){if(target.kind==='datum'&&['xy','xz','yz'].includes(target.role))return local;role='point';xy=geometry.point;}
   else if(role==='center')xy=geometry.center;
   else if(geometry.type==='line'){
    const radial=tool==='circle'&&start,from=radial?start:q,u=geometry.b.map((n,i)=>n-geometry.a[i]),t=u.reduce((s,n,i)=>s+n*(from[i]-geometry.a[i]),0)/u.reduce((s,n)=>s+n*n,0);
    if(!Number.isFinite(t))return local;
    if(!radial&&(t<=0||t>=1)){role=t<=0?'a':'b';xy=geometry[role];}else xy=geometry.a.map((n,i)=>n+u[i]*t);
   }else if(geometry.type==='circle'){
    const radial=tool==='circle'&&start,from=radial?start:q,d=from.map((n,i)=>n-geometry.center[i]),length=Math.hypot(...d);if(length<1e-9||radial&&length<=geometry.radius)return local;
    xy=geometry.center.map((n,i)=>n+d[i]*geometry.radius/length);
   }
   if(!xy||tool==='circle'&&start&&Math.hypot(...xy.map((n,i)=>n-start[i]))<1e-7)return local;
   const frame=editorFrame(),box=canvas.getBoundingClientRect();if(frame){const projected=project(world(xy),frame.matrix,frame.width,frame.height);if(Math.hypot(box.left+projected[0]*box.width/frame.width-event.clientX,box.top+projected[1]*box.height/frame.height-event.clientY)>12)return local;}
   if(!commit)return {coordinate:xy,ref:{entityId:'external-hover',role},label:'Snap · '+geometry.name.replace(/^External /,'')};
   const ref=externalRefs.resolve(target,role);return ref?{coordinate:xy,ref:{entityId:ref.entityId,role:ref.role}}:local;
  }catch{return local;}
 }
 let queuedPlacementHover=null,placementHoverBusy=false;
 function queuePlacementHover(event,local){
  queuedPlacementHover={event,local,epoch:++hoverSequence,owner:current,tool:mode,start:anchor};drainPlacementHover();
 }
 async function drainPlacementHover(){
  if(placementHoverBusy||!queuedPlacementHover)return;placementHoverBusy=true;
  const task=queuedPlacementHover;queuedPlacementHover=null;
  try{const next=await externalPlacement(task.event,task.local,false,task.epoch);
   if(task.epoch!==hoverSequence||current!==task.owner||mode!==task.tool||anchor!==task.start)return;
   if(anchor)draftPoint=next.coordinate;cursorSnap=next.ref?next:null;draw();
  }finally{placementHoverBusy=false;if(queuedPlacementHover)drainPlacementHover();}
 }
 let projectionScene=null,projectionOwner=null,projectionCandidates=[];
 function projectedReferenceAt(event){
  const scene=referenceScene();if(!scene||originAt(event))return null;
  if(scene!==projectionScene||current.sketchId!==projectionOwner){
   projectionScene=scene;projectionOwner=current.sketchId;projectionCandidates=[];
   const add=target=>{try{
    const geometry=externalGeometry(scene,target,current.frame);
    projectionCandidates.push({target,geometry:{...geometry,id:'projection-'+projectionCandidates.length}});
   }catch{}};
   for(const sketch of scene.sketches??[])if(sketch.id!==current.sketchId)
    for(const entity of sketch.entities)if(['line','point','circle'].includes(entity.type))add({kind:'sketch',definitionId:sketch.definitionId,producerId:sketch.id,role:entity.id,occurrencePath:[sketch.definitionId]});
   for(const model of scene.models??[]){
    for(const outline of model.mesh.sketchOutlines??[])
     add({kind:'silhouette',definitionId:model.definitionId,producerId:model.featureId,role:outline.role,occurrencePath:[model.definitionId]});
    for(const cylinder of model.mesh.sketchOutlines?[]:model.mesh.cylinders??[])for(const side of [':a',':b'])
     add({kind:'silhouette',definitionId:model.definitionId,producerId:model.featureId,role:cylinder.role+side,occurrencePath:[model.definitionId]});
    for(const edge of model.mesh.edges??[]){
    const normal=edge.curve?.normal;
    if(edge.curve&&Math.abs(normal.reduce((sum,n,i)=>sum+n*current.frame.normal[i],0))<1e-7&&!edge.role.startsWith('transient-'))
     add({kind:'edge',definitionId:model.definitionId,producerId:model.featureId,role:edge.role,occurrencePath:[model.definitionId]});
    }
   }
  }
  const choices=projectionCandidates.filter(({target})=>target.kind!=='sketch'||!['hide','delete'].includes(window.engineerVisibility?.(target.producerId)));
  const hit=sketchHits({items:choices.map(item=>item.geometry),frame:editorFrame(),support:current.frame,canvas},event)[0];
  if(!hit)return null;
  return {...choices.find(item=>item.geometry.id===hit.ref.entityId),role:hit.ref.role};
 }
 const projectedEndpoint=(projected,kind)=>projected?.target.kind==='silhouette'&&['a','b'].includes(projected.role)&&!['vertex','datum'].includes(kind);
 async function pickExternal(event){
  if(paperSession&&originAt(event))return externalRefs.resolve(paperSession.origin,'point');
  const projected=projectedReferenceAt(event);
  let source;
  try{source=await sourceAt(event);}catch(error){if(!projected||!/LostReference|TransientDisplayOnly|UnsupportedCapability/i.test(error.message))throw error;}
  const kind=source?.target.kind;
  if(projectedEndpoint(projected,kind)||projected&&!['vertex','edge','datum'].includes(kind))return externalRefs.resolve(projected.target,projected.role);
  return source?externalRefs.resolve(source.target,source.picked.componentRole):null;
 }
let hoverSequence=0;
function probeExternal(event,local){
 const sequence=++hoverSequence;
 const show=(geometry,role=null)=>{if(upstreamHover!==geometry||upstreamHoverRole!==role){upstreamHover=geometry;upstreamHoverRole=role;draw();}};
 if(local){show(null);window.engineerHoverReference?.(0);return;}
 const position=pointerPosition(event);
 Promise.resolve(paperSession?null:r.info.state==='ready'?r.pick(...position):r.referencePick?.(...position)).then(pick=>{
  if(sequence!==hoverSequence||!current)return;
  const kind=pick?.kind??r.kind(pick?.selectionId);
  const candidate=projectedReferenceAt(event),projected=projectedEndpoint(candidate,kind)||!['vertex','edge','datum'].includes(kind)?candidate:null;
  show(projected?.geometry??null,projected?.role);
  window.engineerHoverReference?.(projected?0:pick?.selectionId??0);
 }).catch(()=>{});
}
// A Manager datum is a sketch reference while editing, without selecting a second feature.
document.addEventListener('click',event=>{
 if(!current||busy||mode!=='select'||!event.isTrusted)return;
 const id=event.target.closest?.('[data-source-id]')?.dataset.sourceId,item=window.engineerSourceItems?.().find(i=>i.id===id);
 if(item?.kind!=='datum')return;
 event.preventDefault();event.stopImmediatePropagation();
 try{if(converter.active){converter.pick(item,r.scene.datums.find(d=>d.id===item.id)?.selectionId);return;}const ref=externalRefs.resolve(item);if(ref)choose(ref,{add:event.shiftKey});else status('Choose a vertex, edge, Origin or a reference intersecting the sketch plane.');}catch(error){status(error.message);}
},true);
function enqueuePlacement(event){
 const owner=current.sketchId,tool=mode,epoch=placementEpoch,ticket=++placementTicket,coordinateAtClick=coordinate(event);
 const input={placementEpoch:epoch,ctrlKey:event.ctrlKey,shiftKey:event.shiftKey,altKey:event.altKey,metaKey:event.metaKey,button:0,target:canvas,sketchCoordinate:coordinateAtClick};
 const q=event.ctrlKey?coordinateAtClick:snapPosition(event).coordinate;
 const construction=$('edit-sketch-construction').checked;
 if(tool==='point')optimisticEntities.push({ticket,type:'point',point:q,construction});
 else if(!optimisticAnchor)optimisticAnchor=q;
 else{
  const a=optimisticAnchor;
  if(tool==='circle')optimisticEntities.push({ticket,type:'circle',center:a,radius:Math.hypot(...q.map((n,i)=>n-a[i])),construction});
  else optimisticEntities.push({ticket,type:['rectangle','center-rectangle'].includes(tool)?'rectangle':'line',a:['center-rectangle','midpoint-line'].includes(tool)?a.map((n,i)=>2*n-q[i]):a,b:q,construction});
  optimisticAnchor=tool==='line'&&event.shiftKey?q:null;
 }
 optimisticCursor=q;queuedPlacements++;draw();
 placeTask=placeTask.then(async()=>{
  if(epoch!==placementEpoch||current?.sketchId!==owner||mode!==tool)return;
  const frame=editorFrame(),box=canvas.getBoundingClientRect(),position=project(world(coordinateAtClick),frame.matrix,frame.width,frame.height);
  await place({...input,clientX:box.left+position[0]*box.width/frame.width,clientY:box.top+position[1]*box.height/frame.height});
 }).catch(error=>{placementEpoch++;optimisticEntities.length=0;optimisticAnchor=optimisticCursor=null;status(error.message);}).finally(async()=>{
  queuedPlacements--;const index=optimisticEntities.findIndex(entity=>entity.ticket===ticket);if(index>=0)optimisticEntities.splice(index,1);draw();if(!queuedPlacements&&current?.sketchId===owner&&v.proof?.revision!==current.documentRevision)await rebuild();
 });
}
let equationClick=null;
function editEquationOnDoubleClick(event,target){
 const previous=equationClick;equationClick=null;
 if(event.pointerType!=='mouse'||event.shiftKey||event.ctrlKey||event.metaKey||transform.active||dimensionUI.active)return false;
 const ref=localHits(event).find(({ref})=>ref.role==='entity'&&items.some(e=>e.id===ref.entityId&&e.type==='equation-curve'))?.ref;
 const operation=current.operations.find(item=>item.id===ref?.entityId);
 if(!operation||target?.entityId==='origin:reference-frame')return false;
 const click={id:operation.id,sketchId:current.sketchId,revision:current.documentRevision,x:event.clientX,y:event.clientY,time:event.timeStamp};
 // The sketch SVG is redrawn during selection, so the browser cannot reliably double-click the same hit path.
 if(previous?.sketchId!==click.sketchId||previous.revision!==click.revision||previous.id!==click.id||click.time-previous.time>450||Math.hypot(click.x-previous.x,click.y-previous.y)>5){equationClick=click;return false;}
 ribbon.querySelector('[data-sketch-tool=equation-curve]').click();
 equationTool.open(operation).catch(e=>status(e.message));return true;
}
function onDown(event){if(!current||busy&&(paperSession||!queuedTools.has(mode))||event.button!==0||event.target.closest?.('.sketch-heading'))return;if(event.target!==canvas&&!panel.contains(event.target)&&!(paperSession&&canvas.contains(event.target)))return;if(event.altKey||!paperSession&&$('proof-mode').value!=='Select')return;event.preventDefault();event.stopImmediatePropagation();canvas.focus({preventScroll:true});if(paperSession){if(paperAnnotationHost&&!event.target.closest('[data-drawing-feature]')){paperSession.clearAnnotation?.();window.engineerSketch.refreshInspector();}if(paperAnnotation){const action=paperAnnotation;paperAnnotation=null;paperSession.previewAnnotation?.(null);action.place(coordinate(event));return;}if(mode==='select'&&paperSession.pickField?.(event.target,event))return;}if(converter.active){if(paperSession&&originAt(event)){converter.pick(paperSession.origin);return;}sourceAt(event).then(source=>{
 if(source&&source.target.kind!=='face')converter.pick(source.target,source.picked.selectionId);
 else{
  const projected=projectedReferenceAt(event);
  if(projected)converter.pick(projected.target);
  else if(source)converter.pick(source.target,source.picked.selectionId);
  else if(r.info.state!=='ready')status('Renderer unavailable; choose a datum or a verified projection.');
 }
 }).catch(e=>status(e.message));return;}if(mode==='equation-curve')return;if(mode==='trim'&&!localHits(event).some(hit=>hit.ref.role==='entity')){
  const start=coordinate(event);trimStroke={id:event.pointerId,points:[start]};draw();
  canvas.setPointerCapture?.(event.pointerId);return;
 }if(mode!=='select'){if(queuedTools.has(mode)){enqueuePlacement(event);return;}const owner=current,tool=mode;placeTask=placeTask.then(()=>{if(current===owner&&mode===tool&&!busy)return place(event);}).catch(e=>status(e.message));return;}const target=hit(event);if(editEquationOnDoubleClick(event,target))return;if(!target){
  if(originAt(event)){pickExternal(event).then(ref=>choose(ref,{add:event.shiftKey})).catch(e=>status(e.message));return;}
  const start=pointerPosition(event);marquee={start,end:start,id:event.pointerId,moved:false,add:event.shiftKey};
  canvas.setPointerCapture?.(event.pointerId);return;
 }choose(target,{add:event.shiftKey});if(!transform.active&&target&&!linkedOperation(target.entityId)&&!splineHandleRoles(target.role)&&items.find(e=>e.id===target.entityId)?.type!=='equation-curve'&&!(items.find(e=>e.id===target.entityId)?.external&&!items.find(e=>e.id===target.entityId)?.converted)&&!event.shiftKey&&selectionRefs().length===1){const entity=items.find(e=>e.id===target.entityId),role=target.role==='entity'?(entity.type==='line'?'midpoint':circular(entity)?'center':entity.type==='spline'?'a':'point'):target.role,cursor=coordinate(event),radial=target.role==='entity'&&entity.type==='circle'&&[0,1].every(i=>diagnosis?.evidence?.coordinateStates?.[entity.id+':center:'+i]==='FullyDefined'),delta=radial?cursor.map((n,i)=>n-entity.center[i]):null,initial=radial?entity.center.map((n,i)=>n+delta[i]*entity.radius/(Math.hypot(...delta)||1)):point(entity,role);drag={ref:{entityId:target.entityId,role:radial?'circumference':target.role},offset:initial.map((n,i)=>n-cursor[i]),start:[event.clientX,event.clientY],context:current.editContext,moved:false,id:event.pointerId};canvas.setPointerCapture?.(event.pointerId);}}
async function constrainedPreview(data,drag,ctx){if(!diagnosis?.previewFallback){try{return await solvePreview(data,drag);}catch(error){if(!/unsafe-eval|Content Security Policy|Evaluating a string|worker failed|deadline/i.test(error.message))throw error;if(diagnosis){diagnosis.previewFallback=true;diagnosis.previewFallbackReason=error.message;}}}if(paperSession)return paperSession.solve(drag);const started=performance.now(),result=await invoke('sketch.preview',{sketchId:current.sketchId,...drag},'ReadOnly',ctx??current.editContext);fallbackPreviewTimings.push(performance.now()-started);if(fallbackPreviewTimings.length>128)fallbackPreviewTimings.shift();if(result.previewUnavailable)throw Error('This sketch exceeds the interactive preview budget. The source is unchanged.');return result;}
async function previewDrag(){if(previewTask||!previewTarget||!drag)return;const target=previewTarget;previewTarget=null;const seq=previewSequence,active=drag;previewTask=(async()=>{try{const result=await constrainedPreview(solverData(),{ref:active.ref,target},active.context);if(drag===active&&seq===previewSequence&&result.valid){preview=result.entities;draw();}}catch(e){if(drag===active)status(e.message);}finally{previewTask=null;if(previewTarget&&drag)previewDrag();}})();}
function onMove(event){if(paperSession&&paperAnnotation&&canvas.contains(event.target))paperSession.previewAnnotation?.(paperAnnotation.kind,coordinate(event));if(current&&optimisticAnchor&&queuedTools.has(mode)){try{optimisticCursor=coordinate(event);draw();}catch{}}if(!current||busy||event.target&&event.target.ownerDocument!==canvas.ownerDocument||event.target.closest?.('.cad-selection-choices,.cad-feature-menu'))return;if(event.target.closest?.('[data-source-id]')){if(upstreamHover){upstreamHover=null;draw();}return;}lastSketchPointer={clientX:event.clientX,clientY:event.clientY,ctrlKey:event.ctrlKey,target:event.target};
 if(trimStroke&&trimStroke.id===event.pointerId){for(const sample of event.getCoalescedEvents?.().length?event.getCoalescedEvents():[event]){
    const point=coordinate(sample),last=trimStroke.points.at(-1);
    if(Math.hypot(...point.map((n,i)=>n-last[i]))>1e-5){
     if(trimStroke.points.length===256)trimStroke.points=trimStroke.points.filter((_,i)=>i%2===0);
     trimStroke.points.push(point);
    }
   }
   draw();return;}
 if(marquee&&marquee.id===event.pointerId){
  marquee.end=pointerPosition(event);
  marquee.moved||=Math.hypot(...marquee.end.map((n,i)=>n-marquee.start[i]))>4;
  if(marquee.moved)draw();return;
 }
 if(dimensionUI.active){const next=hit(event);probeExternal(event,next);if(JSON.stringify(next)!==JSON.stringify(hover)){hover=next;draw();}return;}if(drag){if(Math.hypot(event.clientX-drag.start[0],event.clientY-drag.start[1])<3&&!drag.moved)return;drag.moved=true;try{const snapped=snapPosition(event,{exclude:drag.ref.entityId,offset:drag.offset});drag.target=snapped.coordinate;drag.snapTarget=snapped.ref;cursorSnap=snapped.ref?snapped:null;previewTarget=drag.target;previewDrag();}catch(e){status(e.message);}return;}if(mode==='split'||mode==='trim'){
  const next=localHits(event).find(hit=>hit.ref.role==='entity')?.ref??null;
  if(JSON.stringify(next)!==JSON.stringify(hover)){hover=next;draw();}return;
 }if(mode!=='select'){
  const box=canvas.getBoundingClientRect();if(event.clientX<box.left||event.clientX>box.right||event.clientY<box.top||event.clientY>box.bottom){hoverSequence++;window.engineerHoverReference?.(0);return;}
  try{const snapped=snapPosition(event);if(anchor)draftPoint=snapped.coordinate;cursorSnap=snapped.ref?snapped:null;hover=snapped.ref??hit(event);draw();
   queuePlacementHover(event,snapped);
  }catch(error){status(error.message);}return;
 }const box=canvas.getBoundingClientRect();if(event.clientX<box.left||event.clientX>box.right||event.clientY<box.top||event.clientY>box.bottom){window.engineerHoverReference?.(0);if(hover){hover=null;draw();}return;}const next=converter.active?null:hit(event);probeExternal(event,next);if(JSON.stringify(next)!==JSON.stringify(hover)){hover=next;draw();}}
async function onUp(event){
 if(trimStroke&&trimStroke.id===event.pointerId&&event.button===0){
  const {points}=trimStroke,end=coordinate(event);trimStroke=null;draw();
  if(Math.hypot(...end.map((n,i)=>n-points.at(-1)[i]))>1e-5)points.push(end);
  if(points.length>1)
   await mutate('sketch.trim',{sketchId:current.sketchId,newEntityId:'trim-'+crypto.randomUUID(),stroke:points});
  return;
 }
 if(marquee&&marquee.id===event.pointerId&&event.button===0){
  const box=marquee;marquee=null;event.preventDefault();event.stopImmediatePropagation();
  if(!box.moved){choose(await pickExternal(event),{add:box.add});return;}
  const frame=editorFrame(),min=box.start.map((n,i)=>Math.min(n,box.end[i])),max=box.start.map((n,i)=>Math.max(n,box.end[i]));
  const inside=q=>{const p=project(world(q),frame.matrix,frame.width,frame.height);return p[2]>=0&&p[2]<=1&&p.slice(0,2).every((n,i)=>n>=min[i]&&n<=max[i]);};
  const found=items.filter(e=>!isImplicitReference(e)).filter(e=>{
   const path=circular(e)?circularSegments(e):e.type==='spline'?splineSegments(e):e.type==='equation-curve'?equationSegments(e):[];
   const points=path.length?path.flat():refs(e).map(role=>point(e,role));
   return points.length&&points.every(inside);
  }).map(e=>({entityId:e.id,role:e.type==='point'?'point':'entity'}));
  const refsToSelect=[...new Map([...(box.add?selectionRefs():[]),...found].map(ref=>[ref.entityId+':'+ref.role,ref])).values()].slice(0,16);
  choose(refsToSelect.length===1?{kind:'component',...refsToSelect[0]}:refsToSelect.length?{kind:'components',refs:refsToSelect}:null);return;
 }
 if(!drag||event.button!==0)return;event.preventDefault();event.stopImmediatePropagation();const active=drag;previewTarget=null;if(previewTask)await previewTask;if(active.moved){const last=snapPosition(event,{exclude:active.ref.entityId,offset:active.offset});active.target=last.coordinate;active.snapTarget=last.ref;}drag=null;previewSequence++;committingDrag=true;try{if(active.moved){const final=await constrainedPreview(solverData(),{ref:active.ref,target:active.target},active.context);if(!final.valid)throw Error('Drag cannot change geometry: '+final.status+'. Inspect its relations or diagnostics.');preview=final.entities;draw();const changed=preview.some((entity,index)=>['point','a','b','center','control1','control2','radius'].some(key=>Array.isArray(entity[key])?entity[key].some((n,i)=>Math.abs(n-items[index][key][i])>1e-7):typeof entity[key]==='number'&&Math.abs(entity[key]-items[index][key])>1e-7));if(changed||active.snapTarget)await mutate('sketch.drag',{sketchId:current.sketchId,ref:active.ref,target:active.target,...(active.snapTarget?{snapTarget:active.snapTarget}:{})},active.context);else status('No free movement in this direction. Source unchanged.');}}finally{committingDrag=false;preview=null;cursorSnap=null;draw();}}
document.addEventListener('keydown',event=>{if(event.key==='Control'&&lastSketchPointer&&(mode!=='select'||drag))onMove({...lastSketchPointer,ctrlKey:true});});document.addEventListener('keyup',event=>{if(event.key==='Control'&&lastSketchPointer&&(mode!=='select'||drag))onMove({...lastSketchPointer,ctrlKey:false});});
canvas.parentElement.addEventListener('pointerdown',onDown,true);document.addEventListener('pointermove',onMove);document.addEventListener('pointerup',error(onUp),true);document.addEventListener('pointercancel',draftCancel);
// Hit paths remain navigable with the same Model handlers; the editing overlay never owns camera state.
for(const type of ['pointerdown','pointermove','pointerup','wheel'])panel.addEventListener(type,event=>{if(event.target.closest?.('.sketch-heading'))return;if(!paperSession&&(type==='wheel'||event.button===1||event.buttons===4)){event.preventDefault();const C=type==='wheel'?WheelEvent:PointerEvent;canvas.dispatchEvent(new C(type,{bubbles:true,cancelable:true,clientX:event.clientX,clientY:event.clientY,button:event.button,buttons:event.buttons,pointerId:event.pointerId,shiftKey:event.shiftKey,ctrlKey:event.ctrlKey,altKey:event.altKey,deltaY:event.deltaY}));}},{passive:false});
window.addEventListener('engineer-source-hover',draw);window.addEventListener('engineer-camera-presented',draw);window.addEventListener('engineer-proof-built',draw);
$('edit-sketch-edit').addEventListener('input',()=>{editDraft=true;});$('edit-sketch-edit').addEventListener('submit',error(async event=>{event.preventDefault();const active=inspectionRefs.length===1?{kind:'component',...inspectionRefs[0]}:null,entity=structuredClone(items.find(e=>e.id===active?.entityId));if(!active||!entity)return;const before=structuredClone(entity);if(active.role==='midpoint'){const target=[...$('edit-sketch-fields').querySelectorAll('input')].map(input=>input.valueAsNumber);await mutate('sketch.drag',{sketchId:current.sketchId,ref:{entityId:entity.id,role:'midpoint'},target});}else {for(const input of $('edit-sketch-fields').querySelectorAll('input')){const k=input.dataset.field,n=input.valueAsNumber/Number(input.dataset.factor??1);if(Array.isArray(entity[k]))entity[k][Number(input.dataset.coordinate)]=n;else entity[k]=n;}entity.construction=$('edit-sketch-entity-construction').checked;
 if(entity.type==='arc'){
  const endpoint=['a','b'].find(role=>entity[role].some((n,i)=>n!==before[role][i]));
  if(endpoint){
   await mutate('sketch.drag',{sketchId:current.sketchId,ref:{entityId:entity.id,role:endpoint},target:entity[endpoint]});
   choose(active);return;
  }
  for(const role of ['a','b'])entity[role]=before[role].map((n,i)=>entity.center[i]+(n-before.center[i])*entity.radius/before.radius);
 }
 await mutate('sketch.entity.update',{sketchId:current.sketchId,entity,unit:'mm'});}choose(active);}));
$('edit-sketch-dimension-edit').addEventListener('input',()=>editDraft=true);$('edit-sketch-dimension-edit').addEventListener('submit',error(async event=>{event.preventDefault();const c=current?.constraints.find(c=>c.id===selected?.constraintId),input=$('edit-sketch-dimension-value');if(!c||!input)throw Error('Choose a dimension first.');const parameterId=$('edit-sketch-dimension-edit').querySelector('select[data-field=dimension-driver]')?.value;if(parameterId){await setDimensionParameter(c,parameterId);return;}if(input.value.trim()===''||!Number.isFinite(Number(input.value)))throw Error('Choose a parameter or enter a finite numeric value.');await setDimensionLiteral(c,Number(input.value));}));
action('edit-sketch-constraints-clear',()=>mutate('sketch.constraints.delete',{sketchId:current.sketchId,constraintIds:relatedConstraints().map(c=>c.id)}));
action('edit-sketch-constraint-delete',async()=>{await mutate('sketch.constraint.delete',{sketchId:current.sketchId,constraintId:selected.constraintId});});
action('edit-sketch-delete',async()=>{const id=selected?.entityId;if(!id)throw Error('Choose a primitive.');await mutate('sketch.entity.delete',{sketchId:current.sketchId,entityId:id});});action('edit-sketch-delete-sketch',()=>mutate('sketch.delete',{sketchId:current.sketchId}));action('edit-sketch-exit',exit);action('edit-sketch-fit',fit);action('edit-sketch-align',align);action('edit-sketch-cancel',()=>{if(mode==='equation-curve')ribbon.querySelector('[data-sketch-tool=select]').click();else draftCancel();});
action('edit-sketch-open',()=>current?exit():open(featureTarget));action('edit-sketch-convert',async()=>{const s=await api('document');await api('native/convert',{operationId:crypto.randomUUID(),expectedRevision:s.status.revision});window.dispatchEvent(new CustomEvent('engineer-document-changed',{detail:await api('document')}));await refresh();});
const newSketch=document.createElement('section');newSketch.id='new-sketch-editor';newSketch.hidden=true;
newSketch.innerHTML='<h3>New Sketch</h3><label>Support</label><div class="new-sketch-support-field"><button id="new-sketch-pick" type="button" aria-pressed="true">Select a plane or planar face</button><button id="new-sketch-clear" type="button" title="Clear support" aria-label="Clear support">'+icon('clear')+'</button></div><p id="new-sketch-support">Pick a reference plane or planar face in Model or Manager.</p><button id="new-sketch-normal" aria-pressed="false" type="button">'+icon('rotate')+' Reverse normal</button><fieldset class="new-sketch-directions"><legend>Right direction</legend><div id="new-sketch-right-buttons"></div></fieldset><input id="new-sketch-right" type="hidden" value="0"><div class="new-sketch-actions"><button id="new-sketch-create" type="button">Create sketch</button><button id="new-sketch-cancel" type="button">Cancel</button></div>';
$('inspector-content').append(newSketch);
let sourceSupportSelection=null;
let pendingSupport=null,pendingSupportFrame=null,pendingSupportCenter=null,supportSelecting=true;
const supportPreview=document.createElementNS(ns,'svg');supportPreview.id='new-sketch-orientation';supportPreview.setAttribute('aria-hidden','true');supportPreview.setAttribute('hidden','');canvas.parentElement.append(supportPreview);
function updateSketchActions(){for(const b of ribbon.querySelectorAll('button,input'))if(!['edit-sketch-new','edit-sketch-open','edit-sketch-convert'].includes(b.id))b.disabled=!current||openingSketch;const creating=!newSketch.hidden,editing=!!current||openingSketch,hasSketch=!!featureTarget;const edit=$('edit-sketch-open'),create=$('edit-sketch-new');edit.hidden=creating||!editing&&!hasSketch;create.hidden=editing||hasSketch&&!creating;edit.setAttribute('aria-pressed',String(editing));create.setAttribute('aria-pressed',String(creating));edit.title=editing?'Exit Sketch':'Edit Sketch';edit.setAttribute('aria-label',edit.title);edit.innerHTML=icon('sketch')+' '+edit.title;}
function supportOf(selection){
 if(selection?.source?.readOnly)throw Error('Choose a working reference, not a historical version.');
 if(selection?.kind==='datum'&&selection.datumType==='plane')return {kind:'datum',role:selection.role,...(selection.producerId!=='reference-frame'?{producerId:selection.producerId}:{})};
 if(selection?.kind==='face'&&['ResolvedStable','ResolvedReidentified'].includes(selection.resolution)&&selection.planeNormal&&selection.occurrencePath?.length===1){const plane={kind:'face',producerId:selection.producerId,role:selection.role};if(plane.role.startsWith('planar:')){if(!selection.planeFrame)throw Error('This planar face has no verified exact support frame. Rebuild the model.');plane.frame=structuredClone(selection.planeFrame);}return plane;}
 return null;
}
function supportBasis(plane,selection){
 if(plane.frame||selection?.planeFrame)return structuredClone(plane.frame??selection.planeFrame);
 if(plane.kind==='datum')return {origin:[0,0,0],u:plane.role==='yz'?[0,1,0]:[1,0,0],v:plane.role==='xy'?[0,1,0]:[0,0,1],normal:{xy:[0,0,1],xz:[0,-1,0],yz:[1,0,0]}[plane.role]};
 const normal=selection.planeNormal,u=['left','right'].includes(plane.role)?[0,plane.role==='right'?1:-1,0]:['front','back'].includes(plane.role)?[plane.role==='front'?1:-1,0,0]:[1,0,0],v=[normal[1]*u[2]-normal[2]*u[1],normal[2]*u[0]-normal[0]*u[2],normal[0]*u[1]-normal[1]*u[0]];return {origin:selection.centerOfAreaMm,u,v,normal};
}
function drawSupportPreview(){
 supportPreview.replaceChildren();const presented=r.presentedFrame,box=canvas.getBoundingClientRect(),parent=canvas.parentElement.getBoundingClientRect();const hidden=newSketch.hidden||!pendingSupportFrame||!presented||box.width<1||box.height<1;supportPreview.toggleAttribute('hidden',hidden);if(hidden)return;
 Object.assign(supportPreview.style,{left:box.left-parent.left+'px',top:box.top-parent.top+'px',width:box.width+'px',height:box.height+'px'});supportPreview.setAttribute('viewBox',`0 0 ${presented.width} ${presented.height}`);
 const frame=pendingSupportFrame,reverse=$('new-sketch-normal').getAttribute('aria-pressed')==='true',q=Number($('new-sketch-right').value),cos=[1,0,-1,0][q],sin=[0,1,0,-1][q],normal=frame.normal.map(n=>n*(reverse?-1:1)),v=frame.v.map(n=>n*(reverse?-1:1)),right=frame.u.map((n,i)=>n*cos+v[i]*sin),center=pendingSupportCenter??frame.origin,scale=presented.width/box.width,length=(presented.camera??r.camera).span*.13,p=world=>project(world,presented.matrix,presented.width,presented.height),start=p(center);
 for(const [kind,direction,color,label]of [['normal',normal,'#cf6c12','Normal'],['right',right,'#007dba','Right · '+q*90+'°']]){const end=p(center.map((n,i)=>n+direction[i]*length)),dx=end[0]-start[0],dy=end[1]-start[1],m=Math.hypot(dx,dy),group=svg('g',{'data-support-arrow':kind},supportPreview);if(m<6*scale){svg('circle',{cx:start[0],cy:start[1],r:7*scale,fill:'none',stroke:color,'stroke-width':2*scale},group);svg('circle',{cx:start[0],cy:start[1],r:2*scale,fill:color},group);}else{const ux=dx/m,uy=dy/m;svg('path',{d:`M${start[0]} ${start[1]}L${end[0]} ${end[1]}M${end[0]-ux*10*scale-uy*4*scale} ${end[1]-uy*10*scale+ux*4*scale}L${end[0]} ${end[1]}L${end[0]-ux*10*scale+uy*4*scale} ${end[1]-uy*10*scale-ux*4*scale}`,stroke:color,'stroke-width':2.4*scale,fill:'none'},group);}const text=svg('text',{x:end[0]+10*scale,y:end[1]-9*scale,fill:color,'font-size':12*scale,'font-weight':600},group);text.textContent=label;}
}
function setNewSupport(plane,selection=null){pendingSupport=plane;pendingSupportFrame=plane?supportBasis(plane,selection):null;pendingSupportCenter=selection?.centerOfAreaMm??selection?.originMm??pendingSupportFrame?.origin??null;supportSelecting=!plane;$('new-sketch-pick').textContent=plane?planeLabel(plane):'Select a plane or planar face';$('new-sketch-pick').setAttribute('aria-pressed',String(supportSelecting));$('new-sketch-support').textContent=plane?'Verified support. Choose the normal and right direction.':'Pick a reference plane or planar face in Model or Manager.';$('new-sketch-create').disabled=!plane;drawSupportPreview();}
let creatingSketch=false;
function cancelNewSketch(){if(creatingSketch)return;if(previousRibbonTab){[...document.querySelectorAll('.ribbon-tabs button')].find(b=>b.textContent.trim()===previousRibbonTab)?.click();previousRibbonTab=null;}newSketch.hidden=true;setNewSupport(null);document.querySelector('.proof-inspector').hidden=false;updateSketchActions();}
async function requestNewSketch(selection=v.selection??sourceSupportSelection){
 if(window.engineerFeatureConstruction?.()||window.engineerMateConstruction||window.engineerAssemblyConstruction)throw Error('Apply or cancel the current operation before creating a sketch.');
 if(v.proof?.versionId)throw Error('Choose Working model before creating a sketch.');if(current)await exit();if(previousRibbonTab===null)previousRibbonTab=document.querySelector('.ribbon-tabs [aria-selected=true]')?.textContent.trim()??null;dimensionUI.cancel();featureTarget=null;$('new-sketch-normal').setAttribute('aria-pressed','false');$('new-sketch-right').value='0';for(const b of $('new-sketch-right-buttons').children)b.setAttribute('aria-pressed',String(b.dataset.newSketchAngle==='0'));newSketch.hidden=false;setNewSupport(supportOf(selection),selection);window.engineerDock.openPanel('model');inspector.hidden=true;document.querySelector('.proof-inspector').hidden=true;window.engineerDock.openPanel('inspector');document.querySelector('.ribbon-tabs button:nth-child(3)').click();updateSketchActions();drawSupportPreview();
}
for(let q=0;q<4;q++){const button=document.createElement('button');button.type='button';button.dataset.newSketchAngle=String(q);button.setAttribute('aria-label','Right direction '+q*90+' degrees');button.setAttribute('aria-pressed',String(q===0));button.innerHTML=icon('angle-'+q*90)+'<span>'+q*90+'°</span>';button.onclick=()=>{$('new-sketch-right').value=String(q);for(const b of $('new-sketch-right-buttons').children)b.setAttribute('aria-pressed',String(b===button));drawSupportPreview();};$('new-sketch-right-buttons').append(button);}
$('new-sketch-pick').onclick=()=>{supportSelecting=true;$('new-sketch-pick').setAttribute('aria-pressed','true');$('new-sketch-support').textContent='Pick a reference plane or planar face in Model or Manager.';};
$('new-sketch-clear').onclick=()=>{setNewSupport(null);v.clear().catch(error=>status(error.message));};
$('new-sketch-normal').onclick=()=>{$('new-sketch-normal').setAttribute('aria-pressed',String($('new-sketch-normal').getAttribute('aria-pressed')!=='true'));drawSupportPreview();};
$('new-sketch-cancel').onclick=cancelNewSketch;
$('new-sketch-create').onclick=error(async()=>{if(creatingSketch)return;if(!pendingSupport)throw Error('Select a support first.');creatingSketch=true;newSketch.inert=true;try{const source=await api('document');if(source.document.formatVersion!==1)throw Error('Convert this legacy document first.');const plane=structuredClone(pendingSupport),orientation={reverseNormal:$('new-sketch-normal').getAttribute('aria-pressed')==='true',rightQuarterTurns:Number($('new-sketch-right').value)};if(orientation.reverseNormal||orientation.rightQuarterTurns)plane.orientation=orientation;const id='sketch-'+crypto.randomUUID();await commandMutation('sketch.create',{sketchId:id,definitionId:window.engineerComponentContext?.definitionId??source.document.native.graph.primaryDefinitionId,name:'Sketch '+(source.document.native.graph.features.filter(f=>f.type==='sketch-primitives').length+1),plane,profile:M5_PROFILE},await context());newSketch.hidden=true;supportPreview.setAttribute('hidden','');await open(id);updateSketchActions();}finally{creatingSketch=false;newSketch.inert=false;}});
action('edit-sketch-new',()=>newSketch.hidden?requestNewSketch():cancelNewSketch());
window.addEventListener('engineer-selection-changed',event=>{if(!newSketch.hidden&&supportSelecting){try{const support=supportOf(event.detail);if(support)setNewSupport(support,event.detail);}catch(error){status(error.message);}}});
window.addEventListener('engineer-source-selection',event=>{const item=event.detail;if(externalPicking&&item?.kind==='datum'){addExternal(item).catch(e=>status(e.message));return;}sourceSupportSelection=item?.kind==='datum'&&item.datumType==='plane'?item:null;if(!newSketch.hidden&&supportSelecting&&sourceSupportSelection)setNewSupport(supportOf(sourceSupportSelection),sourceSupportSelection);if(!current){featureTarget=item?.type==='sketch-primitives'?item.id:null;updateSketchActions();}});
document.addEventListener('keydown',event=>{if(event.key==='Escape'&&!newSketch.hidden){event.preventDefault();event.stopImmediatePropagation();cancelNewSketch();}},true);
for(const event of ['engineer-camera-presented','engineer-panel-activated','engineer-proof-built','resize'])window.addEventListener(event,drawSupportPreview);
updateSketchActions();

const modelMenu=document.createElement('div');modelMenu.className='cad-feature-menu';modelMenu.id='model-context-menu';modelMenu.hidden=true;document.body.append(modelMenu);
createSelectionMenu({canvas,menu:modelMenu,status,enabled:()=>!busy&&!dimensionUI.active&&$('feature-operation-editor')?.hidden!==false,candidates:event=>{lastContextPosition=[event.clientX,event.clientY];
 const model=r.candidates(...pointerPosition(event),{all:true}).filter(pick=>!converter.active||['datum','edge','vertex','face'].includes(pick.kind)).map(pick=>({type:pick.componentRole==='center'?'Center':pick.kind,label:pick.role==='origin'?'Origin':pick.label??pick.kind+' '+pick.role,pick}));
 const local=current&&!converter.active?localHits(event).map(item=>({type:'Sketch '+item.ref.role,label:refLabel(item.ref),ref:item.ref})):[];
 return [...model.filter(item=>item.pick.role==='origin'),...local,...model.filter(item=>item.pick.role!=='origin')];
},hover:item=>{hoverSequence++;if(item?.ref){hover=item.ref;window.engineerHoverReference?.(0);draw();}else{hover=null;window.engineerHoverReference?.(item?.pick.selectionId??0);draw();}},select:async item=>{
 if(!current){await v.selectId(item.pick.selectionId,item.pick.kind,item.pick);return;}
 if(item.ref){choose(item.ref);return;}
 const source=await sourceAt({clientX:lastContextPosition[0],clientY:lastContextPosition[1]},item.pick);
 if(converter.active){if(source)converter.pick(source.target,item.pick.selectionId,{toggle:false});return;}
 const ref=source?externalRefs.resolve(source.target,item.pick.componentRole):null;
 if(ref){choose(ref);return;}
 choose(null,{clearModel:false});await v.selectId(item.pick.selectionId,item.pick.kind,item.pick);inspector.hidden=true;document.querySelector('.proof-inspector').hidden=false;
},hideSource:event=>{
 const [x,y]=pointerPosition(event);
 const hit=r.referenceCandidates?.(x,y,{all:true})?.[0];
 const scene=r.scene;
 const source=scene?.datums.find(item=>item.selectionId===hit?.selectionId)
   ??scene?.sketches.find(item=>item.selectionId===hit?.selectionId);
 if(source&&window.engineerVisibility?.(source.id)!=='hide')return ()=>window.engineerHideModelSource(source.id);
},newSketch:async event=>{lastContextPosition=[event.clientX,event.clientY];if(current)return null;const pick=await r.pick(...pointerPosition(event)),kind=r.kind(pick.selectionId);if(!['face','datum'].includes(kind))return null;const target=await api('proof/pick',{operationId:crypto.randomUUID(),manifestId:v.proof.manifestId,expectedRevision:v.proof.revision,selectionId:pick.selectionId,kind});return supportOf(target)?()=>requestNewSketch(target):null;}});
let lastContextPosition=[0,0];

window.addEventListener('engineer-feature-selected',event=>{const item=event.detail;featureTarget=item?.type==='sketch-primitives'?item.id:null;if(current){choose(null,{clearModel:false});inspector.hidden=true;document.querySelector('.proof-inspector').hidden=false;}if(featureTarget)inspect(featureTarget).then(s=>{$('wb-source-status').textContent=s.name+' · support: '+planeLabel(s.plane);}).catch(e=>status(e.message));});
window.addEventListener('engineer-selection-changed',event=>{if(paperSession)return;if(current&&event.detail){selected=null;inspectionRefs=[];renderList();inspector.hidden=true;document.querySelector('.proof-inspector').hidden=false;manager.render();draw();}else if(current&&!event.detail&&!selected){inspector.hidden=false;document.querySelector('.proof-inspector').hidden=true;}});
window.addEventListener('engineer-document-changed',()=>{if(!busy)refresh().then(()=>{if(current&&!editDraft&&!drag)return getDiagnosis();}).catch(e=>status(e.message));});
document.addEventListener('keydown',event=>{if(!current||event.target.closest?.('input,textarea,select'))return;if(event.key==='Escape'){event.preventDefault();if(!selected&&!anchor&&mode!=='select'){document.querySelector('[data-sketch-tool=select]').click();return;}draftCancel();choose(null);}if(event.key==='Delete'&&paperSession?.deleteAnnotation?.()){event.preventDefault();return;}if(event.key==='Delete'&&selected){event.preventDefault();removeSelection().catch(error=>status(error.message));}});
async function removeSelection(){if(selected?.kind==='operation')await mutate('sketch.operation.delete',{sketchId:current.sketchId,operationId:selected.operationId});else if(selected?.kind==='constraint')await mutate('sketch.constraint.delete',{sketchId:current.sketchId,constraintId:selected.constraintId});else {const entityIds=[...new Set(selectionRefs().map(ref=>ref.entityId))].filter(id=>!items.find(e=>e.id===id)?.referenceOnly);if(entityIds.length)await mutate('sketch.entities.delete',{sketchId:current.sketchId,entityIds});}choose(null);}
document.addEventListener('keydown',event=>{if(event.key==='Escape'&&targetEditor.active&&!event.target.closest?.('input,textarea,select')){event.preventDefault();targetEditor.cancel();renderRelations();draw();status('Target edit cancelled. Source unchanged.');}});
window.engineerSketch={openPaper,paperHistory:async action=>{
 const session=paperSession;
 if(!session)return;
 await placeTask;
 await paperMutation;
 if(session!==paperSession)return;
 const from=action==='undo'?paperUndo:paperRedo,to=action==='undo'?paperRedo:paperUndo;
 if(!from.length)return;
 draftCancel();externalRefs.clear();to.push(paperSession.snapshot());
 const data=paperSession.restore(from.pop());choose(null);readPaper(data);await getDiagnosis();draw();
},get paperActive(){return !!paperSession;},redraw:draw,showPaperAnnotation(host){paperAnnotationHost=host;host.hidden=false;inspector.hidden=true;},refreshInspector(){if(paperAnnotationHost)paperAnnotationHost.hidden=true;paperAnnotationHost=null;inspector.hidden=false;choose(null);},get operationActive(){return !newSketch.hidden||converter.active||transform.active||equationTool.active;},open,exit,align,newSketch:requestNewSketch,previewTimings,fallbackPreviewTimings,removeSelection,async reload(){if(current){await refresh(true);await getDiagnosis();await rebuild();}},select:choose,get state(){return current?{id:current.sketchId,items,constraints:current.constraints,diagnosis,selected,frame:current.frame}:null;},get transition(){return transition??(queuedPlacements?placeTask:null);},get frame(){return current?.frame;},view:()=>current?{id:current.sketchId,documentRevision:current.documentRevision,tool:mode,selected:selectionRefs().some(ref=>!current.items.some(e=>e.id===ref.entityId))?null:selected,construction:$('edit-sketch-construction').checked}:null,async applyView(value,{isCurrent=()=>true}={}){if(paperSession)return false;if(!isCurrent()||busy||transition||committingDrag||editDraft)return false;if(value===null){if(current)await exit({build:false,remote:true});return isCurrent();}const validId=id=>typeof id==='string'&&/^[a-zA-Z0-9_-]{1,96}$/.test(id),selection=value?.selected;if(!value||value.documentRevision!==undefined&&(!Number.isSafeInteger(value.documentRevision)||value.documentRevision<0)||Object.keys(value).some(k=>!['id','documentRevision','tool','selected','construction'].includes(k))||!validId(value.id)||!(selection===null||selection?.kind==='component'&&validId(selection.entityId)&&['entity','point','a','b','midpoint','center','control1','control2'].includes(selection.role)&&Object.keys(selection).length===3||selection?.kind==='constraint'&&validId(selection.constraintId)&&Object.keys(selection).length===2||selection?.kind==='operation'&&validId(selection.operationId)&&Object.keys(selection).length===2||selection?.kind==='components'&&Object.keys(selection).length===2&&Array.isArray(selection.refs)&&selection.refs.length>=2&&selection.refs.length<=16&&selection.refs.every(ref=>Object.keys(ref).length===2&&validId(ref.entityId)&&['entity','point','a','b','midpoint','center','control1','control2'].includes(ref.role)))||!sketchTools.includes(value.tool)||typeof value.construction!=='boolean')return false;if(current?.sketchId!==value.id)await open(value.id,{focus:false,upgrade:false,remote:true});if(!isCurrent()||Number.isSafeInteger(value.documentRevision)&&value.documentRevision<current.documentRevision)return false;if(Number.isSafeInteger(value.documentRevision)&&value.documentRevision>current.documentRevision){await refresh(true);if(!isCurrent()||current.documentRevision!==value.documentRevision)return false;}if(mode!==value.tool||$('edit-sketch-construction').checked!==value.construction||JSON.stringify(selected)!==JSON.stringify(value.selected)){await refresh(true);if(!isCurrent()||!current||current.sketchId!==value.id||busy||transition||committingDrag||editDraft||Number.isSafeInteger(value.documentRevision)&&value.documentRevision!==current.documentRevision)return false;}if(mode!==value.tool)document.querySelector('[data-sketch-tool='+value.tool+']').click();$('edit-sketch-construction').checked=value.construction;if(JSON.stringify(selected)!==JSON.stringify(value.selected))choose(value.selected,{remote:true});return true;}};
await refresh().catch(error=>status('Sketch connection unavailable. Reload the editor to reconnect. '+error.message));await import('./feature-actions.mjs');document.body.dataset.sketchReady='true';window.dispatchEvent(new CustomEvent('engineer-sketch-ready'));

for(const id of ['edit-sketch-update','edit-sketch-delete','edit-sketch-delete-sketch','edit-sketch-dimension-update','edit-sketch-plane-info'])$(id).hidden=true;
const targetsHeader=$('sketch-targets-heading').parentElement;const referenceLabel=$('edit-sketch-reference').parentElement;referenceLabel.after(targetsHeader,$('sketch-constraint-targets'));
function renderTitle(){const title=$('edit-sketch-inspector-heading'),c=current?.constraints.find(c=>c.id===selected?.constraintId),ref=inspectionRefs.length===1?inspectionRefs[0]:null;title.hidden=!selected;title.value=c?(c.name??relationName(c,current.constraints.indexOf(c))):ref?referenceName(items,ref):selected?'Multiple components':'';title.readOnly=!c&&!ref||!!items.find(e=>e.id===ref?.entityId)?.referenceOnly;title.dataset.original=title.value;}
$('edit-sketch-inspector-heading').addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();event.target.blur();}if(event.key==='Escape'){event.target.value=event.target.dataset.original;event.target.blur();}});
$('edit-sketch-inspector-heading').addEventListener('blur',error(async event=>{const input=event.target,name=input.value.trim();if(name===input.dataset.original)return;const c=current?.constraints.find(c=>c.id===selected?.constraintId);if(c)await mutate('sketch.constraint.update',{sketchId:current.sketchId,constraint:{...c,name}});else if(inspectionRefs.length===1)await mutate('sketch.reference.rename',{sketchId:current.sketchId,ref:inspectionRefs[0],name});renderTitle();}));
for(const id of ['edit-sketch-edit','edit-sketch-dimension-edit']){const form=$(id);form.addEventListener('focusout',event=>{if(!event.target.matches('input[type=number]'))return;setTimeout(()=>{if(editDraft&&!busy&&!form.contains(form.ownerDocument.activeElement))form.requestSubmit();},0);});}
$('edit-sketch-entity-construction').addEventListener('change',()=>{if(!busy)$('edit-sketch-edit').requestSubmit();});
$('edit-sketch-reference').addEventListener('change',error(async event=>{const c=current?.constraints.find(c=>c.id===selected?.constraintId);if(!c||!dimensions.includes(c.type))return;try{await mutate('sketch.constraint.update',{sketchId:current.sketchId,constraint:{...c,driving:!event.target.checked}});}catch(error){event.target.checked=!c.driving;throw error;}choose({kind:'constraint',constraintId:c.id});focusDimensionValue();}));

window.addEventListener('engineer-selection-changed',event=>{if(paperSession)return;if(!event.detail&&!window.engineerOperationFeature)document.querySelector('.proof-inspector').hidden=true;else if(event.detail&&!selected&&!window.engineerOperationFeature)document.querySelector('.proof-inspector').hidden=false;});

window.addEventListener('engineer-sketch-error',event=>status(event.detail));

window.addEventListener('engineer-workspace-activated',()=>{seenRevision=-1;featureTarget=null;selected=null;retainedCamera=null;diagnosis=null;diagnosisKey=null;externalRefs.clear();cancelNewSketch();inspector.hidden=true;panel.hidden=true;modelStatus.hidden=true;toolHelp.hidden=true;document.querySelector('.proof-inspector').hidden=false;updateSketchActions();});
