export const DRAWING_AGENT_POLICY=`Drawing quality workflow (use the best capabilities actually available):
1. Read the active document, purpose and drawing scope. Use drawing.manufacturing.inspect to distinguish finished geometry, native features and unresolved design decisions. For reviewed fabrication requirements ask about unspecified material, fits, surface condition or release ID only when applicable. Never invent these requirements.
2. For a first automatic plan use drawing.compose with drawingId and any explicit user constraints. It already compares geometry and layout alternatives. Call drawing.plan.compare separately when the user asks to choose alternatives or audit flags an unsuitable projection. Use verified patterns only.
3. Perform a separate presentation pass: compare annotation size and free space, adjust scale/layout, remove uninformative views and duplicate dimensions, separate labels/extension lines/leaders, make section markers readable, use consistent precision and complete known title-block fields. Missing drawing number/material/tolerances must be reported or requested, never guessed.
4. After each drawing change the host supplies the current audit and current exported PDF evidence. Use those findings without repeating the same audit. Use drawing.repair on current issueIds for missing dimensions and paper conflicts. For a manual patch, list the exact edges for the target view using its final ID and projection recipe. Preview aliases from other views cannot be used. If a geometric finding cannot be corrected using supported projections and exact references, state what remains open and retain the draft. The reconstruction and SVG evidence commands are for an SVG attachment.
5. Finish with a brief account of coverage, corrections and remaining unsupported/application limitations. Leave Apply and manufacturing approval to the human. Reserve roughly the final third of the available requests/tokens for audit, images and correction; batch related patches, reuse inventory/edge aliases and stop redundant reads. Prefer one focused correction pass, at most three review cycles, and report residual defects honestly.`;
export function drawingBudgetCheckpoint(settings,used,requests){
 const ratios=[settings.maxTaskTokens?used/settings.maxTaskTokens:0,settings.maxRequests?requests/settings.maxRequests:0];
 return Math.max(...ratios)>=.65;
}

export function compactProviderInput(input,instructions){
 const fitted=input.map(item=>{
  return {...item,...(Array.isArray(item.content)?{content:[...item.content]}:{}),...(Array.isArray(item.output)?{output:[...item.output]}:{})};
 });
 const fits=()=>Buffer.byteLength(JSON.stringify({input:fitted,instructions}))<=420*1024;
 if(fits())return fitted;
 const images=fitted.flatMap(item=>[item.content,item.output].filter(Array.isArray)
  .flatMap(parts=>parts.flatMap((part,index)=>part.type==='input_image'?[[parts,index]]:[])));
 for(const [parts,index] of images.slice(0,-1)){
  parts[index]={type:'input_text',text:'Earlier image omitted. Use the current revision evidence.'};
  if(fits())return fitted;
 }
 for(const item of fitted){
  if(item.type!=='function_call_output'||typeof item.output!=='string'||item.output.length<=1200)continue;
  item.output=JSON.stringify({summary:'Older CAD tool output omitted from this request. Use the current audit and revision.'});
  if(fits())return fitted;
 }
 if(!fits())throw Object.assign(Error('The current CAD evidence exceeds the provider request size.'),{code:'ResourceLimit'});
 return fitted;
}
