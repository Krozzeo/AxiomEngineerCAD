import * as cad from 'replicad';
import {initializeKernel} from '../src/lab/kernel.mjs';
import {projectShape} from '../src/drawing/kernel.mjs';
import {workspaceDrawingDemo} from '../src/workspace/drawing-demo.mjs';
import {atomicJson} from 'axiom-platform/files';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {fixture} from './helpers.mjs';
import {FILENAME} from '../src/document.mjs';
import {registry} from '../src/commands/catalog.mjs';
import {hash} from '../src/native/schema.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
import {createVersion} from '../src/native/session.mjs';
import {verifyNative} from '../src/native/verify.mjs';
import {documentFromSnapshot} from '../src/components/snapshot.mjs';
import {previewDrawingView} from '../src/drawing/kernel.mjs';
import {cameraAxes,projectedAxes,viewCamera} from '../app/drawing-projection.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {extrusionDemo} from '../src/extrusion/demo.mjs';
import {command} from '../src/commands/domain.mjs';
import {validate} from '../src/document.mjs';
import {buildProof} from '../src/proof/kernel.mjs';
import {PROFILE} from '../src/drawing/sheets.mjs';
const sheet=(id='sheet-1')=>({id,name:'Sheet 1',format:'A4',widthMm:297,heightMm:210,titleBlock:{visible:true,title:'Plate & bracket',number:'P-1',revision:'A'},projection:'first-angle',views:[]});
const view=(id='front')=>({id,name:id,orientation:id,originMm:[60,100],scale:[1,1],hiddenLines:true,border:false});
const set=(d,s,id='drawing-1')=>command(d,'cad.drawing.sheet.set.v1',{drawingId:id,sheet:s});
test('independent sheets retain ISO format, title block, per-view scale and version snapshots',async()=>{
 const initial=await extrusionDemo(),s=sheet(),d=set(initial,s),next=set(d,{...sheet('sheet-2'),name:'Sheet 2',format:'A0',widthMm:1189,heightMm:841},'drawing-2');validate(next);assert.equal(next.native.graph.drawings.length,2);assert.equal(d.native.graph.drawings.length,1);assert.equal(initial.native.graph.drawings.length,0);assert.equal(next.native.graph.drawings[0].profile,PROFILE);
 const prior=structuredClone(next);set(next,{...s,widthMm:210,heightMm:297});assert.deepEqual(next,prior);
 assert.throws(()=>set(d,{...s,widthMm:280}),/ISO format/);assert.throws(()=>set(d,{...s,views:[{...view(),scale:[0,1]}]}),/scale/);
});
test('exact multi-sheet HLR supports six directions and isometric; PDF has both ISO pages',async()=>{
 const s=sheet();s.views=['front','top','right','back','bottom','left','isometric'].map(view);s.views[1].scale=[2,3];let d=set(await extrusionDemo(),s);d=set(d,{...sheet('sheet-2'),name:'Sheet 2',format:'A3',widthMm:420,heightMm:297},'drawing-2');const proof=await buildProof(d),drawing=proof.drawing;assert.equal(drawing.sheets.length,2);assert.equal(drawing.sheets[0].views.length,7);assert.ok(drawing.sheets[0].views.every(v=>v.visible.length&&v.bounds.every(Number.isFinite)));assert.ok(drawing.sheets[0].views.find(v=>v.orientation==='front').hidden.length);for(const [name,w,h]of [['front',40,10],['top',40,30],['right',30,10],['isometric',70/Math.sqrt(2),90/Math.sqrt(6)]]){const b=drawing.sheets[0].views.find(v=>v.orientation===name).bounds;assert.ok(Math.abs(b[2]-b[0]-w)<1e-6,name+' width');assert.ok(Math.abs(b[3]-b[1]-h)<1e-6,name+' height');}assert.equal(drawing.pages.length,2);assert.match(drawing.svg,/data-drawing-view="front"/);assert.match(drawing.svg,/Plate &amp; bracket/);const pdf=Buffer.from(drawing.pdfBase64,'base64').toString();assert.match(pdf,/\/Count 2/);assert.doesNotMatch(pdf,/\/Subtype \/Image/);assert.equal(drawing.vector.images,0);await mkdir('test-results',{recursive:true});await writeFile('test-results/e5-m1-two-sheets.pdf',Buffer.from(drawing.pdfBase64,'base64'));await writeFile('test-results/e5-m1-two-sheets.json',JSON.stringify({sizes:[[297,210],[420,297]],source:drawing.source}));
});
test('custom views reject invalid camera bases and projected-view cycles',async()=>{
 const d=await extrusionDemo(),s=sheet();s.views=[{...view('custom'),direction:[1,0,0],right:[1,0,0]}];assert.throws(()=>set(d,s),/orthonormal/);s.views=[{...view('front'),parentViewId:'top',projection:'first-angle'},{...view('top'),parentViewId:'front',projection:'first-angle'}];assert.throws(()=>set(d,s),/Cyclic/);
});

