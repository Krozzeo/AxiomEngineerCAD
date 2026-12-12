import {api} from './cad-commands.mjs';
import {DRAWING_FILES,prepareDrawing,watchDrawingFiles} from './drawing-attachments.mjs';

export function mountReferenceBank(document,node){
  node.classList.add('reference-bank');
  node.insertAdjacentHTML('beforeend',`<div class="actions"><button data-add type="button">Add drawings</button><input aria-label="Reference drawings" type="file" multiple hidden></div>
    <p role="status" data-status></p><ul aria-label="Reference drawings" data-list></ul>
    <section data-detail hidden><h3></h3><div class="actions"><button type="button" data-analyze>Analyze with AI</button><button type="button" data-delete>Remove</button></div>
     <label>Part family<select data-family><option value="general">General</option><option value="prismatic">Prismatic</option><option value="turned">Turned</option></select></label>
     <label><input data-enabled type="checkbox"> Use when creating drawings</label>
     <label>Reference notes<textarea data-notes rows="10"></textarea></label>
     <details><summary>Drawing preferences</summary><div data-options></div></details>
     <button type="button" data-save>Save notes</button>
    </section>`);
  const $=selector=>node.querySelector(selector),picker=$('input[type=file]'),list=$('[data-list]'),detail=$('[data-detail]'),status=$('[data-status]');
  picker.accept=DRAWING_FILES;
  let bank=null,selected=null,busy=false,epoch=0;
  const edits=new Map();
  const choices={
    format:['Sheet format','A0','A1','A2','A3','A4'],
    pageOrientation:['Sheet orientation','landscape','portrait'],
    primaryView:['Primary view','top','front','right','bottom','back','left'],
    sectionThroughCircles:['Section through holes','true','false']
  };
  const selectors=new Map();
  for(const [key,[label,...options]] of Object.entries(choices)){
    const row=document.createElement('label'),control=document.createElement('select');
    row.textContent=label;control.setAttribute('aria-label',label);
    for(const value of ['',...options]){
      const option=document.createElement('option');
      option.value=value;option.textContent=value===''?'Automatic':value==='true'?'Prefer when useful':value==='false'?'Only when needed':value;
      control.append(option);
    }
    row.append(control);$('[data-options]').append(row);selectors.set(key,control);
  }
  function remember(){
    if(!selected||detail.hidden)return;
    const options={};
    for(const [key,control] of selectors)if(control.value)options[key]=key==='sectionThroughCircles'?control.value==='true':control.value;
    const value={family:$('[data-family]').value,enabled:$('[data-enabled]').checked,notes:$('[data-notes]').value,options};
    const saved=bank?.entries.find(item=>item.id===selected);
    if(saved&&saved.family===value.family&&saved.enabled===value.enabled&&saved.notes===value.notes&&
      Object.keys(choices).every(key=>saved.options?.[key]===options[key]))edits.delete(selected);
    else edits.set(selected,value);
  }
  function paint(){
    const entries=bank?.entries??[];
    list.replaceChildren();
    for(const entry of entries){
      const item=document.createElement('li'),button=document.createElement('button');
      button.type='button';button.textContent=entry.name;button.disabled=busy;button.setAttribute('aria-pressed',String(entry.id===selected));
      button.onclick=()=>{remember();selected=entry.id;paint();};
      item.append(button,document.createTextNode(' · '+entry.pages+(entry.pages===1?' page':' pages')+(entry.analyzed?' · Analyzed':'')));
      list.append(item);
    }
    const entry=entries.find(item=>item.id===selected);detail.hidden=!entry;
    if(entry){
      const value=edits.get(selected)??entry;
      detail.querySelector('h3').textContent=entry.name;
      $('[data-family]').value=value.family;$('[data-enabled]').checked=value.enabled;$('[data-notes]').value=value.notes;
      for(const [key,control] of selectors)control.value=String(value.options?.[key]??'');
    }
    for(const element of node.querySelectorAll('button,select,input,textarea')){
      if(!element.closest('.dock-panel-controls'))element.disabled=busy;
    }
  }
  async function refresh(reset=false){
    const sequence=++epoch;
    if(reset){bank=null;selected=null;edits.clear();status.textContent='';paint();}
    try{
      const next=await api('assistant/referenceBank');
      if(sequence!==epoch)return;
      remember();bank=next;if(!bank.entries.some(item=>item.id===selected))selected=bank.entries[0]?.id??null;
      paint();
    }catch(error){if(sequence===epoch)status.textContent=error.message;}
  }
  const action=(kind,getFields)=>async()=>{
    if(busy)return;
    remember();const sequence=epoch;
    const context=window.engineerWorkspace?.contextId;
    busy=true;paint();status.textContent=kind==='analyze'?'Reading the drawing with the configured AI…':'Updating Reference Bank…';
    try{
      const fields=await getFields();
      if(context!==window.engineerWorkspace?.contextId||sequence!==epoch)return;
      const next=await api('assistant/referenceBankAction',{action:kind,expectedRevision:bank?.revision??0,...fields});
      if(sequence!==epoch)return;
      bank=next;
      if(kind==='save'||kind==='analyze'||kind==='delete')edits.delete(fields.id);
      if(kind==='add')selected=bank.entries.at(-1)?.id??null;
      else if(!bank.entries.some(item=>item.id===selected))selected=bank.entries[0]?.id??null;
      status.textContent=next.warning??(kind==='analyze'?'Analysis saved. Review and edit the notes before reuse.':'Reference Bank updated.');
    }catch(error){if(sequence===epoch)status.textContent=error.message;}
    finally{busy=false;paint();}
  };
  const receive=files=>void action('add',async()=>{
    const attachments=[];
    for(const file of files)attachments.push(await prepareDrawing(file));
    return {attachments};
  })();
  picker.onchange=()=>{const files=Array.from(picker.files);picker.value='';if(files.length)receive(files);};
  $('[data-add]').onclick=()=>picker.click();
  $('[data-save]').onclick=action('save',()=>({id:selected,...(edits.get(selected)??bank.entries.find(item=>item.id===selected))}));
  $('[data-delete]').onclick=action('delete',()=>({id:selected}));
  $('[data-analyze]').onclick=action('analyze',()=>({id:selected,...edits.get(selected)}));
  watchDrawingFiles(node,{receive,active:()=>!busy});
  return {refresh};
}
