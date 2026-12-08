import {join} from 'node:path';
import {lstat, mkdir} from 'node:fs/promises';
import {atomicJson} from 'axiom-platform/files';
import {readBytes} from '../native/storage.mjs';
import {NATIVE_DOCUMENT_BYTES} from '../capacity.mjs';
import {hash} from '../native/schema.mjs';
import {check} from '../errors.mjs';

async function rootOf(journalRoot, create=false){
  const root=join(journalRoot,'objects');
  if(create)await mkdir(root).catch(error=>{if(error.code!=='EEXIST')throw error;});
  const info=await lstat(root);
  check(info.isDirectory()&&!info.isSymbolicLink(),'PermissionDenied','Review objects require an ordinary directory.');
  return root;
}
function objectPath(root,id){
  check(/^sha256:[a-f0-9]{64}$/.test(id??''),'IntegrityError','Invalid retained proposal object identity.');
  return join(root,id.slice(7)+'.json');
}
async function readObject(root,id){
  const value=JSON.parse(await readBytes(objectPath(root,id),NATIVE_DOCUMENT_BYTES));
  check(hash(value)===id,'IntegrityError','Retained proposal object failed its integrity check.');
  return value;
}
async function writeObject(root,value,id=hash(value)){
  const path=objectPath(root,id);
  try{await readObject(root,id);}
  catch(error){
    if(error.code!=='ENOENT')throw error;
    check(Buffer.byteLength(JSON.stringify(value,null,2)+'\n')<=NATIVE_DOCUMENT_BYTES,'ResourceLimit','Retained proposal object exceeds the native document budget.');
    await atomicJson(path,value);
  }
  return id;
}
export async function storeProposalObjects(journalRoot,record){
  const root=await rootOf(journalRoot,true);
  const {base,candidate,commands,...domain}=record.domain;
  await writeObject(root,base,domain.baseHash);
  if(domain.candidateHash!==domain.baseHash)await writeObject(root,candidate,domain.candidateHash);
  const commandsRef=await writeObject(root,commands);
  return {...record,domain:{...domain,profile:'E0.M5-proposal/2',commandsRef}};
}
export async function restoreProposalObjects(journalRoot,domain){
  if(domain?.profile!=='E0.M5-proposal/2')return domain;
  const root=await rootOf(journalRoot);
  const base=await readObject(root,domain.baseHash);
  const candidate=domain.candidateHash===domain.baseHash?structuredClone(base):await readObject(root,domain.candidateHash);
  return {...domain,profile:'E0.M5-proposal/1',base,candidate,commands:await readObject(root,domain.commandsRef)};
}
