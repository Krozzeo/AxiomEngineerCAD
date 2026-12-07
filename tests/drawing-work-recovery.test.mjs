import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, rm, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createWorkerResultDirectory,packageWorkerResult,receiveWorkerResult,releaseWorkerResultDirectory} from '../src/lab/worker-result.mjs';
import {drawingWorkCheckpoints} from '../src/drawing/work-checkpoints.mjs';
import {hash} from '../src/native/schema.mjs';
import {restoreProposalObjects,storeProposalObjects} from '../src/commands/proposal-objects.mjs';
import {composeDrawing} from '../src/drawing/compose.mjs';
import {WorkbenchWorker} from '../src/lab/workbench-worker.mjs';
import {workspacePlanningDrawingDemo} from '../src/workspace/planning-demo.mjs';

test('exact multi-page proof survives the old transport limit and supports one-page presentation',async t=>{
  const demo=await workspacePlanningDrawingDemo();
  const {document}=await composeDrawing(demo.documents[0][1],{drawingId:'large-drawing'});
  const seed=document.native.graph.drawings[0],sheet=seed.sheets[0],pageCount=36;
  document.native.graph.drawings=Array.from({length:pageCount},(_,i)=>{
    const ids=new Map([sheet,...sheet.views,...sheet.features].map(entity=>[entity.id,entity.id+'-'+i]));
    const next=JSON.parse(JSON.stringify(sheet),(_key,value)=>typeof value==='string'&&ids.has(value)?ids.get(value):value);
    return {...seed,id:'load-'+i,sheets:[next]};
  });
  const worker=new WorkbenchWorker();
  t.after(()=>worker.close());
  const {result:scoped}=await worker.run('drawing-proof',{document,drawingId:'load-35'});
  const {result:full,resources}=await worker.run('drawing-proof',{document});
  assert.ok(Buffer.byteLength(JSON.stringify(full))>4*1024*1024);
  assert.ok(resources.resultArtifactBytes>1024*1024,JSON.stringify(resources));
  assert.deepEqual(scoped.drawing.pages,[full.drawing.pages.at(-1)]);
  assert.equal(full.drawing.sheets.length,pageCount);
  assert.equal(full.drawing.printAudit.verifiedPdf,true);
  assert.equal(scoped.drawing.printAudit.verifiedPdf,true);
});

test('large exact worker outputs travel through a verified artifact rather than the message',async()=>{
  const directory=createWorkerResultDirectory();
  try{
    const result={svg:'x'.repeat(5*1024*1024),revision:7};
    const packet=await packageWorkerResult({requestId:'job',ok:true,result},directory);
    assert.equal(packet.result,undefined);
    assert.ok(packet.artifact.bytes>4*1024*1024);
    assert.deepEqual((await receiveWorkerResult(packet,directory)).result,result);
    await writeFile(join(directory,'result.v8'),Buffer.alloc(packet.artifact.bytes));
    await assert.rejects(receiveWorkerResult(packet,directory),{code:'IntegrityError'});
  }finally{await releaseWorkerResultDirectory(directory);}
});

test('drawing work resumes only completed stages for the exact source and inputs',async t=>{
  const root=await mkdtemp(join(tmpdir(),'cad-drawing-work-test-'));
  t.after(()=>rm(root,{recursive:true,force:true}));
  const progress=[],spec={root,kind:'drawing-compose',value:{revision:6},input:{drawingId:'drawing'},progress:s=>progress.push(s)};
  let work=await drawingWorkCheckpoints(spec);
  await work.run('inventory-and-probes',()=>({definitions:new Map([['front',{id:'front'}]])}));
  await assert.rejects(work.run('layout',()=>{throw Error('Interrupted before layout completed.');}),/Interrupted/);
  work=await drawingWorkCheckpoints(spec);
  assert.equal((await work.run('inventory-and-probes',()=>assert.fail('Completed stage was repeated.'))).definitions.get('front').id,'front');
  assert.equal(await work.run('layout',()=>8),8);
  assert.ok(progress.some(stage=>stage.state==='reused'));
  const revised=await drawingWorkCheckpoints({...spec,value:{revision:7}});
  assert.equal(await revised.run('layout',()=>9),9);
});

test('proposal metadata fits the journal while verified source and candidate objects can each exceed 4 MiB',async t=>{
  const root=await mkdtemp(join(tmpdir(),'cad-proposal-objects-test-'));
  t.after(()=>rm(root,{recursive:true,force:true}));
  const base={source:'a'.repeat(5*1024*1024),revision:6};
  const candidate={...base,drawing:{name:'Plan'}},commands=[{name:'cad.drawing.compose.v1'}];
  const record={domain:{profile:'E0.M5-proposal/1',base,candidate,commands,baseHash:hash(base),candidateHash:hash(candidate)}};
  const stored=await storeProposalObjects(root,record);
  assert.ok(Buffer.byteLength(JSON.stringify(stored))<1024);
  const restored=await restoreProposalObjects(root,stored.domain);
  assert.deepEqual(restored.candidate,candidate);
  await writeFile(join(root,'objects',stored.domain.candidateHash.slice(7)+'.json'),'{}');
  await assert.rejects(restoreProposalObjects(root,stored.domain),{code:'IntegrityError'});
});
