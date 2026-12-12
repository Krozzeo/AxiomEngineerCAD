import {importNative} from '../native/exchange.mjs';
import {readStep,prepareStepImport,exportStepDocument} from '../step/exchange.mjs';
import {buildOperationPreview} from '../proof/operation-preview.mjs';
import {regenerateExtrusions} from '../extrusion/kernel.mjs';
import {geometryExperiment} from './kernel.mjs';
import {solveParametric} from '../sketch/solver.mjs';
import {runSuite} from './suite.mjs';
import {solveSketch,sketchFixture} from './sketch.mjs';
import {check,validate} from '../document.mjs';
import {hash,PROVENANCE} from '../native/schema.mjs';
import {solveAssembly} from '../assembly/solver.mjs';
import {assemblySuite} from '../assembly/suite.mjs';
import {verifyNative} from '../native/verify.mjs';
import {verifyCommand} from '../commands/worker.mjs';
import {buildProof} from '../proof/kernel.mjs';
import {regenerateIntegration} from '../integration/engine.mjs';
import {captureSelection} from '../workbench/visual-evidence.mjs';
import {resolveSceneSelection,baseDatums} from '../workbench/model.mjs';
import {packageWorkerResult} from './worker-result.mjs';
import {drawingWorkCheckpoints} from '../drawing/work-checkpoints.mjs';
process.on('message',async message=>{
  try{
    let result;
    if(message.kind==='spatial-reconcile')result=await(await import('../assembly/reconcile.mjs')).reconcileAssembly(message.payload.document,message.payload.options);
    else if(message.kind==='thumbnail'){const value=message.payload.document,proof=await buildProof(value,{viewportOnly:!value.native?.graph.drawings.some(d=>d.profile==='E5.M1-sheets/1')});result={svg:(await import('../workspace/thumbnail.mjs')).thumbnailSVG(proof.scene),drawings:proof.drawing?.sheets?.map(sheet=>({id:sheet.drawingId,name:sheet.name,svg:proof.drawing.pages.find(page=>page.sheetId===sheet.id)?.svg}))??[]};}
    else if(['drawing-compose','drawing-repair'].includes(message.kind)){
      const {document:before,input,workRoot}=message.payload;
      const checkpoints=await drawingWorkCheckpoints({root:workRoot,kind:message.kind,value:before,input,
        progress:stage=>process.send?.({requestId:message.requestId,stage})});
      const compose=message.kind==='drawing-compose'?(await import('../drawing/compose.mjs')).composeDrawing:(await import('../drawing/repair.mjs')).repairDrawing;
      const {document:after,plan}=await compose(before,input,checkpoints);
      const verified=await checkpoints.run('validated',()=>verifyCommand({before,after}));
      result={...verified,candidate:verified.candidate??after,plan};
    }
    else if(message.kind==='drawing-sketch-preview')result=await(await import('../drawing/sketch.mjs')).previewPaperSketch(message.payload.document,message.payload.input);
    else if(message.kind==='drawing-audit')result=await(await import('../drawing/quality.mjs')).drawingQualityQuery(message.payload.document,message.payload.input);
    else if(message.kind==='drawing-manufacturing')result=await(await import('../drawing/quality.mjs')).manufacturingQuery(message.payload.document,message.payload.input);
    else if(message.kind==='drawing-compare')result=await(await import('../drawing/compose.mjs')).planDrawingComposition(message.payload.document,message.payload.input);
    else if(message.kind==='drawing-view'){const kernel=await import('../drawing/kernel.mjs'),view=message.payload.section?await kernel.sectionPreviewView(message.payload.document,message.payload.section):message.payload.view;result=await kernel.previewDrawingView(message.payload.document,view);}
    else if(message.kind==='assembly-measure')result=await(await import('../assembly/measure.mjs')).measureAssembly(message.payload.document,message.payload.options);
    else if(message.kind==='assembly-analysis')result=await(await import('../assembly/analysis.mjs')).analyzeAssembly(message.payload.document,message.payload.options);
    else if(message.kind==='step-analyze'){const r=await readStep(message.payload.source,{orientation:message.payload.orientation,missingUnit:message.payload.missingUnit});result={translation:r.report};r.shape.delete();}
    else if(message.kind==='native-import'){const candidate=await importNative(message.payload.before,message.payload.input.text);result={...(await verifyCommand({before:message.payload.before,after:candidate})),candidate};}
    else if(message.kind==='step-import'){const prepared=await prepareStepImport(message.payload.before,message.payload.input);result={...(await verifyCommand({before:message.payload.before,after:prepared.document})),candidate:prepared.document,translation:prepared.translation};}
    else if(message.kind==='step-export')result=await exportStepDocument(message.payload.document,message.payload.input);
    else if(message.kind==='geometry')result=await geometryExperiment(message.payload.spec,{includeStep:!!message.payload.includeStep});
    else if(message.kind==='suite')result=await runSuite();
    else if(message.kind==='sketch')result=await solveSketch(message.payload.primitives??sketchFixture(message.payload.fixture),{drag:message.payload.drag});
    else if(message.kind==='parametric-sketch')result=await solveParametric(message.payload.data,{drag:message.payload.drag});
    else if(message.kind==='assembly')result=solveAssembly(message.payload.assembly,{drag:message.payload.drag});
    else if(message.kind==='assembly-suite')result=assemblySuite();
    else if(message.kind==='spatial-native')result=await(await import('../assembly/native.mjs')).solveNativeAssembly(message.payload.document,message.payload.options);
    else if(message.kind==='native-verify')result=await verifyNative(message.payload.document);
    else if(message.kind==='command-validate')result=await verifyCommand(message.payload);
    else if(message.kind==='drawing-proof'&&message.payload.previewOperation)result=await buildOperationPreview(message.payload);
    else if(message.kind==='drawing-proof')result=await buildProof(message.payload.document,{contextDocument:message.payload.contextDocument,versionId:message.payload.versionId,viewportOnly:message.payload.viewportOnly,drawingId:message.payload.drawingId,rollbackAt:message.payload.rollbackAt,beforeOperation:message.payload.beforeOperation});
    else if(message.kind==='selection-inspect'){validate(message.payload.document);const proof=message.payload.target.kind==='datum'?{scene:{models:[],occurrences:[],datums:baseDatums(message.payload.document)}}:await buildProof(message.payload.document,{viewportOnly:true,rollbackAt:message.payload.rollbackAt});result={...resolveSceneSelection(proof.scene,message.payload.target),source:{documentId:message.payload.document.documentId,revision:message.payload.document.revision,contentHash:hash(message.payload.document),creator:PROVENANCE.creator},authority:message.payload.target.kind==='datum'?'canonical definition reference frame':'exact supported B-Rep role'};if(message.payload.capture)result=captureSelection(proof.scene,result);}
    else if(message.kind==='extrusion-geometry'){result=await regenerateExtrusions(message.payload.document,{featureId:message.payload.featureId});check(!message.payload.requireFace||['ResolvedStable','ResolvedReidentified'].includes(result.reference.state),result.reference.state,'The extrusion end cap is not a uniquely surviving exact face.');}
    else if(message.kind==='integrated-geometry')result=(await regenerateIntegration(message.payload.document)).exact;
    else check(false,'UnsupportedCapability','Unknown lab task.');
    const maxRssBytes=process.resourceUsage().maxRSS*1024;
    const output={requestId:message.requestId,ok:true,result,resources:{peakRssBytes:maxRssBytes,heapUsedBytes:process.memoryUsage().heapUsed,
      policy:message.keepAlive?'Session-scoped isolated process, runtime-managed JS heap, '+(message.idleMs??30000)+' ms idle expiry, per-job deadline; reported RSS is the process lifetime peak, not an OS hard memory quota.':'Isolated process, runtime-managed JS heap, finite typed inputs, parent deadline; RSS is measured without a fixed application rejection threshold.'}};
    const packet=await packageWorkerResult(output,message.resultDirectory);
    process.send?.(packet,()=>{if(!message.keepAlive)process.exit(0);});
  }catch(error){process.send?.({requestId:message.requestId,ok:false,error:{code:error.code??'OperationFailed',message:error.code?error.message:'Kernel/solver failed safely; committed document was preserved.'}},()=>process.exit(1));}
});
process.on('disconnect',()=>process.exit(0));
