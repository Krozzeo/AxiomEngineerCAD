import test from 'node:test';
import assert from 'node:assert/strict';
import {AssistantVisual} from '../src/workbench/assistant-visual.mjs';
import {compactProviderInput} from '../src/workbench/drawing-agent-policy.mjs';
import {CadAssistant} from '../src/workbench/assistant.mjs';
import {emptyReferenceBank} from '../src/workbench/reference-bank.mjs';

test('assistant audits a newly composed sheet and retains it after three stalled correction rounds',async()=>{
  const id='drawing-branch',base={native:{graph:{drawings:[]}}},proposals=new Map();
  const proposal={id,revision:1},commands={proposals},doc={commands,value:{revision:0},status:()=>({busy:false})};
  const providerCalls=[],cadCalls=[];
  const sharedAi={state:{connected:true,epoch:1},async request(_route,{body}){
    providerCalls.push(body);
    const first=providerCalls.length===1;
    return {status:'completed',output:[{type:'function_call',call_id:'call-'+providerCalls.length,
      name:first?'compose_sheet':'api_section',arguments:JSON.stringify(first?{drawingId:'drawing'}:{id:'workflows'})}]};
  }};
  const assistant=new CadAssistant({doc,sharedAi});
  assistant.readReferenceBank=emptyReferenceBank;
  assistant.modelConfig=()=>({model:'scripted',effort:'default',efforts:['default']});
  assistant.accountUsage=async()=>{};
  assistant.invoke=async(_actor,name,inputs)=>{
    cadCalls.push(name);
    if(name==='cad.proposal.create.v1'){proposals.set(id,{id,base,candidate:base,commands:[]});return {id,revision:0};}
    if(name==='cad.drawing.compose.v1'){
      const branch=proposals.get(id);
      branch.candidate={native:{graph:{drawings:[{id:'drawing',profile:'E5.M1-sheets/1',sheets:[{id:'sheet'}]}]}}};
      branch.commands.push({name,inputs});
      return {proposal};
    }
    if(inputs.collection==='pages')return {items:[{pageNumber:1}]};
    return {summary:{blocking:1},items:[{code:'UnclassifiedPlane',severity:'error',message:'A face needs a verified definition.'}]};
  };
  const task={deliverable:'drawing',share:true,revision:0,startUsage:0,requests:0,tools:0,
    history:{requestUsage:[],usage:{},steps:[]}};
  await assistant.run(task,'execute',{},new AbortController().signal);
  assert.equal(providerCalls.length,4);
  assert.match(JSON.stringify(providerCalls[1].input),/A face needs a verified definition/);
  assert.equal(task.history.status,'draft retained');
  assert.ok(proposals.has(id));
  assert.equal(cadCalls.filter(name=>name==='cad.drawing.plan.audit.v1').length,2);
  assert.ok(!cadCalls.some(name=>name==='cad.proposal.cancel.v1'||name==='cad.proposal.validate.v1'));
});

test('stateless request trimming retains the latest capture and required tool call IDs',()=>{
  const older={type:'input_image',image_url:'a'.repeat(240*1024)};
  const current={type:'input_image',image_url:'b'.repeat(240*1024)};
  const olderTool={type:'function_call_output',call_id:'first',output:JSON.stringify({edges:'e'.repeat(200*1024)})};
  const input=[olderTool,{role:'user',content:[older]},{role:'user',content:[current]}];
  const fitted=compactProviderInput(input,'Review this drawing.');
  assert.ok(Buffer.byteLength(JSON.stringify(fitted))<420*1024);
  assert.equal(fitted[0].call_id,'first');
  assert.deepEqual(fitted[2].content,[current]);
  assert.deepEqual(input[1].content,[older]);
  assert.ok(input[0].output.length>200*1024);
});

