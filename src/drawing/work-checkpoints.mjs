import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {lstat, mkdir, open, rename, unlink} from 'node:fs/promises';
import {serialize, deserialize} from 'node:v8';
import {hash} from '../native/schema.mjs';
import {readBytes} from '../native/storage.mjs';
import {check} from '../errors.mjs';
import product from '../../platform/product.json' with {type:'json'};

const stages=new Set(['inventory-and-probes','chosen-projections','layout','audit','repair-source','repair-result','validated']);
const signatureLength=71;

async function directory(path){
  await mkdir(path).catch(error=>{if(error.code!=='EEXIST')throw error;});
  const info=await lstat(path);
  check(info.isDirectory()&&!info.isSymbolicLink(),'PermissionDenied','Drawing work must use an ordinary directory.');
}

export async function drawingWorkCheckpoints({root,kind,value,input,progress=()=>{}}){
  if(!root)return {run:(_name,fn)=>fn()};
  await directory(root);
  const identity=hash({profile:1,version:product.productVersion,kind,value,input}).slice(7);
  const folder=join(root,identity);
  await directory(folder);
  return {
    async run(name,compute){
      check(stages.has(name),'InvalidInput','Unknown drawing work stage.');
      const path=join(folder,name+'.v8');
      const previous=await readBytes(path,Number.MAX_SAFE_INTEGER).catch(error=>{
        if(error.code!=='ENOENT')throw error;
        return null;
      });
      if(previous){
        const bytes=previous.subarray(signatureLength);
        check(previous.subarray(0,signatureLength).toString()===hash(bytes),'IntegrityError','Drawing checkpoint failed its integrity check.');
        const saved=deserialize(bytes);
        check(saved.identity===identity&&saved.name===name,'IntegrityError','Drawing checkpoint belongs to a different job.');
        progress({name,state:'reused'});
        return saved.value;
      }
      progress({name,state:'running'});
      const result=await compute();
      const bytes=serialize({identity,name,value:result}),temporary=path+'.'+randomUUID()+'.tmp';
      let handle;
      try{
        handle=await open(temporary,'wx',0o600);
        await handle.writeFile(hash(bytes));
        await handle.writeFile(bytes);
        await handle.sync();
        await handle.close();handle=null;
        await rename(temporary,path);
      }finally{await handle?.close();await unlink(temporary).catch(error=>{if(error.code!=='ENOENT')throw error;});}
      progress({name,state:'saved'});
      return result;
    },
  };
}
