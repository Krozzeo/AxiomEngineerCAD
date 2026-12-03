import {invoke} from './cad-commands.mjs';
export async function drawingPreview(view){
 const artifact=await invoke('drawing.view.preview',{view}),chunks=[];let offset=0;
 do{const page=await invoke('drawing.view.read',{jobId:artifact.artifactId,offset,limit:8192});chunks.push(Uint8Array.from(atob(page.base64),c=>c.charCodeAt(0)));offset=page.nextOffset;}while(offset!==null);
 const bytes=new Uint8Array(chunks.reduce((n,c)=>n+c.length,0));let at=0;for(const chunk of chunks){bytes.set(chunk,at);at+=chunk.length;}
 const digest='sha256:'+Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');if(digest!==artifact.sha256)throw Error('Drawing preview integrity check failed.');return JSON.parse(new TextDecoder().decode(bytes)).view;
}