test('verified alternate drawing fix supersedes a rejected repair and obsolete repairs are skipped on resume',async()=>{
  const id='branch',drawingId='drawing',sheetId='sheet',issueId='overlapping-dimension';
  const base={native:{graph:{drawings:[]}}};
  const branch={id,revision:0,base,candidate:base,commands:[],owner:'assistant'};
  const commands={proposals:new Map([[id,branch]])};
  const repair={drawingId,sheetId,issueIds:[issueId]};
  const tool=(name,args)=>({type:'function_call',name,arguments:JSON.stringify(args),call_id:crypto.randomUUID()});
  const cad=(name,inputs)=>tool('cad_command',{name,inputJson:JSON.stringify(inputs)});
  const final={type:'message',content:[{text:'The sheet is ready.'}]};
  const responses=[tool('compose_sheet',{drawingId}),cad('cad.drawing.repair.v1',repair),
    cad('cad.drawing.sheet.patch.v1',{drawingId}),tool('editor_capture',{panel:'application'}),final,final];
  const sharedAi={state:{connected:true,epoch:1},async request(){
    assert.ok(responses.length,'unexpected model request');
    return {status:'completed',output:[responses.shift()]};
  }};
  const assistant=new CadAssistant({doc:{commands,value:{revision:0},status:()=>({busy:false})},sharedAi});
  assistant.readReferenceBank=emptyReferenceBank;
  assistant.modelConfig=()=>({model:'scripted',effort:'default',efforts:['default']});
  assistant.accountUsage=async()=>{};
  assistant.saveHistory=async()=>{};
  assistant.visual.request=async args=>{
    if(args.panel==='application')throw new Error('Panel capture DOM exceeds limit');
    return {panel:'drawing',base64:'proof'};
  };
  let repairCalls=0,validations=0;
  assistant.invoke=async(_actor,name,inputs)=>{
    if(name==='cad.proposal.create.v1')return {id,revision:0};
    if(name==='cad.drawing.repair.v1'){
      repairCalls++;
      throw Object.assign(new Error('No safe local repair on existing views.'),{code:'NeedsClarification'});
    }
    if(name==='cad.drawing.compose.v1'||name==='cad.drawing.sheet.patch.v1'){
      branch.revision++;
      branch.candidate={native:{graph:{drawings:[{id:drawingId,profile:'E5.M1-sheets/1',sheets:[{id:sheetId,revision:branch.revision}]}]}}};
      branch.commands.push({name,inputs});
      return {proposal:{id,revision:branch.revision}};
    }
    if(name==='cad.proposal.validate.v1'){validations++;return {proposal:{id,revision:branch.revision}};}
    assert.equal(name,'cad.drawing.plan.audit.v1');
    return inputs.collection==='pages'?{items:[{pageNumber:1}]}:{
      summary:{blocking:0},pdfHash:'print-'+branch.revision,
      items:branch.revision===1?[{issueId,severity:'warning',message:'Overlap'}]:[]
    };
  };
  const makeTask=extra=>({deliverable:'drawing',visual:true,share:true,revision:0,startUsage:0,requests:0,tools:0,
    history:{requestUsage:[],usage:{},steps:[]},...extra});
  const task=makeTask();
  await assistant.run(task,'execute',{},new AbortController().signal);
  assert.equal(task.history.status,'completed');
  assert.equal(assistant.proposal,id);
  assert.equal(task.history.drawingRetry,undefined);
  assert.equal(repairCalls,1);
  assert.equal(validations,1);
  assert.ok(task.history.steps.some(step=>step.tool==='editor_capture'&&step.status==='failed'));

  const resumed=makeTask({proposalId:id,retry:{name:'cad.drawing.repair.v1',inputs:repair}});
  await assistant.run(resumed,'execute',{},new AbortController().signal);
  assert.ok(resumed.history.steps.some(step=>step.tool==='cad.drawing.repair.v1'&&step.status==='skipped'&&step.request===0));
  assert.equal(repairCalls,1);
  assert.equal(validations,2);
});
const setup=()=>{const doc={value:{documentId:'part',revision:2}},assistant={doc,currentTask:{share:true},commands:{proposals:new Map([['branch',{revision:1}]])}};return {assistant,bridge:new AssistantVisual(assistant)};};
test('visual bridge leases presentation to exact branch/revision and rejects stale acknowledgements',async()=>{const {assistant,bridge}=setup(),pending=bridge.request({presentOnly:true,proposal:{id:'branch',revision:1}}),id=bridge.pending.request.id;assert.throws(()=>bridge.submit({id:'old'}),/replaced/);assistant.commands.proposals.get('branch').revision=2;assert.throws(()=>bridge.submit({id}),/changed/);assistant.commands.proposals.get('branch').revision=1;assert.deepEqual(bridge.submit({id}),{accepted:true});assert.deepEqual(await pending,{presented:true});assert.equal(bridge.pending,null);});
test('visual capture requires sharing, bounded dimensions and an actual PNG response',async()=>{const {assistant,bridge}=setup();assistant.currentTask.share=false;await assert.rejects(bridge.request({}),/sharing/);assistant.currentTask.share=true;await assert.rejects(bridge.request({width:9999}),/image size/);const controller=new AbortController(),pending=bridge.request({signal:controller.signal}),id=bridge.pending.request.id;assert.throws(()=>bridge.submit({id,base64:Buffer.from('not a PNG').toString('base64')}),/PNG/);const rejected=assert.rejects(pending,/cancelled/);controller.abort();await rejected;assert.equal(bridge.pending,null);});
test('UI capture failures are explicit and do not resolve as an image',async()=>{const {bridge}=setup(),pending=bridge.request({}),rejected=assert.rejects(pending,/closed/);bridge.submit({id:bridge.pending.request.id,error:'Panel is closed'});await rejected;});
