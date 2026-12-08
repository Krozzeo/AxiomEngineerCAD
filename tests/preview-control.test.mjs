import test from 'node:test';
import assert from 'node:assert/strict';
import {previewControlJSON} from '../app/preview-control.mjs';
test('stalled preview status body is aborted and a fresh read can complete cancellation',async()=>{
 let calls=0,firstSignal;
 const request=async(url,options)=>{assert.equal(url,'/v1/proof/status');assert.equal(options.method,'GET');if(++calls===1){firstSignal=options.signal;return {ok:true,json:()=>new Promise(()=>{})};}return {ok:true,json:async()=>({job:{state:'completed'}})};};
 const result=await previewControlJSON('/v1/proof/status',{method:'GET'},{request,timeoutMs:10});assert.equal(calls,2);assert.equal(firstSignal.aborted,true);assert.equal(result.value.job.state,'completed');
});
test('unavailable control status fails after its bounded reads; HTTP/application failures are not retried',async()=>{
 let calls=0;await assert.rejects(previewControlJSON('/v1/proof/status',{method:'GET'},{request:async()=>{calls++;return new Promise(()=>{});},timeoutMs:10}),/Preview status timed out/);assert.equal(calls,2);
 calls=0;const result=await previewControlJSON('/v1/proof/status',{method:'GET'},{request:async()=>{calls++;return {ok:false,json:async()=>({code:'PermissionDenied'})};},timeoutMs:10});assert.equal(result.response.ok,false);assert.equal(calls,1);
});
