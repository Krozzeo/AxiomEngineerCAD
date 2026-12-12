import {randomUUID} from 'node:crypto';
import {check} from '../errors.mjs';
import {validatedDrawings} from './drawing-attachments.mjs';

export const referenceBankFile='.engineer-reference-bank.json';
export const referenceBankBytes=2*1024*1024;
export const emptyReferenceBank=()=>({revision:0,entries:[]});
const families=['general','turned','prismatic'];
const formats=['A0','A1','A2','A3','A4'];
const orientations=['landscape','portrait'];
const views=['top','front','right','bottom','back','left'];

export function cleanReferenceOptions(input){
  input??={};
  const options={};
  if(formats.includes(input.format))options.format=input.format;
  if(orientations.includes(input.pageOrientation))options.pageOrientation=input.pageOrientation;
  if(views.includes(input.primaryView))options.primaryView=input.primaryView;
  if(typeof input.sectionThroughCircles==='boolean')options.sectionThroughCircles=input.sectionThroughCircles;
  return options;
}

export function referenceBankSummary(bank){
  return {revision:bank.revision,entries:bank.entries.map(({id,source,family,notes,enabled,options,analyzed})=>
    ({id,name:source.name,type:source.type,digest:source.sha256,pages:source.pageCount,family,notes,enabled,options,analyzed}))};
}

export async function changeReferenceBank(bank,input,{analyze,saveSource}){
  check(input.expectedRevision===bank.revision,'RevisionConflict','Reference Bank changed. Reload it and try again.');
  const next=structuredClone(bank);
  if(input.action==='add'){
    for(const source of validatedDrawings(input.attachments)){
      if(next.entries.some(entry=>entry.source.sha256===source.sha256))continue;
      const {name,type,sha256,size,pages}=source;
      await saveSource(source);
      next.entries.push({id:randomUUID(),source:{name,type,sha256,size,pageCount:pages.length},family:'general',notes:'',enabled:true,options:{},analyzed:false});
    }
  }else{
    const index=next.entries.findIndex(entry=>entry.id===input.id);
    check(index>=0,'LostReference','Choose a reference that still exists.');
    const entry=next.entries[index];
    if(input.action==='delete')next.entries.splice(index,1);
    else if(input.action==='save'){
      check(families.includes(input.family)&&typeof input.notes==='string'&&typeof input.enabled==='boolean','InvalidInput','Invalid reference notes or family.');
      const options=cleanReferenceOptions(input.options);
      Object.assign(entry,{family:input.family,notes:input.notes,enabled:input.enabled,options});
    }else if(input.action==='analyze'){
      const result=await analyze(entry.source);
      const existing=typeof input.notes==='string'?input.notes:entry.notes;
      Object.assign(entry,result,{notes:[...new Set([existing.trim(),result.notes.trim()].filter(Boolean))].join('\n\n'),analyzed:true});
    }else check(false,'InvalidInput','Unknown Reference Bank action.');
  }
  next.revision++;
  check(Buffer.byteLength(JSON.stringify(next,null,2))<=referenceBankBytes-2048,'ResourceLimit','Reference Bank is too large for local storage. Remove unused references and retry.');
  return next;
}

export function summarizeStyles(pages){
  const parsed=pages.map(text=>{
    try{
      const result=JSON.parse(text.trim().replace(/^```(?:json)?\s*|\s*```$/g,''));
      if(typeof result?.notes==='string'&&result.notes.trim())return result;
    }catch{}
    return {family:'general',notes:text};
  });
  const classified=[...new Set(parsed.map(result=>result.family).filter(family=>['turned','prismatic'].includes(family)))];
  const options=Object.fromEntries(Object.entries(cleanReferenceOptions(parsed[0]?.suggestions)).filter(([key,value])=>
    parsed.every(result=>result.suggestions?.[key]===undefined||result.suggestions[key]===value)));
  const seen=new Set(),notes=[];
  for(const [index,result] of parsed.entries()){
    const lines=result.notes.split('\n').map(line=>line.trim()).filter(line=>line&&!seen.has(line)&&seen.add(line));
    if(lines.length)notes.push((parsed.length>1?'Page '+(index+1)+'\n':'')+lines.join('\n'));
  }
  return {family:classified.length===1?classified[0]:'general',notes:notes.join('\n\n'),options};
}

export function matchingReferences(bank,family){
  return bank.entries.filter(entry=>entry.enabled&&entry.notes.trim()&&(entry.family===family||entry.family==='general'))
    .sort((a,b)=>Number(b.family===family)-Number(a.family===family))
    .map(({id,source,family,notes,options})=>({id,name:source.name,family,notes,options}));
}

export function referenceOptions(references){
  const options={};
  for(const reference of references)for(const [key,value] of Object.entries(reference.options)){
    if(Object.hasOwn(options,key))continue;
    const peers=references.filter(peer=>peer.family===reference.family&&Object.hasOwn(peer.options,key));
    if(peers.every(peer=>peer.options[key]===value))options[key]=value;
  }
  return options;
}
