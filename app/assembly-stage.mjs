import {motionModel,applyAssemblyModel} from './assembly-motion.mjs';
import {editorDocument as document} from './editor-document.mjs';
import {api} from './cad-commands.mjs';
let sequence=0,pending=Promise.resolve(),flushing=null,stagedDocument=null;
export async function stageMotion(input){
 const task=pending.then(async()=>{const previous=!input.targets?await motionModel():null,scene=window.engineerViewport.renderer.scene;const doc=(await api('document')).document;
  const result=await api('workspace/action',{...input,action:'motion-stage',documentId:doc.documentId,
   expectedDocumentRevision:doc.revision,sequence,operationId:crypto.randomUUID()});
  sequence=result.sequence;stagedDocument={id:doc.documentId,revision:doc.revision};window.engineerMotionStaged=true;if(previous)applyAssemblyModel(scene,{...result.motion,sourcePoses:previous.recipe.bodies.map(b=>b.pose)});
  document.getElementById('wb-hint').textContent='Motion session · changes will be confirmed together.';
  window.dispatchEvent(new CustomEvent('engineer-assembly-motion-staged',{detail:result}));return result;
 });pending=task.catch(()=>{});return task;
}
window.engineerFlushMotion=async({present=true}={})=>{
 if(flushing)return flushing;
 flushing=(async()=>{await pending;if(!window.engineerMotionStaged)return;window.engineerMotionFlushing=true;
  try{const doc=(await api('document')).document,result=await api('workspace/action',{action:'motion-commit',documentId:doc.documentId,
   expectedDocumentRevision:doc.revision,sequence,operationId:crypto.randomUUID()});
   sequence=0;stagedDocument=null;window.engineerMotionStaged=false;
   window.dispatchEvent(new CustomEvent('engineer-document-changed',{detail:{...result,assemblyMotion:true}}));
   if(present){const viewport=window.engineerViewport;await viewport.build({reuseCurrent:true});const deadline=Date.now()+30000;
    while(viewport.proof?.revision!==result.document.revision||viewport.proof?.preview||viewport.presentedManifest!==viewport.proof?.manifestId||viewport.requestState.job){
     if(window.engineerWorkspace?.activeDocumentId!==doc.documentId)throw Error('The active assembly changed while confirming motion.');
     if(viewport.renderer.info.state==='failed'||Date.now()>deadline)throw Error('The confirmed assembly presentation is not ready. Rebuild the model before continuing.');
     await new Promise(resolve=>setTimeout(resolve,16));
    }await window.engineerComponents.refresh();}
   window.dispatchEvent(new CustomEvent('engineer-assembly-motion-flushed'));
   return {beforeRevision:doc.revision,afterRevision:result.document.revision};
  }finally{window.engineerMotionFlushing=false;}
 })();try{return await flushing;}finally{flushing=null;}
};
function resetMotion(){sequence=0;stagedDocument=null;window.engineerMotionStaged=false;}
window.addEventListener('engineer-workspace-activated',resetMotion);
// Platform can also save the document. A newer clean revision confirms that
// the backend has committed this staged session; do not reuse its sequence.
window.addEventListener('engineer-document-changed',event=>{const {document:doc,status}=event.detail??{};if(stagedDocument&&doc?.documentId===stagedDocument.id&&doc.revision>stagedDocument.revision&&status?.dirty===false)resetMotion();});
