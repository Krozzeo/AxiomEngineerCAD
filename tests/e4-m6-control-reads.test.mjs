import test from 'node:test';
import assert from 'node:assert/strict';
test('fresh preview control status is independent of a held background poll; document reads still share work',async()=>{
 const original={window:globalThis.window,fetch:globalThis.fetch,sessionStorage:globalThis.sessionStorage};let releaseStatus,releaseDocument;
 try{
  globalThis.window=Object.assign(new EventTarget(),{engineerWorkspace:{contextId:'scope',activeDocumentId:'document'}});globalThis.sessionStorage={getItem:()=> 'local-test'};
  const heldStatus=new Promise(resolve=>releaseStatus=resolve),heldDocument=new Promise(resolve=>releaseDocument=resolve);let statuses=0,documents=0;
  globalThis.fetch=async url=>{if(url.endsWith('proof/status')){const n=++statuses;if(n===1)await heldStatus;return {ok:true,json:async()=>({job:{id:'preview',state:n===1?'running':'completed'}})};}assert.ok(url.endsWith('document'));documents++;await heldDocument;return {ok:true,json:async()=>({document:{revision:7}})};};
  const {api}=await import('../app/cad-commands.mjs?isolated-control-reads');const old=api('proof/status');let deadline;
  try{const fresh=await Promise.race([api('proof/status'),new Promise((_,reject)=>deadline=setTimeout(()=>reject(Error('Cancellation status was blocked by the unrelated poll.')),200))]);assert.equal(fresh.job.state,'completed');assert.equal(statuses,2);}finally{clearTimeout(deadline);releaseStatus();}assert.equal((await old).job.state,'running');
  const reads=[api('document'),api('document'),api('document')];assert.equal(documents,1);releaseDocument();assert.deepEqual((await Promise.all(reads)).map(v=>v.document.revision),[7,7,7]);
 }finally{releaseStatus?.();releaseDocument?.();for(const [key,value]of Object.entries(original)){if(value===undefined)delete globalThis[key];else globalThis[key]=value;}}
});
