import {createHash} from 'node:crypto';
import {page} from 'axiom-platform/tools';
import {check} from '../errors.mjs';
import {buildDrawingSheets} from './kernel.mjs';
import {inspectManufacturingModel,auditManufacturingCoverage} from './manufacturing.mjs';
import {workshopFields} from './workshop-profile.mjs';
import {drawingPlanAudit} from './planning.mjs';

const idFor=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex').slice(0,18);
const cache=new Map();
const levelOf=issue=>['warning','info','advisory'].includes(issue.severity)?issue.severity:'error';

function scopeSheets(sheets,{drawingId,sheetId}){
  return sheets.filter(sheet=>(!drawingId||sheet.drawingId===drawingId)&&(!sheetId||sheet.id===sheetId));
}

function annotationRows(sheet){
  return (sheet.features??[]).map(f=>({drawingId:sheet.drawingId,sheetId:sheet.id,id:f.id,name:f.name,
    type:f.type,viewId:f.viewId,mode:f.mode,positionMm:f.positionMm,state:f.state,value:f.value,unit:f.unit,
    role:f.documentRole??(f.reference?'reference':'requirement'),valueSource:f.valueSource??(f.parameterId?'parameter':'measurement'),
    factIds:f.manufacturingFactIds??[],references:(f.references??[]).map(({viewId,edgeId,point})=>({viewId,edgeId,point}))}));
}

function structuralIssues(sheet,purpose,value){
  const issues=[];
  const add=(code,message,objectIds=[],severity='error')=>issues.push({code,message,objectIds,severity});
  if(!sheet.views.some(view=>!view.concealed))add('NoVisibleView','Add a view showing the part.');
  for(const f of sheet.features??[]){
    if(f.state&&f.state!=='Resolved'&&!f.concealed)add('UnresolvedAnnotation','Repair the geometric witnesses of '+f.name+'.',[f.id]);
    if(f.overrideValue&&!f.concealed)add('DisplayOverrides','A displayed dimension overrides its measurement. Verify the specification before using this value.',[f.id]);
  }
  if(purpose==='fabrication'){
    const block=sheet.titleBlock??{},values=block.values??{},profile=value.native.graph.drawingPreferences?.workshop??{};
    const fields=new Set(block.template?.fields.map(f=>f.id)??[]);
    const printed=key=>block.visible&&(!block.template||fields.has(key))&&(values[key]??block[key])?.trim();
    const normalize=text=>(text??'').trim().replace(/\s+/gu,' ');
    const hasNote=text=>(sheet.features??[]).some(f=>f.type==='note'&&!f.concealed&&normalize(f.text)===normalize(text));
    if(!printed('number'))add('MissingDrawingNumber','Supply the authorized drawing number on the printed sheet.');
    if(!printed('revision'))add('MissingDrawingRevision','Supply the authorized drawing revision on the printed sheet.');
    const material=value.native.graph.definitions.find(d=>d.id===value.native.graph.primaryDefinitionId)?.material?.name;
    if(!material)add('MissingMaterial','Confirm the part material in Document Properties before fabrication.');
    else if(!(block.visible&&fields.has('material')&&values.material===material)&&!hasNote('Material: '+material)&&!hasNote(material))add('MaterialNotPrinted','Identify the specified part material on the drawing.');
    for(const [key,label] of workshopFields.slice(2)){
      if(!profile[key]){add('UnspecifiedWorkshopField','Confirm '+label.toLowerCase()+' or explicitly mark it not applicable in Document Properties.');continue;}
      if(!(block.visible&&fields.has(key)&&values[key]===profile[key])&&!hasNote(label+': '+profile[key]))
        add('WorkshopFieldNotPrinted','The approved '+label.toLowerCase()+' must appear on the drawing.');
    }
    add('ReleaseAuthority','Fabrication release requires the authorized project specification and approval of tolerances, finishes and material as applicable.',[],'warning');
  }
  return issues;
}

