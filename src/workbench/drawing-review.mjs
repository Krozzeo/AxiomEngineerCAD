import {hash} from '../native/schema.mjs';

const nativeSheets=doc=>new Map((doc.native?.graph.drawings??[]).filter(d=>d.profile==='E5.M1-sheets/1')
  .flatMap(d=>d.sheets.map(s=>[JSON.stringify([d.id,s.id]),{drawingId:d.id,sheetId:s.id,sheet:s}])));

export function changedDrawingSheets(branch){
  const before=nativeSheets(branch.base),after=nativeSheets(branch.candidate);
  const changed=new Set([...after].filter(([key,value])=>!before.has(key)||hash(value.sheet)!==hash(before.get(key).sheet)).map(([key])=>key));
  const direct=new Set(branch.commands.filter(command=>command.name?.startsWith('cad.drawing.')).map(command=>command.inputs.drawingId).filter(Boolean));
  return [...after].filter(([key,value])=>changed.has(key)||direct.has(value.drawingId))
    .map(([,value])=>({drawingId:value.drawingId,sheetId:value.sheetId}));
}

function detailRegion(issue,page){
  if(!Array.isArray(issue?.regionMm)||issue.regionMm.length!==4||!issue.regionMm.every(Number.isFinite))return null;
  const [x0,y0,x1,y1]=issue.regionMm;
  const cx=(x0+x1)/2,cy=(y0+y1)/2,rx=Math.max(18,Math.abs(x1-x0)/2+6),ry=Math.max(13,Math.abs(y1-y0)/2+6);
  return [Math.max(0,cx-rx),Math.max(0,cy-ry),Math.min(page.widthMm,cx+rx),Math.min(page.heightMm,cy+ry)];
}

// The assistant must receive the printed evidence before it can return final prose.
export async function prepareDrawingReview({assistant,actor,proposal,task,signal,visual,scopes}){
  const issues=[],images=[],sheets=[];
  let blocking=0;
  for(const scope of scopes){
    const options={...scope,purpose:task.drawingPurpose??'nominal-review',limit:10,maxBytes:12000};
    const audit=await assistant.invoke(actor,'cad.drawing.plan.audit.v1',options,proposal,task.revision);
    const pageResult=await assistant.invoke(actor,'cad.drawing.plan.audit.v1',{...options,collection:'pages'},proposal,task.revision);
    const page=pageResult.items[0];
    if(!page)throw Object.assign(Error('Missing revision-bound page evidence.'),{code:'LostReference'});
    blocking+=audit.summary.blocking;
    issues.push(...audit.items.slice(0,6).map(i=>({...i,...scope})));
    sheets.push({...scope,pageNumber:page.pageNumber,pdfHash:audit.pdfHash,summary:audit.summary});
    if(visual){
      const region=detailRegion(audit.items.find(i=>i.regionMm),page);
      for(const regionMm of [null,...(region?[region]:[])]){
        const request={panel:'drawing',proposal,signal,width:960,height:720,
          print:{...scope,pdfHash:audit.pdfHash,pageNumber:page.pageNumber,regionMm}};
        let shot;
        try{shot=await assistant.visual.request(request);}
        catch(error){
          if(signal.aborted)throw error;
          if(regionMm){
            task.history.steps.push({tool:'editor_capture',status:'failed',request:task.requests,
              errorCode:error.code??'OperationFailed',error:error.message,result:{...scope,regionMm,supplemental:true}});
            continue;
          }
          if(!/limit|too large|exceeds|bytes/i.test(error.message))throw error;
          shot=await assistant.visual.request({...request,width:640,height:480});
        }
        images.push({type:'input_text',text:JSON.stringify({...scope,pageNumber:page.pageNumber,regionMm,source:'Current exported PDF'})},
          {type:'input_image',image_url:'data:image/png;base64,'+shot.base64});
      }
    }
  }
  const result={revision:proposal.revision,drawingId:scopes[0]?.drawingId,blocking,issues:issues.slice(0,16),sheets,visualReviewed:visual};
  task.history.drawingReview=result;
  task.history.steps.push({tool:'cad.drawing.plan.audit.v1',status:'completed',request:task.requests,result:{
    revision:proposal.revision,sheets:sheets.map(s=>s.sheetId),pdfHashes:sheets.map(s=>s.pdfHash),blocking,issues:result.issues.map(i=>i.issueId),printImages:images.length/2}});
  return {result,content:[{type:'input_text',text:'Review these current sheet audits and printed evidence. Use cad.drawing.repair.v1 with the current issueIds for a measured correction, or patch views and references when coverage requires a different view. For unresolved design intent, finish with the specific question. '+JSON.stringify(result)},...images]};
}
