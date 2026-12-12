import {dimensionStyle,dimensionStandardPreset} from './dimension-settings.mjs';
export function drawingStyleLibrary({document,host,read,write,clearOverrides,notice}){
 const section=document.createElement('details'),summary=document.createElement('summary');section.className='drawing-style-library';summary.textContent='Style library and templates';section.append(summary);host.append(section);let selected=null;
 const guard=fn=>()=>Promise.resolve().then(fn).catch(e=>notice(e.message));
 const library=()=>structuredClone(read()?.styleLibrary??{profile:'E5.M4-dimension-styles/1',activeId:null,items:[]});
 const save=async lib=>{await write({styleLibrary:lib});paint();};
 function paint(){section.querySelectorAll(':scope > :not(summary)').forEach(n=>n.remove());const lib=library(),select=document.createElement('select'),name=document.createElement('input'),buttons=document.createElement('div');select.setAttribute('aria-label','Saved dimension style');name.setAttribute('aria-label','Dimension style name');name.maxLength=64;name.placeholder='Style name';buttons.className='operation-icon-row';if(!lib.items.some(s=>s.id===selected))selected=lib.activeId??lib.items[0]?.id??null;for(const item of lib.items){const o=document.createElement('option');o.value=item.id;o.textContent=item.name+(item.id===lib.activeId?' (Default)':'');o.selected=item.id===selected;select.append(o);}name.value=lib.items.find(s=>s.id===selected)?.name??'';select.onchange=()=>{selected=select.value;paint();};section.append(select,name,buttons);const button=(label,fn,disabled=false)=>{const b=document.createElement('button');b.type='button';b.textContent=label;b.disabled=disabled;b.onclick=guard(fn);buttons.append(b);};const validName=()=>{const value=name.value.trim();if(!value)throw Error('Enter a style name.');return value;};
 button('New',async()=>{const next=library(),id=crypto.randomUUID();next.items.push({id,name:validName(),values:dimensionStyle({},read()),typeValues:structuredClone(read()?.dimensionTypes??{})});selected=id;await save(next);});
 button('Duplicate',async()=>{const next=library(),item=next.items.find(s=>s.id===selected),copy={...structuredClone(item),id:crypto.randomUUID(),name:validName()+' copy'};next.items.push(copy);selected=copy.id;await save(next);},!selected);
 button('Rename',async()=>{const next=library();next.items.find(s=>s.id===selected).name=validName();await save(next);},!selected);
 button('Delete',async()=>{const next=library();next.items=next.items.filter(s=>s.id!==selected);if(next.activeId===selected)next.activeId=next.items[0]?.id??null;selected=next.activeId;await save(next);},!selected);
 button('Set default',async()=>{const next=library();next.activeId=selected;await write({styleLibrary:next,dimensionStyle:{},dimensionTypes:{}});paint();},!selected);
 button('Reset to standard',()=>write({dimensionStyle:dimensionStandardPreset(dimensionStyle({},read()).standard),dimensionTypes:{}}));
 button('Apply to existing / clear local overrides',()=>clearOverrides());
 button('Export styles',()=>{const url=URL.createObjectURL(new Blob([JSON.stringify(library(),null,2)],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download='Axiom-dimension-styles.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);});
 const input=document.createElement('input');input.type='file';input.accept='.json,application/json';input.hidden=true;input.setAttribute('aria-label','Import dimension styles');input.onchange=guard(async()=>{const file=input.files?.[0];if(!file)return;if(file.size>262144)throw Error('Style templates must be below 256 KiB.');await save(JSON.parse(await file.text()));});section.append(input);button('Import styles',()=>input.click());
 }
 paint();return {paint};
}
