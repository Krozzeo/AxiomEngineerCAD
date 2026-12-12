import {createHash} from 'node:crypto';
import {createWriteStream, mkdtempSync} from 'node:fs';
import {lstat, rm, rmdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {finished} from 'node:stream/promises';
import {deserialize, serialize} from 'node:v8';
import {check} from '../errors.mjs';
import {readBytes} from '../native/storage.mjs';

const inlineBudget=1024*1024;
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const file=directory=>join(directory,'result.v8');

// The parent owns the directory and derives the path locally. Worker messages never
// carry filesystem paths for the parent to open.
export function createWorkerResultDirectory(){
  return mkdtempSync(join(tmpdir(),'axiom-cad-worker-'));
}
export async function releaseWorkerResultDirectory(directory){
  await rm(file(directory),{force:true}).catch(()=>{});
  await rmdir(directory).catch(()=>{});
}
export async function packageWorkerResult(output,directory){
  const bytes=serialize(output.result);
  if(bytes.length<=inlineBudget)return output;
  const stream=createWriteStream(file(directory),{flags:'wx',mode:0o600});
  stream.end(bytes);
  await finished(stream);
  const {result,...message}=output;
  return {...message,artifact:{bytes:bytes.length,sha256:digest(bytes)}};
}
export async function receiveWorkerResult(message,directory){
  const {artifact,resources}=message;
  if(!artifact)return {result:message.result,resources};
  const path=file(directory),info=await lstat(path);
  check(info.isFile()&&!info.isSymbolicLink()&&info.nlink===1&&info.size===artifact.bytes,
    'IntegrityError','Worker result artifact has an unexpected size or type.');
  const bytes=await readBytes(path,artifact.bytes);
  check(bytes.length===artifact.bytes&&digest(bytes)===artifact.sha256,
    'IntegrityError','Worker result artifact failed its integrity check.');
  return {result:deserialize(bytes),resources:{...resources,resultArtifactBytes:bytes.length}};
}
