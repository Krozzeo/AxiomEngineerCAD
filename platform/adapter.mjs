import {workspacePlanningDrawingDemo,PLANNING_DRAWING_DEMO} from '../src/workspace/planning-demo.mjs';
import {workspaceProductionDrawingDemo,PRODUCTION_DRAWING_DEMO,workspaceDrawingDemo,DRAWING_WORKSPACE_DEMO,workspaceAnnotatedDrawingDemo,ANNOTATED_DRAWING_DEMO} from '../src/workspace/drawing-demo.mjs';
import {workspaceAcceptanceDemo,ACCEPTANCE_WORKSPACE_DEMO} from '../src/workspace/acceptance-demo.mjs';
import {workspaceAnalysisDemo,ANALYSIS_WORKSPACE_DEMO} from '../src/workspace/analysis-demo.mjs';
import {workspaceVersionDemo,VERSION_WORKSPACE_DEMO,workspaceDemo,WORKSPACE_DEMO,workspaceMateDemo,MATE_WORKSPACE_DEMO,workspaceMotionDemo,MOTION_WORKSPACE_DEMO} from '../src/workspace/demo.mjs';
import {VersionHistory} from '../src/workspace/versions.mjs';
import {ProjectWorkspace} from '../src/workspace/session.mjs';
import {componentDemo,COMPONENT_DEMO} from '../src/components/demo.mjs';
import {productionDemo,PRODUCTION_DEMO} from '../src/step/production-demo.mjs';
import {stepDemo,STEP_DEMO} from '../src/step/demo.mjs';
import {dependencyDemo,DEPENDENCY_DEMO} from '../src/parameters/dependency-demo.mjs';
import {finishingDemo,FINISHING_DEMO} from '../src/extrusion/finishing-demo.mjs';
import {featureConstructionDemo,FEATURE_CONSTRUCTION_DEMO} from '../src/extrusion/construction-demo.mjs';
import {featureOperationsDemo,E3_FEATURE_DEMO} from '../src/extrusion/feature-demo.mjs';
import {extendedSketchDemo,E3_SKETCH_DEMO} from '../src/sketch/extended-demo.mjs';
import {extrusionDemo} from '../src/extrusion/demo.mjs';
import {parameterDemo} from '../src/parameters/demo.mjs';
import {readVisibility,saveVisibility} from '../src/workbench/visibility.mjs';
import {parametricDemo} from '../src/sketch/parametric-demo.mjs';
import {sketchDemo} from '../src/sketch/demo.mjs';
import {lstat, readdir, realpath, mkdir} from 'node:fs/promises';
import {join, dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {acquireLease} from 'axiom-platform/lease';
import {atomicJson} from 'axiom-platform/files';
import {blank, check, fail, FILENAME, readDocument, Document} from '../src/document.mjs';
import {authorized} from '../src/paths.mjs';
import {startEditor} from '../src/server.mjs';
import manifest from './product.json' with {type:'json'};
import {LabSession} from '../src/lab/session.mjs';
import {recipe,KERNEL} from '../src/lab/profile.mjs';
import {assemblyFixture} from '../src/assembly/fixtures.mjs';
import {upgrade} from '../src/native/schema.mjs';
import {NativeSession,createVersion} from '../src/native/session.mjs';
import {runWorker} from '../src/lab/jobs.mjs';
import {integratedDemo} from '../src/integration/demo.mjs';
import {readState} from '../src/native/storage.mjs';
import {nativeDemo} from '../src/native/demo.mjs';
import {CommandSession} from '../src/commands/session.mjs';
import {reviewDemo} from '../src/commands/demo.mjs';
import {proofDemo} from '../src/proof/demo.mjs';
import {ProofSession} from '../src/proof/session.mjs';
import {SharedAiProvider} from 'axiom-platform/ai-peer';
import {SharedGitHubClient} from 'axiom-platform/github-peer';
import {CadAssistant} from '../src/workbench/assistant.mjs';
import {CadGitHub} from '../src/workbench/github.mjs';
import {readLayout,saveLayout} from '../src/workbench/layout.mjs';

export class EngineerAdapter {
  constructor({start = startEditor, demoCatalog = manifest.demos, projectContainers=true} = {}) {
    this.projectContainers=projectContainers;
    this.start = start; this.demoCatalog = demoCatalog; this.receipts = new Map(); this.queue = Promise.resolve(); this.ended = false;
  }
  enqueue(action) { const result = this.queue.then(action); this.queue = result.catch(() => {}); return result; }
  request(message) { return this.enqueue(() => this.receive(message)); }
  async receive(m) {
    check(m?.protocolVersion === 1 && m.productId === manifest.productId && typeof m.requestId === 'string' &&
      m.requestId === m.correlationId && m.actor?.kind === 'human' && typeof m.actor.id === 'string' &&
      typeof m.sessionId === 'string' && m.sessionId.length > 0 && (!this.sessionId || m.sessionId === this.sessionId),
    'permissionDenied', 'Invalid product session envelope.');
    check(!m.projectId || m.projectId === (this.workspace?.anchor.value.documentId??this.doc?.value.documentId) || m.projectId === this.closedProjectId,
      'permissionDenied', 'Foreign document identity.');
    check(m.params && typeof m.params === 'object' && !Array.isArray(m.params), 'invalidRequest', 'Parameters must be an object.');
    this.sessionId = m.sessionId;
    return this.execute(m.method, m.params);
  }
  async execute(method, params) {
    if(method==='document.save'){check(this.doc&&!this.doc.readOnly,'ReadOnlyVersion','Open a working part before saving.');this.doc.expect(params.expectedRevision);return this.workspace?this.workspace.saveDocument(this.doc):this.doc.save(params.expectedRevision,params.operationId);}
    if(method==='workspace.versions'){check(this.workspace,'UnsupportedCapability','Open a workspace first.');return this.workspace.versions();}
    if(method==='workspace.version.action'){check(this.workspace,'UnsupportedCapability','Open a workspace first.');return this.workspace.versionAction(params);}
    if(this.doc?.readOnly&&!method.startsWith('workspace.')&&(method==='cad.invoke'&&params.effectClass!=='ReadOnly'||method.startsWith('native.')&&!['native.inspect','native.refresh'].includes(method)||['document.edit','document.save','lab.run','lab.apply'].includes(method)))check(false,'ReadOnlyVersion','This version is read-only. Create a branch to edit it.');
    if(method==='workspace.visibility'||method==='workspace.visibility.save'){check(this.workspace,'UnsupportedCapability','Project workspace is unavailable.');const doc=this.workspace.editContext?.assembly??this.doc;return method==='workspace.visibility'?readVisibility(doc):saveVisibility(doc,params);}
    if(method==='workspace.preload'){check(this.workspace,'UnsupportedCapability','Project workspace is unavailable.');return this.workspace.preload(params.id);}
    if(method==='workspace.motion'){check(this.workspace,'UnsupportedCapability','Project workspace is unavailable.');return this.workspace.motionModel();}
    if(method==='workspace.mates'){check(this.workspace,'UnsupportedCapability','Project workspace is unavailable.');return this.workspace.mateDiagnosis();}
    if(method==='workspace.thumbnail'){check(this.workspace,'UnsupportedCapability','Project workspace is unavailable.');return this.workspace.thumbnail(params.id,{wait:params.async!==true});}
    if(method==='workspace.inspect'){check(this.workspace,'UnsupportedCapability','Project workspace is unavailable.');return this.workspace.view();}
    if(method==='workspace.action'){check(this.workspace,'UnsupportedCapability','Project workspace is unavailable.');return this.workspace.action(params);}

    if(this.workspace&&!this.workspace.activeId&&(method==='cad.invoke'&&params.effectClass!=='ReadOnly'||method.startsWith('native.')&&!['native.inspect','native.refresh'].includes(method)||['lab.run','lab.apply'].includes(method)))check(false,'NoActivePart','Create or open a part/assembly in Project before modeling.');
    if(method==='proof.build'&&this.doc?.commands?.running&&['query','sketch-diagnostics','sketch-preview'].includes(this.doc.commands.job.kind))await this.doc.commands.job.promise;
    if(method.startsWith('proof.')){check(this.doc&&!this.ended,'cancelled','Open a live study first.');const name=method.slice(6);check(['catalog','status','result','build','cancel','pick','export','preflight'].includes(name),'unsupportedCapability','Unknown proof operation.');const reads=['catalog','status','result'];if(reads.includes(name))return this.doc.proof[name]();const id=params.operationId,key=JSON.stringify({method,params});check(typeof id==='string'&&/^[a-zA-Z0-9_-]{8,100}$/.test(id),'invalidRequest','Use a unique bounded operation identity.');const old=this.receipts.get(id);if(old){check(old.key===key,'invalidRequest','Operation identity reused.');if(old.error)fail(old.error.code,old.error.message);return structuredClone(old.result);}try{const result=await this.doc.proof[name](params);this.receipts.set(id,{key,result:structuredClone(result)});return result;}catch(e){this.receipts.set(id,{key,error:{code:e.code??'operationFailed',message:e.message}});throw e;}}
    if(['cad.catalog','cad.context','cad.status','cad.invoke','cad.grant','cad.revoke','cad.cancel'].includes(method)){check(this.doc&&!this.ended,'cancelled','Open a live study first.');return this.handle(method,params);}
    check(['initialize', ...manifest.capabilities, 'document.inspect', 'document.edit', 'document.buffer','lab.run','lab.inspect','lab.cancel','lab.apply','lab.fixture','native.inspect','native.convert','native.graph','native.snapshot','native.publish','native.restore','native.refresh','native.attach','native.adopt','native.recover','native.removeVersion','ui.layout.get','ui.layout.save','ui.visibility.get','ui.visibility.save'].includes(method),
      'unsupportedCapability', 'This build does not implement that operation.');
    // Buffer reports have their own monotonic client sequence; typing must not exhaust mutation receipts.
    const mutation = !['initialize','project.detect','project.status','document.inspect','document.buffer','lab.inspect','lab.fixture','native.inspect','native.refresh','ui.layout.get','ui.visibility.get'].includes(method);
    const key = JSON.stringify({method, params}), id = params.operationId;
    if (mutation) {
      check(typeof id === 'string' && /^[a-zA-Z0-9_-]{8,100}$/.test(id), 'invalidRequest', 'A unique operationId is required.');
      const previous = this.receipts.get(id);
      if (previous) {
        check(previous.key === key, 'invalidRequest', 'Operation identity reused with different input.');
        if (previous.error) fail(previous.error.code, previous.error.message);
        return structuredClone(previous.result);
      }

    }
    try {
      const result = await this.handle(method, params);
      if (mutation) this.receipts.set(id, {key, result:structuredClone(result)});
      return result;
    } catch (error) {
      if (error.code === 'AX_PROJECT_0004') error.code = 'projectBusy';
      if (mutation) this.receipts.set(id, {key, error:{code:error.code ?? 'operationFailed', message:error.message}});
      throw error;
    }
  }
  async detect(path) {
    path = await authorized(this.root, path);
    if ((await lstat(path)).isDirectory()) path = join(path, FILENAME);
    const doc = await readDocument(path);
    return {path, projectId:doc.documentId, name:doc.metadata.name, projectRevision:doc.revision,
      formatId:doc.formatId, formatVersion:doc.formatVersion};
  }
  async handle(method, p) {
    if (method === 'initialize') {
      check(!this.root && !this.ended && /^0\.1\.\d+$/.test(p.platformVersion), 'incompatibleVersion', 'Engineer requires Platform API 0.1 and one initialization.');
      const info = await lstat(p.authorizedRoot);
      check(info.isDirectory() && !info.isSymbolicLink(), 'permissionDenied', 'Authorize an ordinary project root.');
      if (p.platformOrigin) {
        const u = new URL(p.platformOrigin);
        check(u.origin === p.platformOrigin && u.protocol === 'http:' && u.hostname === '127.0.0.1', 'permissionDenied', 'Invalid host origin.');
      }
      this.root = await realpath(p.authorizedRoot); this.embeddingOrigin = p.platformOrigin;
      if(p.services?.ai&&process.send)this.sharedAi=new SharedAiProvider({sessionId:this.sessionId,state:p.services.ai});
      if(p.services?.github&&process.send)this.sharedGitHub=new SharedGitHubClient({sessionId:this.sessionId,account:p.services.github});
      return {protocolVersion:1, productId:manifest.productId, productVersion:manifest.productVersion, capabilities:manifest.capabilities};
    }
    check(this.root && !this.ended, 'cancelled', 'Initialize a live session first.');
    if (method === 'project.detect') return this.detect(p.path);
    if (method === 'project.demos') {
      check(!this.doc&&Array.isArray(p.demoIds)&&p.demoIds.length>0&&p.demoIds.length<=this.demoCatalog.length&&new Set(p.demoIds).size===p.demoIds.length&&p.demoIds.every(id=>this.demoCatalog.some(d=>d.id===id)),'invalidRequest','Choose the declared version-owned demos.');
      const destination=await authorized(this.root,p.destination);
      check((await readdir(destination)).length===0,'projectBusy','Demos require a fresh empty destination.');
      const projects=[];let nativePaths;if(p.demoIds.some(id=>id.startsWith('e0-m4-')||id==='e0-m5-review')){const docs=await nativeDemo();nativePaths={};for(const [id,key,folderName]of [['e0-m4-source','source','E0-M4-Source'],['e0-m4-native','consumer','E0-M4-Native']]){const folder=join(destination,folderName);await mkdir(folder);const path=join(folder,FILENAME);await atomicJson(path,docs[key]);nativePaths[id]=path;}if(p.demoIds.includes('e0-m5-review')){const folder=join(destination,'E0-M5-Review');await mkdir(folder);const path=join(folder,FILENAME);await atomicJson(path,await reviewDemo(docs.consumer));nativePaths['e0-m5-review']=path;}}
      for(const demoId of p.demoIds){
        if([PLANNING_DRAWING_DEMO.id,PRODUCTION_DRAWING_DEMO.id,ANNOTATED_DRAWING_DEMO.id,DRAWING_WORKSPACE_DEMO.id,ACCEPTANCE_WORKSPACE_DEMO.id,ANALYSIS_WORKSPACE_DEMO.id,VERSION_WORKSPACE_DEMO.id,WORKSPACE_DEMO.id,MATE_WORKSPACE_DEMO.id,MOTION_WORKSPACE_DEMO.id].includes(demoId)){const folder=join(destination,demoId===PLANNING_DRAWING_DEMO.id?'E5-M4-Project-D':demoId===PRODUCTION_DRAWING_DEMO.id?'E5-M3-Production-Drawings':demoId===ANNOTATED_DRAWING_DEMO.id?'E5-M2-Sections-Annotations':demoId===DRAWING_WORKSPACE_DEMO.id?'E5-M1-Drawing-Sheets':demoId===ACCEPTANCE_WORKSPACE_DEMO.id?'E4-M6-Bracket-Assembly':demoId===ANALYSIS_WORKSPACE_DEMO.id?'E4-M5-Assembly-Analysis':demoId===VERSION_WORKSPACE_DEMO.id?'E4-M4-Versioned-Assembly':demoId===MOTION_WORKSPACE_DEMO.id?'E4-M3-Mates-Motion':demoId===MATE_WORKSPACE_DEMO.id?'E4-M2-Spatial-Mates':'E4-M1-Project-Workspace');await mkdir(folder);await mkdir(join(folder,'Parts'));const demo=await(demoId===PLANNING_DRAWING_DEMO.id?workspacePlanningDrawingDemo():demoId===PRODUCTION_DRAWING_DEMO.id?workspaceProductionDrawingDemo():demoId===ANNOTATED_DRAWING_DEMO.id?workspaceAnnotatedDrawingDemo():demoId===DRAWING_WORKSPACE_DEMO.id?workspaceDrawingDemo():demoId===ACCEPTANCE_WORKSPACE_DEMO.id?workspaceAcceptanceDemo():demoId===ANALYSIS_WORKSPACE_DEMO.id?workspaceAnalysisDemo():demoId===VERSION_WORKSPACE_DEMO.id?workspaceVersionDemo():demoId===MOTION_WORKSPACE_DEMO.id?workspaceMotionDemo():demoId===MATE_WORKSPACE_DEMO.id?workspaceMateDemo():workspaceDemo()),path=join(folder,FILENAME);for(const [name,value]of demo.documents)await atomicJson(join(folder,name),value);await atomicJson(path,demo.anchor);await atomicJson(join(folder,'.engineer-project.json'),demo.index);await atomicJson(join(folder,'.engineer-ui.json'),demo.layout);projects.push({demoId,path,...await this.detect(path)});continue;}
        if(demoId===COMPONENT_DEMO.id){const folder=join(destination,'E4-M1-Shared-Components');await mkdir(folder);const path=join(folder,FILENAME),value=await componentDemo();await runWorker('native-verify',{document:value});await atomicJson(path,value);projects.push({demoId,path,...await this.detect(path)});continue;}
        if(demoId===PRODUCTION_DEMO.id){const folder=join(destination,'E3-M6-Production-Part');await mkdir(folder);const path=join(folder,FILENAME),value=await productionDemo();await runWorker('native-verify',{document:value});await atomicJson(path,value);projects.push({demoId,path,...await this.detect(path)});continue;}
        if(demoId===STEP_DEMO.id){const folder=join(destination,'E3-M5-STEP-Interoperability');await mkdir(folder);const path=join(folder,FILENAME),value=await stepDemo();await runWorker('native-verify',{document:value});await atomicJson(path,value);projects.push({demoId,path,...await this.detect(path)});continue;}
        if(demoId===DEPENDENCY_DEMO.id){const folder=join(destination,'E3-M4-Dependency-Workbench');await mkdir(folder);const path=join(folder,FILENAME),value=await dependencyDemo();await runWorker('native-verify',{document:value});await atomicJson(path,value);projects.push({demoId,path,...await this.detect(path)});continue;}
        if(demoId===FINISHING_DEMO.id){const folder=join(destination,'E3-M3-Finishing-Bracket');await mkdir(folder);const path=join(folder,FILENAME),value=await finishingDemo();await runWorker('native-verify',{document:value});await atomicJson(path,value);projects.push({demoId,path,...await this.detect(path)});continue;}
        if(demoId===FEATURE_CONSTRUCTION_DEMO.id){
          const folder=join(destination,'E3-M2-Feature-Construction');await mkdir(folder);
          const path=join(folder,FILENAME),value=featureConstructionDemo();
          await runWorker('native-verify',{document:value});await atomicJson(path,value);
          projects.push({demoId,path,...await this.detect(path)});continue;
        }
        if(demoId===E3_FEATURE_DEMO.id){
          const folder=join(destination,'E3-M2-Shaft-and-Flange');await mkdir(folder);
          const path=join(folder,FILENAME),value=featureOperationsDemo();
          await runWorker('native-verify',{document:value});await atomicJson(path,value);
          projects.push({demoId,path,...await this.detect(path)});continue;
        }
        if(demoId===E3_SKETCH_DEMO.id){
          const folder=join(destination,'E3-M1-Extended-Sketches');await mkdir(folder);
          const path=join(folder,FILENAME),value=extendedSketchDemo();
          await runWorker('native-verify',{document:value});await atomicJson(path,value);
          projects.push({demoId,path,...await this.detect(path)});continue;
        }
        if(['e2-m4-drawing-reconstruction','e5-m5-project-e'].includes(demoId)){
          const moderate=demoId==='e5-m5-project-e';
          const folder=join(destination,moderate?'E5-M5-Project-E':'E2-M4-Drawing-Reconstruction');await mkdir(folder);
          const path=join(folder,FILENAME);await atomicJson(path,upgrade(blank(moderate?'E5.M5 Project E — Drawing to Model':'E2.M4 Drawing Reconstruction')));
          projects.push({demoId,path,...await this.detect(path)});continue;
        }
        if(demoId==='e2-m3-drawing-proposal'){const folder=join(destination,'E2-M3-Drawing-Proposal');await mkdir(folder);const path=join(folder,FILENAME),value=await extrusionDemo(),proof=(await runWorker('native-verify',{document:value})).result;value.native.versions.push(createVersion(value,proof));await atomicJson(path,value);projects.push({demoId,path,...await this.detect(path)});continue;}if(demoId==='e1-m4-parameters'){const folder=join(destination,'E1-M4-Equations-Sketch-Workbench');await mkdir(folder);const path=join(folder,FILENAME),value=await parameterDemo(),proof=(await runWorker('native-verify',{document:value})).result;value.native.versions.push(createVersion(value,proof));await atomicJson(path,value);await atomicJson(join(folder,'.engineer-visibility.json'),{schemaVersion:1,documentId:value.documentId,revision:0,entries:['sketch-on-top','sketch-on-right','sketch-relations-practice'].map(id=>({id,state:'hide'}))});projects.push({demoId,path,...await this.detect(path)});continue;}if(demoId==='e1-m3-sketch'){const folder=join(destination,'E1-M3-Parametric-Sketches');await mkdir(folder);const path=join(folder,FILENAME),value=await parametricDemo(),proof=(await runWorker('native-verify',{document:value})).result;value.native.versions.push(createVersion(value,proof));await atomicJson(path,value);projects.push({demoId,path,...await this.detect(path)});continue;}if(demoId==='e1-m2-sketch'){const folder=join(destination,'E1-M2-Sketches');await mkdir(folder);const path=join(folder,FILENAME),value=sketchDemo(),proof=(await runWorker('native-verify',{document:value})).result;value.native.versions.push(createVersion(value,proof));await atomicJson(path,value);projects.push({demoId,path,...await this.detect(path)});continue;}if(['e0-m7-integrated','e1-m1-workbench'].includes(demoId)){const workbench=demoId==='e1-m1-workbench',folder=join(destination,workbench?'E1-M1-Workbench':'E0-M7-Integrated');await mkdir(folder);const path=join(folder,FILENAME),value=integratedDemo();if(workbench)value.metadata.name='E1.M1 Model Workbench';const proof=(await runWorker('native-verify',{document:value})).result,version=createVersion(value,proof);value.native.versions.push(version);value.native.graph.drawings.push({id:'drawing-history',revision:0,sheets:[{id:'sheet-history',size:'A4',views:[{id:'view-history',model:{documentId:value.documentId,definitionId:value.native.graph.primaryDefinitionId,versionId:version.id}}],notes:[{id:'note-history',viewId:'view-history',text:'Initial integrated width40/depth10; retained immutable source.'}]}]});await atomicJson(path,value);projects.push({demoId,path,...await this.detect(path)});continue;}if(demoId==='e0-m6-drawing-gpu'){const folder=join(destination,'E0-M6-Drawing-GPU');await mkdir(folder);const path=join(folder,FILENAME);await atomicJson(path,proofDemo());projects.push({demoId,path,...await this.detect(path)});continue;}if(nativePaths?.[demoId]){projects.push({demoId,path:nativePaths[demoId],...await this.detect(nativePaths[demoId])});continue;}const spatial=demoId==='e0-m3-mates',folder=join(destination,spatial?'E0-M3-Spatial-Lab':'E0-M2-Geometry-Lab');await mkdir(folder);
        const value=spatial?{...blank('E0.M3 Spatial Mate Lab'),provisional:'E0.M3',assembly:assemblyFixture('coaxial')}:{...blank('E0.M2 Geometry & Sketch Lab'),provisional:'E0.M2',experiment:{profile:'E0.M2-probe-v0',kernel:KERNEL,spec:recipe()}};
        const path=join(folder,FILENAME);await atomicJson(path,value);projects.push({demoId,path,...await this.detect(path)});}
      return {productVersion:manifest.productVersion,projects};
    }
    if (method === 'project.create' || method === 'project.open') {
      check(!this.doc, 'projectBusy', 'A document is already open.');
      const create = method === 'project.create', detected = create ? null : await this.detect(p.path);
      const folder = create ? await authorized(this.root, p.path) : dirname(detected.path);
      check((await lstat(folder)).isDirectory(), 'invalidRequest', 'Choose a project folder.');
      const initial = create ? blank(p.name) : null;
      if (create) check((await readdir(folder)).length === 0, 'projectBusy', 'Create requires an empty folder.');
      try {
        this.release = await acquireLease(folder, this.sessionId);
        if (create) check((await readdir(folder)).every(n => n === '.axiom-platform-session.lock'), 'projectBusy', 'Project folder changed during creation.');
        const path = create ? join(folder, FILENAME) : detected.path;
        const state=create?{value:initial}:await readState(path),value=state.value;
        this.doc=await this.loadWorkingDocument(path,{state});
        this.bindDocumentServices({doc:this.doc});
        if(this.projectContainers){this.workspace=new ProjectWorkspace(this,this.doc,folder);await this.workspace.initialize({empty:create});}
        this.runtime = await this.start({adapter:this, embeddingOrigin:this.embeddingOrigin});
        check(!this.ended, 'cancelled', 'Session closed before document creation completed.');
        if(create){await atomicJson(path,value);if(this.workspace)await this.workspace.catalog.commit(structuredClone(this.workspace.catalog.value));}
        return {path,status:this.workspace?.status()??this.doc.status(),editorUrl:this.runtime.url};
      } catch (error) { await this.cleanup(); throw error; }
    }
    check(this.doc, 'invalidRequest', 'Open a document first.');
    if(method==='ui.visibility.get')return readVisibility(this.doc);
    if(method==='ui.visibility.save')return saveVisibility(this.doc,p);
    if(method==='ui.layout.get')return readLayout(this.workspace?.anchor??this.doc);
    if(method==='ui.layout.save')return saveLayout(this.workspace?.anchor??this.doc,p);
    if (method === 'project.status') return {status:this.workspace?.status()??this.doc.status()};
    if (method === 'document.inspect') return this.doc.view();
    if (method === 'document.buffer') return this.doc.reportBuffer(p);
    if (method === 'document.edit') return this.doc.edit(p);
    if(method==='cad.catalog')return this.doc.commands.catalog();
    if(method==='cad.context')return this.doc.commands.context();
    if(method==='cad.status'){check(p.jobId===undefined||typeof p.jobId==='string'&&p.jobId.length<=96,'invalidRequest','Invalid job identity.');return this.doc.commands.status(undefined,p.jobId);}
    if(method==='cad.invoke')return this.doc.commands.invoke(p);
    if(method==='cad.grant')return this.doc.commands.grant();
    if(method==='cad.revoke')return this.doc.commands.revoke();
    if(method==='cad.cancel')return this.doc.commands.cancelJob(p.jobId);
    if (method === 'lab.inspect') return this.doc.lab.view();
    if (method === 'lab.fixture') return {assembly:assemblyFixture(p.fixture)};
    if (method === 'lab.run') return this.doc.lab.start(p);
    if (method === 'lab.cancel') return this.doc.lab.cancel();
    if (method === 'lab.apply') return this.doc.lab.apply(p);
    if(method==='native.inspect')return this.doc.native.inspect();
    if(method==='native.convert')return this.doc.native.convert(p);
    if(method==='native.graph')return this.doc.native.editGraph(p);
    if(method==='native.snapshot')return this.doc.native.snapshot(p);
    if(method==='native.publish')return this.doc.native.publish(p);
    if(method==='native.restore')return this.doc.native.restore(p);
    if(method==='native.refresh')return this.doc.native.refresh();
    if(method==='native.attach')return this.doc.native.attach(p);
    if(method==='native.adopt')return this.doc.native.adopt(p);
    if(method==='native.recover')return this.doc.native.recover(p);
    if(method==='native.removeVersion')fail('ReferencedVersion','Immutable versions are append-only; deletion/garbage collection is unsupported.');
    if (method === 'project.save'&&this.workspace)return this.workspace.saveAll(p.expectedRevision);
    if (method === 'project.save') {if(this.doc.recovery?.state==='Committed'&&this.doc.recovery.operationId===p.operationId&&p.expectedRevision===this.doc.value.revision)return {status:this.doc.status(),receiptConfirmed:true};return this.doc.save(p.expectedRevision,p.operationId);}
    if (method === 'project.close') {
      if(this.workspace)this.workspace.expect(p.expectedRevision);else this.doc.expect(p.expectedRevision,{allowRecovery:p.decision!=='save'});
      check(['save','discard','cancel'].includes(p.decision), 'invalidRequest', 'Choose Save, Discard or Cancel.');
      if (p.decision === 'cancel') return {closed:false, cancelled:true, status:this.workspace?.status()??this.doc.status()};
      if (p.decision === 'save'){if(this.workspace)await this.workspace.saveAll(p.expectedRevision);else await this.doc.save(p.expectedRevision);}
      const status=this.workspace?.status()??this.doc.status();this.closedProjectId=status.projectId;
      this.ended = true;
      // HTTP close schedules cleanup after its response has been sent.
      if (!this.httpClosing) await this.cleanup();
      return {closed:true, status};
    }
  }
  async authorizedPath(path){return authorized(this.root,path);}
  async loadWorkingDocument(path,{state,stateRoot,partId,readOnly=false}={}){state??=await readState(path);const doc=new Document(path,state.value,{authorize:path=>authorized(this.root,path),diskHash:state.diskHash,recovery:state.recovery});if(stateRoot)doc.stateRoot=stateRoot;doc.readOnly=readOnly;doc.versionHistory=new VersionHistory(doc);doc.native=new NativeSession(doc,this.root);doc.lab=new LabSession(doc);doc.proof=new ProofSession(doc,this.root);doc.commands=new CommandSession(doc,{sessionId:partId?this.sessionId+':'+partId:this.sessionId,root:this.root});if(!readOnly)await doc.commands.load();return doc;}
  bindDocumentServices(session){this.doc=session.doc;session.assistant??=new CadAssistant(this);session.github??=new CadGitHub(this);this.assistant=session.assistant;this.github=session.github;}
  async closeWorkingDocument(doc){doc.closed=true;await doc.proof?.close();await doc.commands?.close();await doc.lab?.close();}
  async cleanup() {
    if(this.workspace){const workspace=this.workspace;this.workspace=null;await workspace.shutdown();this.doc=workspace.anchor;}
    this.assistant?.close();
    if (this.doc) this.doc.closed = true;
    await this.doc?.proof?.close();
    await this.doc?.commands?.close();
    await this.doc?.lab?.close();
    const runtime = this.runtime; this.runtime = null;
    try { await runtime?.close(); } finally { const release = this.release; this.release = null; await release?.(); this.doc = null; }
  }
  async shutdown() { this.ended = true; this.sharedAi?.close(); this.sharedGitHub?.close(); if (this.doc) this.doc.closed = true; return this.enqueue(() => this.cleanup()); }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  check(process.send, 'permissionDenied', 'Use Platform or the direct CLI to launch Engineer.');
  const adapter = new EngineerAdapter();
  process.on('message', async message => {
    if(message?.kind==='service.ai'){adapter.sharedAi?.receive(message);return;}
    if(message?.kind==='service.account'){adapter.sharedGitHub?.receive(message);return;}
    if(message?.kind==='service.reply'){
      if(adapter.sharedAi?.pending.has(message.requestId))adapter.sharedAi.receive(message);
      else adapter.sharedGitHub?.receive(message);
      return;
    }
    try { const result = await adapter.request(message); process.send?.({...message, params:undefined, ok:true, result}); }
    catch (error) { process.send?.({...message, params:undefined, ok:false, error:{code:error.code ?? 'operationFailed', message:error.message}}); }
  });
  process.on('disconnect', () => void adapter.shutdown().finally(() => process.exit(0)));
}
