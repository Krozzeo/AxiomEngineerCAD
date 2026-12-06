import {randomUUID} from 'node:crypto';
import {check} from '../document.mjs';
// A UI presentation/capture is leased to one document, proposal and revision.
export class AssistantVisual {
 constructor(assistant){this.assistant=assistant;this.pending=null;}
 async request({panel='model',width=960,height=640,presentOnly=false,proposal=null,print=null,signal}){
  check(!this.pending,'projectBusy','Another visual request is pending.');
  const a=this.assistant;check(a.currentTask?.share,'PermissionDenied','CAD context sharing is required for editor captures.');
  check(['application','model','drawing','inspector','manager','parameters','api'].includes(panel)&&Number.isInteger(width)&&width>=240&&width<=1920&&Number.isInteger(height)&&height>=180&&height<=1440,'InvalidInput','Choose a supported panel and image size (240–1920 × 180–1440).');
  check(!signal?.aborted,'Cancelled','Assistant cancelled.');
  const request={id:randomUUID(),documentId:a.doc.value.documentId,documentRevision:a.doc.value.revision,proposalId:proposal?.id??null,proposalRevision:proposal?.revision??null,panel,width,height,presentOnly,...(print?{...print,printPage:true}:{})};
  return new Promise((resolve,reject)=>{const finish=(error,value)=>{clearTimeout(timer);signal?.removeEventListener('abort',abort);if(this.pending?.request.id===request.id)this.pending=null;error?reject(error):resolve(value);},abort=()=>finish(Object.assign(Error('Assistant cancelled.'),{code:'Cancelled'})),timer=setTimeout(()=>finish(Object.assign(Error('Open the editor to present and capture the current branch.'),{code:'OperationFailed'})),30000);signal?.addEventListener('abort',abort,{once:true});this.pending={request,finish};});
 }
 submit(input){const pending=this.pending;check(pending&&input.id===pending.request.id,'RevisionConflict','This visual request was replaced.');const r=pending.request,a=this.assistant,p=r.proposalId&&a.commands.proposals.get(r.proposalId);check(a.doc.value.documentId===r.documentId&&a.doc.value.revision===r.documentRevision&&(!r.proposalId||p?.revision===r.proposalRevision),'RevisionConflict','The captured branch changed.');
  if(input.error){pending.finish(Object.assign(Error(String(input.error).slice(0,600)),{code:'OperationFailed'}));return {accepted:true};}
  if(r.presentOnly){pending.finish(null,{presented:true});return {accepted:true};}
  check(typeof input.base64==='string'&&input.base64.length<=1048576&&/^[A-Za-z0-9+/]+={0,2}$/.test(input.base64)&&Buffer.from(input.base64,'base64').subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])),'InvalidInput','Return a bounded PNG image.');
  if(r.printPage)check(input.pdfHash===r.pdfHash&&input.sheetId===r.sheetId&&input.pageNumber===r.pageNumber,'RevisionConflict','Captured PDF evidence does not match the requested sheet and revision.');
  pending.finish(null,{panel:r.panel,width:r.width,height:r.height,proposalId:r.proposalId,proposalRevision:r.proposalRevision,base64:input.base64,method:r.printPage?'Exported PDF page':'Editor DOM and canvas rasterization',...(r.printPage?{pdfHash:r.pdfHash,sheetId:r.sheetId,pageNumber:r.pageNumber,regionMm:r.regionMm}: {})});return {accepted:true};
 }
}
