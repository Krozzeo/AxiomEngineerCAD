// Control reads must remain usable when an unrelated connection stops replying.
// Only this idempotent GET is retried; accepted mutations are never replayed.
export async function previewControlJSON(url,options,{request=globalThis.fetch,timeoutMs=2000,attempts=2}={}){
 for(let attempt=0;attempt<attempts;attempt++){
  const controller=new AbortController();let timer;
  try{return await Promise.race([
   (async()=>{const response=await request(url,{...options,signal:controller.signal});return {response,value:await response.json()};})(),
   new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(new Error('Preview status timed out; try Cancel again.'));},timeoutMs);})
  ]);}catch(error){if(!controller.signal.aborted||attempt===attempts-1)throw error;}
  finally{clearTimeout(timer);}
 }
 throw Error('Preview status is unavailable.');
}