test('retained versions own their sheet edits and projection preferences do not rotate saved views',async()=>{
 let d=set(await extrusionDemo(),{...sheet(),views:[view()]});const retained=createVersion(d,await verifyNative(d));d.native.versions.push(retained);const edited=set(d,{...sheet(),name:'Changed',views:[{...view(),scale:[2,1]}]});assert.equal(documentFromSnapshot(retained.content).native.graph.drawings[0].sheets[0].name,'Sheet 1');assert.deepEqual(documentFromSnapshot(retained.content).native.graph.drawings[0].sheets[0].views[0].scale,[1,1]);const next=command(edited,'cad.drawing.settings.set.v1',{projection:'third-angle'});assert.equal(next.native.graph.drawingPreferences.projection,'third-angle');assert.deepEqual(next.native.graph.drawings,edited.native.graph.drawings);validate(next);
});
test('read-only custom HLR preview preserves document and uses the same orthonormal camera basis',async()=>{
 const d=await extrusionDemo(),before=structuredClone(d),axes=cameraAxes(viewCamera({orientation:'isometric'})),v={...view('custom'),...axes};const result=await previewDrawingView(d,v);assert.deepEqual(d,before);assert.ok(result.view.visible.length);assert.equal(result.view.orientation,'custom');const base={orientation:'front'},first=projectedAxes(base,0,-20,'first-angle'),third=projectedAxes(base,0,-20,'third-angle');assert.deepEqual(first.direction.map(n=>n||0),[0,0,1]);assert.deepEqual(third.direction.map(n=>n||0),[0,0,-1]);
});

test('large custom previews use bounded authenticated byte pages and reject stale reuse',async t=>{
 const f=await fixture(t);let document=await extrusionDemo();for(const [i,center]of [[5,5],[35,5],[5,25]].entries())document=command(document,'cad.sketch.entity.add.v1',{sketchId:'sketch-profile',entity:{id:'preview-hole-'+i,type:'circle',construction:false,center,radius:2},unit:'mm'});const path=join(f.folder,FILENAME);await atomicJson(path,document);await f.call('project.open',{path});const session=f.adapter.doc.commands,call=async(name,inputs={},effectClass='ReadOnly')=>{const {effects,...context}=session.context(),tool=registry.get('cad.'+name+'.v1');return session.invoke({...context,operationId:randomUUID(),traceId:randomUUID(),toolName:tool.name,toolVersion:'1',capability:tool.capability,effectClass,inputs});};
 const original=hash(f.adapter.doc.value),r=await call('drawing.view.preview',{view:{...view('custom'),...cameraAxes(viewCamera({orientation:'isometric'}))}});assert.equal(r.receipt.outcome,'accepted');await session.job.promise;assert.equal(session.job.state,'completed',JSON.stringify(session.job.error));assert.doesNotThrow(()=>session.status());const artifact=session.job.result;assert.ok(artifact.bytes>16384);let offset=0,chunks=[];do{const r=await call('drawing.view.read',{jobId:artifact.artifactId,offset,limit:8192});assert.equal(r.receipt.outcome,'completed');const page=r.receipt.result;chunks.push(Buffer.from(page.base64,'base64'));offset=page.nextOffset;}while(offset!==null);const bytes=Buffer.concat(chunks);assert.equal(hash(bytes),artifact.sha256);assert.ok(JSON.parse(bytes).view.visible.length);assert.equal(hash(f.adapter.doc.value),original);await call('metadata.set',{name:'Changed preview source',notes:''},'MainMutation');await session.job.promise;const stale=await call('drawing.view.read',{jobId:artifact.artifactId,offset:0});assert.equal(stale.receipt.outcome,'rejected');assert.equal(stale.receipt.error.code,'ProposalStale');
});

test('current drawing demo retains editable part and assembly sheets without historical scale files',async()=>{
 const demo=await workspaceDrawingDemo();assert.equal(demo.index.name,'E5.M1 Drawing Sheets');assert.ok(demo.documents.every(([p])=>!p.includes('Scale')));for(const path of ['Assembly.engineer.json','Parts/Base.engineer.json']){const document=demo.documents.find(([p])=>p===path)?.[1];assert.ok(document);validate(document);const drawing=(await buildProof(document)).drawing;assert.equal(drawing.profile,PROFILE);assert.equal(drawing.sheets[0].views.length,4);assert.equal(drawing.sheet.widthMm,420);assert.ok(drawing.sheets[0].views.every(v=>v.visible.length));}
});

test('view placement is centered independently of a model far from the absolute origin',async()=>{
 await initializeKernel();const shape=cad.makeBox([900000,0,0],[900040,30,10]);try{const result=projectShape(shape,view());assert.ok(result.projectionOriginMm[0]>899000);assert.ok(Math.abs(result.bounds[0]+result.bounds[2])<1e-8);assert.ok(Math.abs(result.bounds[1]+result.bounds[3])<1e-8);assert.ok(Math.abs(result.bounds[2]-result.bounds[0]-40)<1e-6);assert.ok(result.visible.every(e=>e.points.every(p=>p.every(n=>Math.abs(n)<30))));}finally{shape.delete();}
});