export async function exactDrawingAudit(value,options={},prepared={}){
  check(value.native?.graph,'UnsupportedCapability','Open a native CAD model before auditing its drawings.');
  const proof=prepared.proof??await buildDrawingSheets(value,{drawingId:options.drawingId});
  const sheets=scopeSheets(proof.sheets,options);
  check(!(options.drawingId||options.sheetId)||sheets.length,'LostReference','The requested drawing sheet is missing.');
  const model=prepared.model??(sheets.length?await inspectManufacturingModel(value):null);
  const issues=[],coverage=[],annotations=[],pages=[];
  const groups=new Map();
  for(const sheet of sheets){
    if(!groups.has(sheet.drawingId))groups.set(sheet.drawingId,[]);
    groups.get(sheet.drawingId).push(sheet);
  }
  for(const [drawingId,group] of groups){
    const audited=auditManufacturingCoverage(model,group);
    for(const fact of audited.coverage)coverage.push({drawingId,...fact});
    for(const issue of audited.issues)issues.push({drawingId,...issue});
  }
  if(!sheets.length)issues.push({code:'NoSheets',severity:'error',message:'Create a drawing sheet for the part.'});
  for(const sheet of sheets){
    const print=proof.printAudit?.pages.find(p=>p.sheetId===sheet.id&&(!p.drawingId||p.drawingId===sheet.drawingId));
    const scope={sheetId:sheet.id,drawingId:sheet.drawingId};
    annotations.push(...annotationRows(sheet));
    const found=[...structuralIssues(sheet,options.purpose,value),...(print?.issues??[])];
    if(print&&print.pdf?.matchesExport!==true)found.push({code:'PrintReadbackMismatch',severity:'error',message:'The exported page does not match its native drawing stream or physical size.'});
    if(!print)found.push({code:'PrintEvidenceMissing',message:'Export and inspect this page before marking it ready.'});
    if(print?.omittedIssues)found.push({code:'AdditionalPrintIssues',severity:print.blockingCount>print.issues.filter(i=>i.severity==='error').length?'error':'warning',message:'Additional print findings remain. Repair the reported region and audit again.'});
    issues.push(...found.map(issue=>({...scope,...issue})));
    pages.push({...scope,name:sheet.name,format:sheet.format,widthMm:sheet.widthMm,heightMm:sheet.heightMm,
      pageNumber:proof.sheets.indexOf(sheet)+1,sections:sheet.views.filter(v=>v.section).length,zones:print?.zones??[],blockingCount:print?.blockingCount??0});
  }
  const identified=issues.map(issue=>({...issue,severity:levelOf(issue),
    issueId:'issue-'+idFor([issue.drawingId,issue.sheetId,issue.code,issue.factId,issue.featureId,issue.objectIds??issue.annotationIds,issue.regionMm,issue.message])}));
  const summary={sheets:sheets.length,views:sheets.reduce((n,s)=>n+s.views.length,0),
    dimensions:annotations.filter(f=>f.type==='dimension').length,facts:coverage.length,issues:identified.length,
    blocking:identified.filter(i=>i.severity==='error').length};
  const scoped={...value,native:{...value.native,graph:{...value.native.graph,drawings:value.native.graph.drawings.filter(d=>groups.has(d.id)).map(d=>({...d,sheets:groups.get(d.id)}))}}};
  const legacy=drawingPlanAudit(scoped);
  const pdfHash=createHash('sha256').update(Buffer.from(proof.pdfBase64,'base64')).digest('hex');
  return {profile:'drawing-quality/1',sourceRevision:value.revision,pdfHash,summary,readyForHumanReview:summary.blocking===0,
    manufacturingApproved:false,completenessProven:false,uncoveredDrivers:legacy.uncoveredDrivers,coverage,issues:identified,pages,annotations};
}

export async function drawingQualityQuery(value,input){
  const fingerprint=idFor(value);
  const options={drawingId:input.drawingId,sheetId:input.sheetId,purpose:input.purpose??'nominal-review'};
  const key=JSON.stringify([fingerprint,options]);
  let audit=cache.get(key);
  if(!audit){
    audit=await exactDrawingAudit(value,options);
    if(cache.size>=4)cache.delete(cache.keys().next().value);
    cache.set(key,audit);
  }
  const rows=audit[input.collection??'issues'].filter(row=>!input.featureId||row.featureId===input.featureId);
  const budget=Math.min(input.maxBytes??8192,14000);
  const result=page(rows,{...input,maxBytes:budget},{
    profile:audit.profile,sourceRevision:audit.sourceRevision,pdfHash:audit.pdfHash,readyForHumanReview:audit.readyForHumanReview,
    manufacturingApproved:false,completenessProven:false,summary:audit.summary,views:audit.summary.views,dimensions:audit.summary.dimensions,
    sheets:audit.summary.sheets,sections:audit.pages.reduce((n,s)=>n+(s.sections??0),0)});
  if(!input.collection){
    const warnings=[];
    for(const {code,issueId} of result.items){
      warnings.push({code,issueId});
      if(Buffer.byteLength(JSON.stringify({...result,warnings}))>budget){warnings.pop();break;}
    }
    if(warnings.length||Buffer.byteLength(JSON.stringify({...result,warnings}))<=budget)result.warnings=warnings;
  }
  return result;
}

export async function manufacturingQuery(value,input){
  const model=await inspectManufacturingModel(value);
  const collection=input.collection??'features';
  const rows=model[collection].filter(row=>!input.featureId||row.featureId===input.featureId||row.id===input.featureId);
  return page(rows,{...input,maxBytes:Math.min(input.maxBytes??8192,14000)},{collection,family:model.family,sourceKind:model.sourceKind,
    sourceRevision:value.revision,features:model.features.length,facts:model.facts.length,unknowns:model.unknowns.length});
}
