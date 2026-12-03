import {api} from './cad-commands.mjs';
import {editorDocument as document} from './editor-document.mjs';import {editContextBar} from './edit-context-bar.mjs';
const v=window.engineerViewport,r=v.renderer,keys=new Map(),pending=new Map(),same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
async function key(path){const text=JSON.stringify(path);if(!keys.has(text)){if(!pending.has(text))pending.set(text,crypto.subtle.digest('SHA-256',new TextEncoder().encode(text)).then(data=>{const id='occurrence-'+[...new Uint8Array(data)].map(n=>n.toString(16).padStart(2,'0')).join('');keys.set(text,id);pending.delete(text);return id;}));return pending.get(text);}return keys.get(text);}
const preferences=new Map();let preferencesRevision=0;
function applyPreferences(value){preferencesRevision=value.revision;preferences.clear();for(const entry of value.entries)preferences.set(entry.id,entry.state);}
async function reloadPreferences({initial=false}={}){applyPreferences(await api('workspace/visibility'));if(initial)void update().catch(console.error);else await update();}
async function setPreferences(changes){const before=await api('workspace/visibility'),value=await api('workspace/visibility/save',{operationId:crypto.randomUUID(),expectedVisibilityRevision:before.revision,changes});applyPreferences(value);await update();window.dispatchEvent(new CustomEvent('engineer-visibility-changed'));}
const preference=id=>preferences.get(id)??'default';
function mode(path,{editing=true}={}){if(!path||path.length===1)return 'entire';if(editing&&same(path,window.engineerComponentContext?.path))return 'entire';let value='model';for(let n=2;n<=path.length;n++){const id=keys.get(JSON.stringify(path.slice(0,n))),state=id?preference(id):'default';if(state==='hide')return 'hide';if(state==='entire'||state==='reveal')value='entire';else if(state==='model')value='model';}if(editing&&same(path,window.engineerComponentContext?.path))return 'entire';return value;}
window.engineerOccurrenceRevealAll=path=>path?.length>1&&mode(path,{editing:false})==='entire';
window.engineerOccurrenceVisible=path=>mode(path)!=='hide';window.engineerOccurrenceReferencesVisible=path=>mode(path)==='entire';window.engineerComponentMode=mode;
window.engineerOccurrenceOpacity=path=>{const active=window.engineerComponentContext?.path;if(!active)return 1;return active.every((id,i)=>path?.[i]===id)?1:.2;};
const bar=editContextBar(document,{nameId:'component-edit-name',actions:[{id:'component-exit-edit',label:'Exit edit',onClick:()=>window.engineerExitComponent?.()}]});bar.classList.add('component-edit-bar');bar.hidden=true;document.querySelector('#proof-canvas').parentElement.append(bar);
async function update(){const paths=[...(r.scene?.occurrences??[]).map(o=>o.path),...(r.scene?.datums??[]).map(d=>d.occurrencePath),...(r.scene?.sketches??[]).map(s=>s.occurrencePath??[s.definitionId])];await Promise.all(paths.map(key));const active=window.engineerComponentContext;bar.hidden=!active||!!window.engineerSketch?.view();bar.querySelector('strong').textContent=active?.name??'';document.body.classList.toggle('editing-component',!!active);r.prepare();await r.render();window.dispatchEvent(new CustomEvent('engineer-component-display-ready'));}
for(const name of ['engineer-proof-built','engineer-component-context-changed','engineer-workspace-activated','engineer-sketch-selection','engineer-sketch-edit-changed'])window.addEventListener(name,()=>update().then(()=>window.dispatchEvent(new CustomEvent('engineer-visibility-changed'))).catch(console.error));
const menu=document.createElement('div');menu.className='cad-feature-menu';menu.dataset.componentMenu='true';menu.hidden=true;document.body.append(menu);
async function change(path,state){await setPreferences([{id:await key(path),state}]);}
function open(path,x,y){
 menu.replaceChildren();
 const button=(label,fn,parent=menu)=>{const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=()=>{menu.hidden=true;Promise.resolve().then(fn).catch(error=>{document.getElementById('wb-hint').textContent=error.message;});};parent.append(b);return b;};
 if(path?.length>1){
  button(mode(path)==='hide'?'Reveal':'Hide',async()=>{const id=await key(path);if(mode(path)==='hide')return change(path,preference(id+'-view')==='entire'?'entire':'model');await setPreferences([{id:id+'-view',state:mode(path,{editing:false})==='entire'?'entire':'model'},{id,state:'hide'}]);});
  const node=window.engineerComponents?.nodes().find(n=>same(n.path,path));if(node?.external)button('Open',()=>window.engineerOpenComponent(path));
  function submenu(caption){const view=document.createElement('details'),label=document.createElement('summary'),choices=document.createElement('div');label.textContent=caption;choices.className='cad-menu-submenu';view.append(label,choices);menu.append(view);label.onclick=event=>{event.preventDefault();view.open=true;};let leaveTimer;view.addEventListener('pointerenter',()=>{clearTimeout(leaveTimer);view.open=true;});view.addEventListener('pointerleave',()=>{leaveTimer=setTimeout(()=>view.open=false,333);});return {view,label,choices};}
  const {choices}=submenu('View ('+({model:'Model',entire:'Entire part',hide:'Hide'}[mode(path)]??'Model')+')');
  for(const [state,name]of [['model','Model'],['entire','Entire part']]){const b=button(name,async()=>{const id=await key(path),hidden=preference(id)==='hide';await setPreferences([{id:id+'-view',state},...(!hidden?[{id,state}]:[])]);},choices);b.setAttribute('aria-pressed',String((mode(path,{editing:false})==='hide'?preference(keys.get(JSON.stringify(path))+'-view'):mode(path,{editing:false}))===state));}
  const version=submenu('Version (loading…)');const generation=version.view;void window.engineerComponentVersionOptions?.(path).then(row=>{if(!generation.isConnected)return;if(!row){version.label.textContent='Version (Working)';version.view.setAttribute('aria-disabled','true');return;}const current=row.selection==='Latest'?'Latest · '+(row.versions.find(v=>v.main)?.name??'Main'):row.versions.find(v=>v.id===row.selection)?.name??'Retained version';version.label.textContent='Version ('+current+')';for(const item of [{id:'Latest',name:'Latest'},...row.versions]){const b=button(item.name,()=>window.engineerSetComponentVersion(row,item.id),version.choices);b.disabled=!!row.readOnly;b.setAttribute('aria-pressed',String(item.id===row.selection));}}).catch(error=>{version.label.textContent='Version (unavailable)';version.label.title=error.message;});
 }
 if(path?.length>2)for(const group of window.engineerComponents.nodes().filter(n=>n.kind==='assembly'&&n.path.length>1&&n.path.length<path.length&&n.path.every((id,i)=>path[i]===id)))button('Select group · '+group.name,()=>window.engineerComponents.choose(group));
 window.engineerExtendComponentMenu?.(path,menu,{allowGroup:document.querySelector('[data-wb-tree=mates]')?.getAttribute('aria-selected')!=='true'});const versionMenu=[...menu.children].find(n=>n.querySelector('summary')?.textContent.startsWith('Version ('));if(versionMenu)menu.append(versionMenu);if(!menu.children.length)return;
 Object.assign(menu.style,{left:Math.min(x,innerWidth-210)+'px',top:Math.min(y,innerHeight-190)+'px'});menu.hidden=false;
}
document.querySelector('.wb-tree').addEventListener('contextmenu',event=>{
 if(event.target.closest('[data-mate-id]'))return;if(!['components','mates'].some(tab=>document.querySelector('[data-wb-tree='+tab+']')?.getAttribute('aria-selected')==='true'))return;
 event.preventDefault();event.stopImmediatePropagation();const row=event.target.closest('[data-component-path]'),path=row?JSON.parse(row.dataset.componentPath):null,node=path&&window.engineerComponents.nodes().find(n=>same(n.path,path));
 if(node)window.engineerComponents.choose(node,{preserve:true});open(path,event.clientX,event.clientY);
},true);
document.getElementById('proof-canvas').addEventListener('contextmenu',event=>{
 const rect=event.currentTarget.getBoundingClientRect(),x=(event.clientX-rect.left)*event.currentTarget.width/rect.width,y=(event.clientY-rect.top)*event.currentTarget.height/rect.height,hit=r.candidates(x,y)[0],entity=hit?v.entities().find(e=>e.id===hit.selectionId):null;
 if(!entity)return;
 // Selection is shared with every Model context menu, including datums/sketches.
 if(entity.occurrencePath?.length<2)return;
 v.selectId(entity.id,entity.kind).catch(error=>{if(error.name!=='AbortError')document.getElementById('wb-hint').textContent=error.message;});
 event.preventDefault();event.stopImmediatePropagation();const node=window.engineerComponents.nodes().find(n=>same(n.path,entity.occurrencePath));if(node)window.engineerComponents.choose(node,{preserve:true,semantic:false});open(entity.occurrencePath,event.clientX,event.clientY);
},true);
document.addEventListener('pointerdown',event=>{if(!menu.contains(event.target))menu.hidden=true;},true);document.addEventListener('keydown',event=>{if(event.key==='Escape')menu.hidden=true;});

window.engineerReloadOccurrenceVisibility=reloadPreferences;await reloadPreferences({initial:true});

document.addEventListener('keydown',event=>{if(!(event.ctrlKey||event.metaKey)||event.key.toLowerCase()!=='b'||event.target.closest?.('input,textarea,select,[contenteditable=true]')||window.engineerDrawings?.focused)return;const nodes=window.engineerComponents?.selection()??[];if(!nodes.length)return;event.preventDefault();event.stopImmediatePropagation();void Promise.all(nodes.map(async node=>({id:await key(node.path),state:'hide'}))).then(setPreferences).catch(error=>{document.getElementById('wb-hint').textContent=error.message;});},true);
