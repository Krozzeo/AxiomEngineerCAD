import {editorDocument as document} from './editor-document.mjs';
import {GPUView} from './gpu-view.mjs';
import {pointerMode,rotate,orbitCamera} from './cad-camera.mjs';
const $=id=>document.getElementById(id),container=document.querySelector('.lab-content');
container.insertAdjacentHTML('afterbegin',`<section class="proof-workbench"><div class="proof-heading"><div><p class="eyebrow">ENGINEERING STUDY</p><h2>Model & drawing</h2></div><span id="proof-renderer" role="status">Checking WebGPU…</span></div>
<div class="proof-toolbar"><button id="proof-build">Build from model</button><label>Source<select id="proof-source"><option value="">Working model</option></select></label><button id="proof-show-model">Model</button><button id="proof-show-sheet">Drawing</button><button id="proof-export" disabled>Download vector PDF</button><button id="proof-cancel" disabled>Cancel build</button></div>
<div class="proof-toolbar"><label>Interaction<select id="proof-mode"><option>Select</option><option>Orbit</option><option>Pan</option></select></label><label>Selection<select id="proof-filter"><option value="vertex">Vertex</option><option value="edge">Edges</option><option value="auto" selected>Auto</option><option value="face">Faces</option><option value="body">Bodies</option><option value="feature">Features</option><option value="datum">Datums</option><option value="instance">Components</option></select></label><button data-proof-view="isometric">Isometric</button><button data-proof-view="top">Top</button><button data-proof-view="front">Front</button><button data-proof-view="right">Right</button><button id="proof-fit">Fit</button></div>
<p id="proof-status" role="status">Open E0.M6 Drawing & GPU Lab, then Build from model.</p><div class="proof-grid"><div><canvas id="proof-canvas" width="960" height="480" tabindex="0" aria-label="CAD viewport. Arrow keys orbit; Shift arrows pan; F fits; 1 front, 2 top, 3 right, 0 isometric; plus/minus zoom; Escape cancels."></canvas><div id="proof-sheet" hidden></div></div><section class="proof-inspector"><h3>Selection</h3><p id="proof-selection">Select a face, edge or component.</p><p class="muted">Exact model geometry drives the drawing. Display triangles and pixel IDs are temporary.</p><details><summary>Reference details</summary><pre id="proof-reference"></pre></details></section></div>
<p class="muted">Drawing: A4, mm, third-angle. Reference width follows the built revision. Geometric review draft; manufacturing approval is separate.</p>
<details><summary>Data sharing preview</summary><p>Preview the selected context and its destination. Remote transmission is disabled in this experimental build.</p><div class="proof-toolbar"><label>Exposure<select id="proof-exposure"><option>Local</option><option>RemoteRestricted</option><option>RemoteFull</option></select></label><label>Provider label<input id="proof-provider" value="Review destination" maxlength="128"></label><label>Model label<input id="proof-model" value="Tools-only model" maxlength="128"></label><label>Context<select id="proof-context"><option value="face">Selected face</option><option value="parameters">Width parameter</option><option value="drawing">Drawing evidence (requires image support)</option></select></label><button id="proof-preflight" disabled>Preview sharing</button></div><pre id="proof-sharing"></pre></details>
<details><summary>Renderer and build diagnostics</summary><pre id="proof-diagnostics"></pre></details></section>`);
const review=document.querySelector('.review-lab'),detail=document.createElement('details'),summary=document.createElement('summary');detail.id='review-lab';summary.textContent='E0.M5 reviewed CAD commands';review.before(detail);detail.append(summary,review);
let presentedManifest=null,proposalId=null,proof=null,job=null,desired=null,selection=null,polling=null,closed=false,presentationEpoch=0,selectionSequence=0;
const status=s=>{$('proof-status').textContent=s;},token=()=>sessionStorage.getItem('engineer-token');
async function api(path,data){const r=await fetch('/v1/'+path,{method:data?'POST':'GET',headers:{Authorization:'Bearer '+token(),...(data?{'Content-Type':'application/json'}:{})},body:data?JSON.stringify({...data,operationId:crypto.randomUUID()}):undefined}),v=await r.json();if(!r.ok)throw Error((v.code??'OperationFailed')+': '+v.message);return v;}
const renderer=new GPUView($('proof-canvas'),info=>{$('proof-renderer').textContent=info.state==='ready'?(info.classification==='software'?'WebGPU · software adapter':`WebGPU · ${info.vendor||'adapter'} ${info.architecture||''}`):'WebGPU · '+info.state;$('proof-diagnostics').textContent=JSON.stringify({renderer:info},null,2);window.dispatchEvent(new CustomEvent('engineer-renderer-state',{detail:info}));if(['device-lost','failed','unsupported'].includes(info.state)){$('proof-selection').textContent=info.message??'GPU selection unavailable. Use the tree to inspect the model; reopen the editor to retry the device.';}});
const initialization=renderer.initialize();
const emitSelection=interactionOrigin=>window.dispatchEvent(new CustomEvent('engineer-selection-changed',{detail:selection?{...selection,...(interactionOrigin?{interactionOrigin}: {})}:null}));
function clear(){selectionSequence++;selection=null;renderer.selected=0;renderer.prepare();$('proof-reference').textContent='';$('proof-selection').textContent='No selection.';emitSelection();return renderer.render();}
function invalidate(){presentationEpoch++;proof=null;clear();$('proof-export').disabled=true;$('proof-preflight').disabled=true;if(!window.engineerDrawings?.focused)$('proof-sheet').textContent='Drawing needs rebuilding. Open Drawing again to use the current model revision.';window.dispatchEvent(new CustomEvent('engineer-viewport-invalidated'));}
let buildTail=Promise.resolve();
function build(options={}){const task=buildTail.catch(()=>{}).then(()=>dispatchBuild(options));buildTail=task;return task;}
async function dispatchBuild({automatic=false,reuseCurrent=false,previewOperation=null,operationEditId=null,drawing=false,drawingId=null}={}){drawing||=!!(window.engineerDrawings?.focused&&window.engineerDrawings.sheets.length&&!previewOperation&&!operationEditId);await initialization;const d=await api('document');if(proposalId&&(previewOperation||operationEditId))throw Error('Switch to MAIN before editing.');if(!proposalId&&!previewOperation&&(automatic||reuseCurrent)){const shared=await api('proof/status'),source=$('proof-source').value||null;if((shared.current||shared.job?.state==='running')&&shared.job.contextHash===shared.contextHash&&(shared.job.operationEditId??null)===operationEditId&&!shared.job.previewHash&&shared.job?.baseRevision===d.status.revision&&shared.job.versionId===source&&(!drawing||!shared.job.viewportOnly&&(shared.job.drawingId??null)===drawingId)){acceptBuild(shared.job);status('Loading the verified current model preview…');return;}}// A full sheet projection must follow the initial viewport build, not compete with it.
if(!proposalId&&!previewOperation){let shared=await api('proof/status');if(shared.job?.state==='running'&&shared.job.baseRevision===d.status.revision&&shared.job.contextHash===shared.contextHash){const pending=shared.job.id,deadline=Date.now()+30000;while(shared.job?.id===pending&&shared.job.state==='running'){if(Date.now()>deadline)throw Error('The current model build is still pending. Inspect Activity.');await new Promise(resolve=>setTimeout(resolve,25));shared=await api('proof/status');}return dispatchBuild({automatic,reuseCurrent,operationEditId,drawing,drawingId});}}
if(automatic&&((!window.engineerWorkspace||window.engineerWorkspace.legacy)&&d.status.dirty||d.status.recovery?.state==='RecoveryRequired')){status('Working state is edited or awaiting recovery. Build from model when ready.');return;}if(automatic&&d.status.busy){const shared=await api('proof/status');if(shared.job&&shared.job.contextHash===shared.contextHash&&(shared.job.operationEditId??null)===operationEditId&&shared.job.baseRevision===d.status.revision&&shared.job.versionId===null&&shared.job.viewportOnly&&(shared.job.state==='running'||shared.current)){acceptBuild(shared.job);status('Waiting for the current model preview…');return;}status('Working state is busy. Build from model when ready.');return;}const source=proposalId?'':$('proof-source').value,s=await api('proof/build',{expectedRevision:d.status.revision,viewportOnly:!drawing,...(drawingId?{drawingId}:{}),...(proposalId?{proposalId}:{}),...(operationEditId?{operationEditId}:{}),...(previewOperation?{previewOperation}:{}),...(source?{versionId:source}:{})});acceptBuild(s.job);$('proof-cancel').disabled=false;$('proof-export').disabled=true;status('Building exact geometry and current semantic selection…');}
let staleRebuildTimer=null;
function scheduleStaleRebuild(){if(staleRebuildTimer!==null)return;const retry=()=>{staleRebuildTimer=null;if(closed||proof)return;if(job||polling||window.engineerWorkspaceTransition||window.engineerAssemblyState?.().busy||window.engineerFeatureConstruction?.()||window.engineerSketch?.view()){staleRebuildTimer=setTimeout(retry,32);return;}void build({automatic:true,reuseCurrent:true}).catch(error=>status(error.message));};staleRebuildTimer=setTimeout(retry,0);}
async function selectId(selectionId,kind,pick,interactionOrigin){
 if(!proof)throw Error('Build the current model before selecting geometry.');
 const source=proof,epoch=presentationEpoch,intent=++selectionSequence;
 let selected;try{selected=await api('proof/pick',{manifestId:source.manifestId,expectedRevision:source.revision,selectionId,kind});}catch(error){if(intent!==selectionSequence||proof?.manifestId!==source.manifestId||presentationEpoch!==epoch)return null;const current=await api('document').catch(()=>null);if(current&&current.document.revision!==source.revision)return null;throw error;}
 if(intent!==selectionSequence||proof?.manifestId!==source.manifestId||presentationEpoch!==epoch)return null;
 selection=selected;$('proof-reference').textContent=JSON.stringify({reference:selected,...(pick?{pick}:{})},null,2);renderer.selected=selectionId;renderer.prepare();$('proof-selection').textContent=({instance:'Component',datum:'Reference',face:'Face',edge:'Edge',vertex:'Vertex',sketch:'Sketch entity',body:'Body',feature:'Feature'}[selected.kind]??'Selection');emitSelection(interactionOrigin);await renderer.render();
 if(intent!==selectionSequence||selection!==selected||proof?.manifestId!==source.manifestId||presentationEpoch!==epoch)return null;

 status(selected.authority?.includes('analytic sketch')?'Selection verified against the native sketch.':'Selection verified against the exact model.');return selected;
}

function entities(){if(!proof)return [];const out=[];for(const o of proof.scene.occurrences){for(const [kind,field]of [['face','faceSelectionIds'],['edge','edgeSelectionIds'],['vertex','vertexSelectionIds']])for(const [role,id]of Object.entries(o[field]??{})){const mesh=proof.scene.models.find(m=>m.definitionId===o.definitionId)?.mesh,details=mesh?.[kind==='face'?'faces':kind==='edge'?'edges':'exactVertices']?.find(e=>e.role===role);out.push({...details,id,kind,role,definitionId:o.definitionId,sourceDocumentId:o.sourceDocumentId,sourceDefinitionId:o.sourceDefinitionId,producerId:o.featureId,occurrencePath:o.path});}for(const [kind,field,role]of [['body','bodySelectionId','solid'],['instance','instanceSelectionId','occurrence'],['feature','featureSelectionId','result']])out.push({id:o[field],kind,role,definitionId:o.definitionId,sourceDocumentId:o.sourceDocumentId,sourceDefinitionId:o.sourceDefinitionId,producerId:o.featureId,occurrencePath:o.path});}for(const sketch of proof.scene.sketches??[])out.push({id:sketch.selectionId,kind:'feature',role:'result',definitionId:sketch.definitionId,producerId:sketch.id,sourceDocumentId:sketch.sourceDocumentId,sourceDefinitionId:sketch.sourceDefinitionId,occurrencePath:sketch.occurrencePath??[sketch.definitionId]});for(const sketch of proof.scene.sketches??[])for(const entity of sketch.entities)if(entity.selectionId)out.push({id:entity.selectionId,kind:'sketch',role:entity.id,definitionId:sketch.definitionId,producerId:sketch.id,sourceDocumentId:sketch.sourceDocumentId,sourceDefinitionId:sketch.sourceDefinitionId,occurrencePath:sketch.occurrencePath??[sketch.definitionId]});for(const d of proof.scene.datums??[])out.push({...d,id:d.selectionId});return out;}
async function switchProposal(id,drawing=false,drawingId=null){
  proposalId=id;$('proof-source').value='';invalidate();
  const deadline=Date.now()+30000;
  for(;;){
    try{await build({drawing,drawingId});break;}
    catch(error){if(!/projectBusy/i.test(error.message)||Date.now()>=deadline)throw error;await new Promise(resolve=>setTimeout(resolve,100));}
  }
  const wanted=desired;
  while(Date.now()<deadline){
    if(proof?.anchorHash===wanted.anchorHash&&proof.manifestId===presentedManifest&&proof.proposalId===id&&proof.proposalRevision===wanted.proposalRevision&&proof.drawingId===drawingId)return proof;
    const state=await api('proof/status');
    if(state.job?.id!==wanted.id)throw Error('The view build was replaced.');
    if(['failed','cancelled'].includes(state.job.state))throw Error(state.job.error.code+': '+state.job.error.message);
    await new Promise(resolve=>setTimeout(resolve,80));
  }
  throw Error('The model presentation did not finish.');
}
const documentViews=new Map();let fitNext=false;let viewKey=JSON.stringify([window.engineerWorkspace?.activeDocumentId,window.engineerWorkspace?.editContext?.node?.path??null]);
async function activateDocument(workspace){
 if(renderer.scene&&workspace.files.some(f=>f.open&&f.documentId===JSON.parse(viewKey)[0]))documentViews.set(viewKey,{scene:renderer.scene,camera:structuredClone(renderer.camera),projection:renderer.projection});
 presentationEpoch++;job=null;desired=null;proof=null;presentedManifest=null;proposalId=null;selection=null;renderer.selected=0;renderer.hovered=0;renderer.cancelAnimation?.();
 clearTimeout(fastProofTimer);$('proof-source').value='';$('proof-export').disabled=true;if(!window.engineerDrawings?.focused)$('proof-sheet').replaceChildren();
 viewKey=JSON.stringify([workspace.activeDocumentId,workspace.editContext?.node?.path??null]);
 const cached=documentViews.get(viewKey);fitNext=!cached&&!workspace.editContext;
 if(cached){if(cached.camera)renderer.camera=structuredClone(cached.camera);else renderer.scene=null;renderer.projection=cached.projection;await renderer.setScene(cached.scene);}
 else if(workspace.editContext&&renderer.scene){renderer.prepare();await renderer.render();}
 else{renderer.scene=null;await renderer.setScene({models:[],occurrences:[],datums:[],sketches:[]});}
 emitSelection();await build({reuseCurrent:true});
}
window.engineerViewport={renderer,get requestState(){return {job,desired,phase:pollPhase,presentationEpoch,presentedManifest,proof:proof?{revision:proof.revision,manifestId:proof.manifestId}:null,renderer:renderer.info,drawCount:renderer.drawCount};},evictDocument(id){for(const key of documentViews.keys())if(JSON.parse(key)[0]===id)documentViews.delete(key);},preloadDocument(value){const key=JSON.stringify([value.documentId,null]);if(!documentViews.has(key))documentViews.set(key,{scene:value.scene,camera:null,projection:'orthographic'});},suspend(){presentationEpoch++;proof=null;presentedManifest=null;job=null;desired=null;clearTimeout(fastProofTimer);},activateDocument,switchProposal,get proof(){return proof;},get presentedManifest(){return presentedManifest;},get selection(){return selection;},build,clear,entities,selectId,async selectSemantic(target,{interactionOrigin}={}){const item=entities().find(e=>e.kind===target.kind&&e.producerId===target.producerId&&e.role===target.role&&JSON.stringify(e.occurrencePath)===JSON.stringify(target.occurrencePath));if(!item)throw Error('This source node has no displayed result. Inspect its dependencies in the tree.');return selectId(item.id,item.kind,null,interactionOrigin);},normal(){const n=selection?.normal??selection?.planeNormal;if(!n)throw Error('Select a planar face or reference plane for Normal to.');return renderer.normal(rotate(n,selection.occurrenceTransform?.quaternion??[0,0,0,1]));},async setDatums(show){renderer.showDatums=show;renderer.prepare();await renderer.render();window.dispatchEvent(new CustomEvent('engineer-datums-changed'));}};
function action(id,fn){$(id).addEventListener('click',()=>Promise.resolve().then(fn).catch(e=>status(e.message)));}
action('proof-build',build);action('proof-cancel',()=>api('proof/cancel',{}));
action('proof-show-model',()=>{if(!window.engineerDock){$('proof-canvas').hidden=false;$('proof-sheet').hidden=true;}window.dispatchEvent(new CustomEvent('engineer-workmode',{detail:'Model'}));});
action('proof-show-sheet',async()=>{
 if(window.engineerDrawings)return window.engineerDrawings.open();
 if(!window.engineerDock){$('proof-canvas').hidden=true;$('proof-sheet').hidden=false;}
 window.dispatchEvent(new CustomEvent('engineer-workmode',{detail:'Drawing'}));
 if(proof?.drawing)return;
 const sheet=$('proof-sheet');
 if(window.engineerSketch?.view()||window.engineerOperationFeature){
  sheet.textContent='Finish the current sketch or operation before building its drawing.';
  return;
 }
 sheet.textContent='Building the drawing from the current model revision...';
 try{await build({drawing:true});}catch(error){sheet.textContent=error.message;throw error;}
});
action('proof-fit',()=>renderer.fit());for(const b of document.querySelectorAll('[data-proof-view]'))b.addEventListener('click',()=>renderer.view(b.dataset.proofView).catch(e=>status(e.message)));
$('proof-filter').addEventListener('change',()=>{clear();renderer.setFilter($('proof-filter').value).then(()=>window.dispatchEvent(new CustomEvent('engineer-filter-changed'))).catch(e=>status(e.message));});
action('proof-export',async()=>{if(window.engineerDrawings?.focused)await window.engineerDrawings.prepareExport();const value=await api('proof/export',{expectedRevision:proof.revision,manifestId:proof.manifestId,confirmation:'DownloadLocalPDF'}),bytes=Uint8Array.from(atob(value.pdfBase64),c=>c.charCodeAt(0)),url=URL.createObjectURL(new Blob([bytes],{type:value.mime})),a=document.createElement('a');a.href=url;a.download=value.filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);status('Vector PDF prepared for local download. No data was sent to a provider.');});
action('proof-preflight',async()=>{const value=await api('proof/preflight',{expectedRevision:proof.revision,manifestId:proof.manifestId,profile:$('proof-exposure').value,provider:$('proof-provider').value,model:$('proof-model').value,supportsImages:false,classes:[$('proof-context').value],selectionIds:selection?.kind==='face'?[renderer.selected]:[]});$('proof-sharing').textContent=JSON.stringify(value,null,2);status('Sharing preview only · transmission denied · 0 network requests to providers.');});
let pointer=null;const canvas=$('proof-canvas');canvas.addEventListener('contextmenu',e=>e.preventDefault());
canvas.addEventListener('pointerdown',e=>{renderer.cancelAnimation?.();if(e.button>1)return;const preset=$('wb-navigation')?.value??'cad';pointer={x:e.clientX,y:e.clientY,lastX:e.clientX,lastY:e.clientY,mode:pointerMode(e,$('proof-mode').value,preset),camera:structuredClone(renderer.camera),id:e.pointerId};canvas.setPointerCapture(e.pointerId);canvas.focus({preventScroll:true});e.preventDefault();});
canvas.addEventListener('pointermove',e=>{if(!pointer)return;const dx=e.clientX-pointer.lastX,dy=e.clientY-pointer.lastY;pointer.lastX=e.clientX;pointer.lastY=e.clientY;if(pointer.mode==='Orbit'){Object.assign(renderer.camera,orbitCamera(renderer.camera,dx,dy,{roll:e.altKey}));renderer.render().catch(()=>{});}if(pointer.mode==='Pan'){renderer.camera.pan[0]+=dx*2/canvas.clientWidth;renderer.camera.pan[1]-=dy*2/canvas.clientHeight;renderer.render().catch(()=>{});}});
canvas.addEventListener('pointercancel',()=>{if(pointer){renderer.camera=pointer.camera;pointer=null;renderer.render().catch(()=>{});}});
canvas.addEventListener('pointerup',async e=>{const start=pointer;pointer=null;if(!start||start.mode!=='Select'||Math.hypot(e.clientX-start.x,e.clientY-start.y)>4||!proof)return;try{const rect=canvas.getBoundingClientRect(),hit=await renderer.pick((e.clientX-rect.left)*canvas.width/rect.width,(e.clientY-rect.top)*canvas.height/rect.height);if(!hit.selectionId){await clear();return;}await selectId(hit.selectionId,renderer.kind(hit.selectionId)??renderer.filter,hit);}catch(e){status(e.message);}});
canvas.addEventListener('wheel',e=>{e.preventDefault();const r=canvas.getBoundingClientRect();renderer.zoom((e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height,e.deltaY).catch(()=>{});},{passive:false});
canvas.addEventListener('keydown',e=>{if(e.ctrlKey||e.metaKey||e.altKey)return;const key=e.key.toLowerCase();if(!['arrowleft','arrowright','arrowup','arrowdown','f','1','2','3','0','+','=','-','escape','n','p'].includes(key))return;e.preventDefault();try{if(key==='escape'){if(pointer){renderer.camera=pointer.camera;pointer=null;renderer.render();}else clear();return;}if(key==='f'){renderer.fit();return;}if(['1','2','3','0'].includes(key)){renderer.view({'1':'front','2':'top','3':'right','0':'isometric'}[key]);return;}if(key==='n'){window.engineerViewport.normal();return;}if(key==='p'){renderer.projection=renderer.projection==='perspective'?'orthographic':'perspective';if($('wb-projection'))$('wb-projection').value=renderer.projection;renderer.render();return;}if(['+','=','-'].includes(key))renderer.camera.span=Math.max(10,Math.min(1000,renderer.camera.span*(key==='-'?1.1:.9)));else{const x=key==='arrowright'?1:key==='arrowleft'?-1:0,y=key==='arrowup'?1:key==='arrowdown'?-1:0;if(e.shiftKey){renderer.camera.pan[0]+=x*.05;renderer.camera.pan[1]+=y*.05;}else{renderer.orient(orbitCamera(renderer.camera,x*10,y*10));return;}}renderer.render().catch(()=>{});}catch(err){status(err.message);}});
window.addEventListener('engineer-document-changed',e=>{if(proof&&e.detail.status.revision!==proof.revision)invalidate();});window.addEventListener('pagehide',()=>{closed=true;renderer.destroy();});
// A delayed status/result belongs to the request it observed, not a newer build
// accepted while its response was in flight. Never clear or present that new job
// using an older response; source invalidation also retires in-flight display work.
let fastProofTimer=null,pollPhase=null;
function acceptBuild(record){polling=null;pollPhase=null;job=record.id;desired=record;queueProofPoll();}
function queueProofPoll(){clearTimeout(fastProofTimer);if(!closed)fastProofTimer=setTimeout(pollProof,12);}
async function pollProof(){
 if(closed||polling)return;const owner={stage:'status',jobId:job,epoch:presentationEpoch,startedAt:Date.now()};polling=owner;pollPhase=owner;
 const requested=job,wanted=desired,epoch=presentationEpoch;
 try{
  const s=await api('proof/status');
  if(closed||polling!==owner||job!==requested||desired!==wanted||presentationEpoch!==epoch)return;
  const same=(a,b)=>a&&b&&a.anchorHash===b.anchorHash&&a.versionId===b.versionId&&(a.proposalId??null)===(b.proposalId??null)&&a.viewportOnly===b.viewportOnly&&(a.previewHash??null)===(b.previewHash??null)&&(a.rollbackAt??null)===(b.rollbackAt??null);
  if(job&&s.job?.id!==job){if(same(desired,s.job))job=s.job.id;else{job=null;status('Preview source changed in another view. Build your selected source again.');}}
  if(!job&&proof&&s.current&&s.manifestId!==proof.manifestId){if(same({anchorHash:proof.anchorHash,versionId:proof.versionId,proposalId:proof.proposalId,viewportOnly:true,previewHash:proof.previewHash,rollbackAt:proof.rollbackAt},s.job)){job=s.job.id;desired=s.job;queueProofPoll();}else{invalidate();status('Preview source changed in another view. Build your selected source again.');}}
  if(proof&&!s.current){invalidate();status('Updating model and selection…');scheduleStaleRebuild();return;}
  if(job&&s.job?.id===job&&s.job.state!=='running'){
   const resultJob=job,resultDesired=desired,resultEpoch=presentationEpoch;$('proof-cancel').disabled=true;
   if(s.job.state==='completed'){
    if(!s.current){job=null;return;}
    owner.stage='result';const candidate=await api('proof/result');
    if(closed||polling!==owner||job!==resultJob||desired!==resultDesired||presentationEpoch!==resultEpoch)return;
    if(['anchorHash','versionId','proposalId','proposalRevision','previewHash','rollbackAt','operationEditId','contextHash','drawingId'].some(key=>(candidate[key]??null)!==(resultDesired[key]??null)))return;
    const sameManifest=proof?.manifestId===candidate.manifestId;proof=candidate;if(!sameManifest){selectionSequence++;selection=null;renderer.selected=0;}if(!window.engineerDrawings?.focused)$('proof-sheet').innerHTML=candidate.drawing?.svg??(candidate.exact?'<p>Open Drawing again to build a sheet for the current revision.</p>':'<p>No drawing in this empty document.</p>');
    owner.stage='render';if(fitNext){renderer.scene=null;fitNext=false;}renderer.operationPreview=!!candidate.preview||!!candidate.proposalId;await renderer.setScene(window.engineerOperationPreviewVisible?.()===false?{...candidate.scene,previewLayers:[]}:candidate.scene);
    if(closed||polling!==owner||proof!==candidate||job!==resultJob||desired!==resultDesired||presentationEpoch!==resultEpoch)return;
    job=null;presentedManifest=candidate.manifestId;
    $('proof-export').disabled=!candidate.drawing||!!candidate.proposalId;$('proof-preflight').disabled=!candidate.drawing||!!candidate.proposalId;window.dispatchEvent(new CustomEvent('engineer-proof-built',{detail:candidate}));
    status(`Built from revision ${candidate.revision} · ${candidate.proposalId?'AI proposal · read-only':candidate.preview?'operation preview — not applied':candidate.versionId?'historical version':candidate.operationEditId?'operation edit — downstream rolled back':candidate.rollbackAt?'sketch edit — downstream rolled back':'working model'} · ${candidate.drawing?(candidate.drawing.dimension?'width '+candidate.drawing.dimension.valueMm.toFixed(3)+' mm · vector drawing ready.':candidate.drawing.sheets.length+' sheet(s) · vector drawing ready.'):candidate.scene.sketches?.length?candidate.scene.sketches.length+' sketch(es) · reference frame ready.':'empty document · reference planes and axes ready.'}`);
    $('proof-diagnostics').textContent=JSON.stringify({renderer:renderer.info,buildMs:candidate.elapsedMs,resources:candidate.resources,exact:candidate.exact,drawCount:renderer.drawCount,errors:renderer.errors},null,2);
   }else{
    job=null;const failure=s.job.state+' - '+s.job.error.code+': '+s.job.error.message;
    if(!wanted?.viewportOnly)$('proof-sheet').textContent=failure;
    status(failure);
   }
  }
 }catch(e){if(polling===owner)status(e.message);}finally{if(polling===owner){polling=null;pollPhase=null;if(job&&!closed)queueProofPoll();}}
}
setInterval(pollProof,350);
function fillSources(d){const old=$('proof-source').value;$('proof-source').replaceChildren(new Option('Working model',''));for(const [i,v]of(d.document.native?.versions??[]).entries())$('proof-source').append(new Option('Retained '+(i+1)+' · '+v.id.slice(7,19),v.id));if([...$('proof-source').options].some(o=>o.value===old))$('proof-source').value=old;}
api('document').then(fillSources).catch(()=>{});window.addEventListener('engineer-document-changed',e=>fillSources(e.detail));$('proof-source').addEventListener('change',()=>{invalidate();status('Source changed. Build to inspect its geometry and drawing.');});
