import {FEATURE_SCHEMA} from './features.mjs';
import {TITLE_FIELD_KINDS,standardTitleBlock,standardTitleBlocks,compatibleTitleBlock,titleBlockFile,readTitleBlockFile,titleBlockSheet} from './title-block.mjs';
import {annotationPreview} from './drawing-preview.mjs';
import {renderSheet} from './drawing-vector.mjs';
import {drawingFields,noteFormatting} from './drawing-properties.mjs';
import {icon} from './icons.mjs';
import {templateSketchData,templateSketchItems} from './paper-template-sketch.mjs';
import {BLOCK_ANCHORS,blockPlacement,frameTemplateContext,FRAME_PRESETS} from './sheet-decorations.mjs';
import {viewModel,viewPaper} from './style.mjs';
// Drafts remain local until Apply. All template annotations use the existing Drawing tools.
export function drawingTitleBlock({document,canvas,host,sheet,sheets,geometry,source,parameters,save,restore,beforeOpen,tools,preview,navigation,notice}){
 let fixedOrigin=null,selectedNote=null,annotationDrag=null,frameTarget=false,closing=false,activeIndex=0,previousTab=null,draft=null,editing=false,mode=null,anchors=[],selected=null,selectedField=null,library=[],locked=[];
 const uid=p=>p+'-'+crypto.randomUUID(),clone=structuredClone;
 let recoveryKey=null,recoveryRevision=null,recovering=false;
 function saveRecovery(){if(!recovering||!draft||!recoveryKey)return;try{localStorage.setItem(recoveryKey,JSON.stringify({draft,revision:recoveryRevision,index:activeIndex}));}catch{notice('The current template draft could not be stored locally. Use Apply to save it in the drawing.');}}
 function clearRecovery(){try{if(recoveryKey)localStorage.removeItem(recoveryKey);}catch{}}
 const button=(name,glyph,fn)=>{const b=document.createElement('button');b.type='button';if(glyph){b.innerHTML=icon(glyph==='import'?'down':glyph==='copy'?'convert':glyph);b.title=name;}else b.textContent=name;b.setAttribute('aria-label',name);b.onclick=()=>Promise.resolve().then(fn).catch(e=>notice(e.message));return b;};
 const sketch=()=>window.engineerSketch;
 const fieldHistoryKey='axiom-drawing-field-values';
 const history=()=>{try{return JSON.parse(localStorage.getItem(fieldHistoryKey)??'{}');}catch{return {};}};
 function suggest(input,field,value){
  const kind=field.inputKind??'text',list=document.createElement('datalist');list.id=uid('field-suggestions');
  const now=new Date(),today=[now.getFullYear(),String(now.getMonth()+1).padStart(2,'0'),String(now.getDate()).padStart(2,'0')].join('-');
  for(const entry of [...new Set([...(kind==='date'?[today]:[]),...(history()[kind]??[])])]){
   const option=document.createElement('option');option.value=entry;list.append(option);
  }
  input.setAttribute('list',list.id);input.placeholder=field.placeholder??'';input.maxLength=field.maxChars??512;
  if(kind==='integer')input.inputMode='numeric';if(kind==='decimal')input.inputMode='decimal';
  input.addEventListener('change',()=>{if(!input.value||!validField(field,input.value))return;const saved=history();saved[kind]=[...new Set([input.value,...(saved[kind]??[])])].slice(0,20);try{localStorage.setItem(fieldHistoryKey,JSON.stringify(saved));}catch{}});
  input.after(list);input.value=value;
 }
 function validField(field,value){
  if(value.length>(field.maxChars??512))return false;
  if(!value)return true;
  if(field.inputKind==='integer')return /^[-+]?\d+$/.test(value);
  if(field.inputKind==='decimal')return /^[-+]?(?:\d+(?:[.,]\d+)?|[.,]\d+)$/.test(value);
  if(field.inputKind==='alphanumeric')return /^[\p{L}\p{N} ]+$/u.test(value);
  if(field.inputKind==='name')return /^[\p{L}\p{M} .'’-]+$/u.test(value);
  if(field.inputKind==='date'){const date=new Date(value+'T00:00:00Z');return /^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===value;}
  return true;
 }
 const ribbon=document.querySelector('[data-operations=Drawing]'); const entry=()=>ribbon.querySelector('[data-drawing-operation=sheet]');
 const block=()=>frameTarget?draft.frame:activeIndex===0?draft.titleBlock:draft.additionalTitleBlocks[activeIndex-1];
 const template=()=>draft?block().template:null;
 function makeFrame({empty=false}={}){
  draft.frame??={preset:'custom',margins:[...FRAME_PRESETS.standard.margins]};
  draft.frame.preset='custom';
  const [left,right,bottom,top]=draft.frame.margins,w=draft.widthMm-right,h=draft.heightMm-top;
  const points=[[left,bottom],[w,bottom],[w,h],[left,h]];
  return {id:uid('frame'),name:'Custom frame',widthMm:draft.widthMm,heightMm:draft.heightMm,
   items:empty?[]:points.map((a,i)=>({id:uid('frame-line'),type:'line',points:[a,points[(i+1)%4]],construction:false})),
   annotations:[],fields:[]};
 }
 function exportFrame(){
  const frame=draft.frame??{preset:'standard',margins:[...FRAME_PRESETS.standard.margins]};
  const payload={format:'axiom-drawing-frame',version:1,frame};
  const a=document.createElement('a'),url=URL.createObjectURL(new Blob([JSON.stringify(payload)],{type:'application/json'}));
  a.href=url;a.download=(frame.template?.name??'Frame').replace(/[^a-z0-9_-]/gi,'_')+'.axiom-frame';
  a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 }
 function importFrame(){
  const owner=draft,input=document.createElement('input');
  input.type='file';input.accept='.axiom-frame';
  input.onchange=async()=>{
   try{
    const file=input.files[0];if(!file)return;
    if(file.size>2_000_000)throw Error('Frame file is too large.');
    const payload=JSON.parse(await file.text()),f=payload.frame;
    if(draft!==owner)return;
    if(payload.format!=='axiom-drawing-frame'||payload.version!==1||!f||
      !Object.hasOwn(FRAME_PRESETS,f.preset)||f.margins?.length!==4||
      !f.margins.every(v=>Number.isFinite(v)&&v>=0&&v<=1000)||
      f.margins[0]+f.margins[1]>=draft.widthMm||f.margins[2]+f.margins[3]>=draft.heightMm)
     throw Error('This frame does not leave a printable area on the current sheet.');
    const imported=f.template&&readTitleBlockFile(titleBlockFile(f.template));
    draft.frame={preset:f.preset,margins:f.margins,...(imported?{template:imported}:{})};
    paint();inspector();
   }catch(error){notice(error.message);}
  };
  input.click();
 }
 function focusSketch(on){
  const tabs=document.querySelector('.ribbon-tabs'),sketch=tabs?.querySelector('[data-operation-tab=Sketch]')??[...(tabs?.querySelectorAll('[role=tab]')??[])].find(t=>t.textContent.trim()==='Sketch');
  if(on){previousTab=tabs?.querySelector('[aria-selected=true]');sketch?.click();}
  else{previousTab?.click();previousTab=null;}
 }
 const virtual=(hideSketch=false)=>titleBlockSheet(frameTarget?frameTemplateContext(draft):draft,hideSketch?{...template(),items:[]}:template(),{...block().values,...Object.fromEntries(template().fields.filter(f=>!(block().values?.[f.id]??block()[f.id]??f.defaultValue)).map(f=>[f.id,'['+f.label+']']))},{...(frameTarget?frameTemplateContext(draft).titleBlock:block()),fixedOriginMm:fixedOrigin});
 function lock(){for(const b of ribbon.querySelectorAll('button'))if(b!==entry()){locked.push([b,b.disabled]);b.disabled=!editing||!['dimension','note'].includes(b.dataset.drawingTool);}}
 function unlock(){for(const [b,value]of locked)b.disabled=value;locked=[];}
 async function open(){await beforeOpen();if(!sheet())throw Error('Create or open a sheet first.');draft=clone(sheet());recoveryKey='axiom-sheet-draft:'+source().documentId+':'+draft.id;recoveryRevision=source().revision;recovering=false;frameTarget=false;activeIndex=0;try{const saved=JSON.parse(localStorage.getItem(recoveryKey)??'null');if(saved?.revision===recoveryRevision&&saved.draft.id===draft.id){draft=saved.draft;activeIndex=saved.index??0;recovering=true;notice('Recovered the saved sheet template draft.');}}catch{}library=[...standardTitleBlocks(draft),standardTitleBlock(),...sheets().flatMap(d=>d.sheets.flatMap(s=>[s.titleBlock.template,...(s.titleBlock.templates??[])])).filter(Boolean)];library=[...new Map(library.map(t=>[t.id,t])).values()];editing=false;selected=null;selectedField=null;entry()?.classList.add('operation-active');paint();inspector();lock();}
 async function close({preserve=false}={}){if(!draft)return;closing=true;if(sketch().paperActive)await sketch().exit();closing=false;if(preserve)saveRecovery();else clearRecovery();if(editing)focusSketch(false);draft=null;editing=false;mode=null;anchors=[];selected=null;selectedField=null;tools()?.cancel();unlock();entry()?.classList.remove('operation-active');restore();}
 function paint(){if(!draft)return;saveRecovery();const pageGeometry={...geometry(),...draft,views:geometry()?.views??[],features:geometry()?.features??[]};
  if(!editing){canvas.innerHTML=renderSheet(pageGeometry,source()).svg;navigation.mount(draft.id);return;}
  const visibility=frameTarget||activeIndex?draft.titleBlock:{...draft.titleBlock,visible:false},others=(draft.additionalTitleBlocks??[]).filter((_,index)=>frameTarget||index+1!==activeIndex);const original=renderSheet({...pageGeometry,frame:frameTarget?{...draft.frame,template:undefined}:draft.frame,titleBlock:visibility,additionalTitleBlocks:others},source()).svg;canvas.innerHTML=original;const svg=canvas.querySelector('svg'),base=svg.querySelector('g');base?.setAttribute('opacity','.2');base?.setAttribute('style','filter:grayscale(1);pointer-events:none');for(const node of base?.querySelectorAll('*')??[])node.style.pointerEvents='none';
  {const page=renderSheet(template()?virtual(editing):{...draft,additionalTitleBlocks:[],views:[],features:[]},source(),{frame:false}),wrapper=document.createElementNS(svg.namespaceURI,'g');wrapper.setAttribute('data-title-block-editor','');wrapper.setAttribute('transform',`translate(0 ${draft.heightMm}) scale(1 -1)`);wrapper.setAttribute('fill','none');wrapper.setAttribute('stroke','#172b40');wrapper.innerHTML=page.fragment;svg.append(wrapper);}
  navigation.mount(draft.id);if(selected){for(const n of svg.querySelectorAll('[data-drawing-edge]'))if(n.dataset.drawingEdge===selected)n.setAttribute('stroke','#4141ed');}tools()?.decorate();
 }
 function inspector(){
  if(!draft||sketch().paperActive)return;
  const scroll=[];for(let node=host;node;node=node.parentElement)if(node.scrollTop)scroll.push([node,node.scrollTop]);
  renderInspector();
  for(const [node,top] of scroll)node.scrollTop=top;
 }
 function renderInspector(){host.hidden=false;host.replaceChildren();document.querySelector('.proof-inspector').hidden=true;window.engineerDock.openPanel('inspector');const h=document.createElement('h3');h.textContent=editing?'Edit Title Block':'Sheet';host.append(h);const ui=drawingFields(document,host,notice);ui.number=(label,value,fn)=>ui.field(label,value,fn,'number');
  if(!editing){
   ui.field('Name',draft.name,value=>{draft.name=value;});
   const choiceField=(caption,entries,value,change)=>{
    const label=document.createElement('label'),select=document.createElement('select');label.textContent=caption;select.setAttribute('aria-label',caption);
    for(const [key,name] of entries){const option=document.createElement('option');option.value=key;option.textContent=name;select.append(option);}
    select.value=value;select.onchange=()=>change(select.value);label.append(select);host.append(label);
   };
   const heading=name=>{const h=document.createElement('h4');h.textContent=name;host.append(h);};
   heading('Sheet');
   const sizes={A0:[841,1189],A1:[594,841],A2:[420,594],A3:[297,420],A4:[210,297]};
   choiceField('Sheet format',[...Object.keys(sizes).flatMap(key=>[[key,key],[key+'-landscape',key+' landscape']]),['Custom','Custom']],draft.format==='Custom'?'Custom':draft.format+(draft.widthMm>draft.heightMm?'-landscape':''),value=>{
    const [format,landscape]=value.split('-');draft.format=format;
    if(format!=='Custom'){const size=sizes[format];[draft.widthMm,draft.heightMm]=landscape?[size[1],size[0]]:size;}
    for(const item of standardTitleBlocks(draft))if(!library.some(t=>t.id===item.id))library.push(item);
    paint();inspector();
   });
   if(draft.format==='Custom'){
    ui.number('Width (mm)',draft.widthMm,value=>{if(value<20||value>10000)throw Error('Use 20 to 10000 mm.');draft.widthMm=value;paint();});
    ui.number('Height (mm)',draft.heightMm,value=>{if(value<20||value>10000)throw Error('Use 20 to 10000 mm.');draft.heightMm=value;paint();});
   }
   heading('Frame');
   choiceField('Frame preset',Object.entries(FRAME_PRESETS).map(([key,preset])=>[key,preset.name]),draft.frame?.preset??'standard',value=>{draft.frame={preset:value,margins:[...FRAME_PRESETS[value].margins]};paint();inspector();});
   for(const [i,label] of ['Left margin','Right margin','Bottom margin','Top margin'].entries())ui.number(label,draft.frame?.margins[i]??10,value=>{
    const margins=[...(draft.frame?.margins??FRAME_PRESETS.standard.margins)];margins[i]=value;
    if(value<0||value>1000||margins[0]+margins[1]>=draft.widthMm||margins[2]+margins[3]>=draft.heightMm)throw Error('Frame margins must leave space on the sheet.');
    draft.frame={...draft.frame,preset:'custom',margins};paint();inspector();
   });
   const frameActions=document.createElement('div');frameActions.className='drawing-decoration-actions';
   async function editFrame({copy=false,empty=false}={}){
    if(empty||!draft.frame?.template){const geometry=makeFrame({empty});draft.frame.template=geometry;}
    draft.frame.preset='custom';frameTarget=true;await startEdit(copy);
   }
   frameActions.append(button('Edit frame sketch','edit',()=>editFrame()),button('Copy frame template','copy',()=>editFrame({copy:true})),
    button('New frame template','plus',()=>editFrame({empty:true})),button('Export frame','download',exportFrame),button('Import frame','import',importFrame));
   host.append(frameActions);
   heading('Title block');
   choiceField('Title block instance',[draft.titleBlock,...(draft.additionalTitleBlocks??[])].map((item,i)=>[String(i),item.template?.name??'Main title block']),String(activeIndex),value=>{activeIndex=Number(value);paint();inspector();});
   const instances=document.createElement('div');instances.className='drawing-decoration-actions';
   instances.append(button('Add title block','plus',()=>{(draft.additionalTitleBlocks??=[]).push({id:uid('title-block'),visible:true,title:'',number:'',revision:'',anchor:'top-right',template:standardTitleBlock()});activeIndex=draft.additionalTitleBlocks.length;paint();inspector();}),
    button('Delete title block','delete',()=>{
     if(activeIndex)draft.additionalTitleBlocks.splice(activeIndex-1,1);
     else draft.titleBlock=draft.additionalTitleBlocks?.shift()??{visible:false,title:'',number:'',revision:''};
     activeIndex=0;paint();inspector();
    }));
   host.append(instances);
   function place(key,value){block().template??=standardTitleBlock();block()[key]=value;paint();}
   choiceField('Anchor',BLOCK_ANCHORS.map(key=>[key,key.replace('-',' ')]),block().anchor??'bottom-right',value=>place('anchor',value));
   choiceField('Rotation',[0,90,180,270].map(n=>[String(n),n+'°']),String(block().rotationDeg??0),value=>place('rotationDeg',Number(value)));
   const label=document.createElement('label'),choice=document.createElement('select');label.textContent='Template';choice.setAttribute('aria-label','Title block template');for(const [id,name]of [['','Current / legacy'],...library.filter(t=>compatibleTitleBlock(t,draft)).map(t=>[t.id,t.name])]){const o=document.createElement('option');o.value=id;o.textContent=name;choice.append(o);}choice.value=template()?.id??'';choice.onchange=()=>{tools()?.cancel();const chosen=library.find(t=>t.id===choice.value);block().template=chosen?clone(chosen):undefined;if(!block().template)delete block().template;paint();inspector();};label.append(choice);host.append(label);
   ui.toggle('Visible',block().visible,on=>{block().visible=on;paint();});
   const fields=template()?.fields??['title','number','revision'].map(id=>({id,label:id[0].toUpperCase()+id.slice(1),defaultValue:''}));const currentBlock=block();for(const f of fields){const fieldValue=()=>currentBlock.values?.[f.id]??currentBlock[f.id]??f.defaultValue;const change=value=>{if(!validField(f,value))throw Error('Enter a valid '+(f.inputKind??'text')+' value.');if(value===fieldValue())return;(currentBlock.values??={})[f.id]=value;if(['title','number','revision'].includes(f.id))currentBlock[f.id]=value;paint();};const input=ui.field(f.label,fieldValue(),change);input.dataset.titleFieldId=f.id;suggest(input,f,input.value);input.oninput=()=>{input.setCustomValidity(validField(f,input.value)?'':'Enter a valid '+(f.inputKind??'text')+' value.');if(input.validity.valid)change(input.value);};}
   host.append(button('Edit template','edit',()=>startEdit(false)),button('Copy template','copy',()=>startEdit(true)),button('New template','plus',()=>{block().template={id:uid('title-block'),name:'Custom title block',autoBounds:true,widthMm:180,heightMm:36,sheetFormat:draft.format,sheetSizeMm:[draft.widthMm,draft.heightMm],items:[],annotations:[],fields:[]};startEdit(false);}));
  }
  host.append(button('Export title block','download',()=>{if(!template())throw Error('Select a template first.');const a=document.createElement('a'),url=URL.createObjectURL(new Blob([titleBlockFile(template())],{type:'application/vnd.axiom.titleblock+json'}));a.href=url;a.download=template().name.replace(/[^a-z0-9_-]/gi,'_')+'.axiom-titleblock';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}),button('Import title block','import',()=>{const input=document.createElement('input');input.type='file';input.accept='.axiom-titleblock';input.onchange=async()=>{try{const file=input.files[0];if(!file)return;if(file.size>2000000)throw Error('Title block file is too large.');const t=readTitleBlockFile(await file.text());if(!compatibleTitleBlock(t,draft))throw Error('This title block does not match the current sheet format or orientation.');if(library.some(x=>x.id===t.id))t.id=uid('imported-title-block');library.push(t);block().template=clone(t);editing=false;mode=null;paint();inspector();}catch(error){notice(error.message);}};input.click();}));
  const actions=document.createElement('div');actions.className='drawing-view-options';host.append(actions);actions.append(button('Apply',null,async()=>{tools()?.cancel();if(template()){if(!template().name.trim())throw Error('Enter a template name.');library=[...library.filter(t=>t.id!==template().id),clone(template())];block().templates=clone(library);}const next=clone(draft);await save(next);close();}),button('Cancel',null,close));
 }
 async function startEdit(copy){
  tools()?.cancel();
  if(!template())block().template=standardTitleBlock();
  if(copy||template().standard||template().id==='standard-engineer')block().template={...clone(template()),id:uid('title-block'),name:template().name+' copy'};
  recovering=true;fixedOrigin=virtual().views[0].originMm;
  editing=true;mode='select';anchors=[];
  template().sketchData=templateSketchData(template());paint();
  const id=template().sketchId??=uid('paper-sketch');
  const sheetView=()=>virtual().views[0];
  const screen=(p,matrix)=>{
   const [x,y]=viewPaper(sheetView(),p);
   return new DOMPoint(x,draft.heightMm-y).matrixTransform(matrix);
  };
  const definitionId=source().definitionId,origin={kind:'datum',definitionId,producerId:'reference-frame',role:'origin',occurrencePath:[definitionId]};
  const corners=[[0,0],[draft.widthMm,0],[draft.widthMm,draft.heightMm],[0,draft.heightMm]].map(point=>[...viewModel(sheetView(),point),0]);
  const scene={datums:[{...origin,datumType:'point',originMm:[0,0,0],name:'Origin'}],models:[],occurrences:[],
   sketches:[{id:'sheet-perimeter',name:'Sheet perimeter',definitionId,entities:corners.map((a,i)=>({
    id:'side-'+i,type:'line',points:[],segments:[[a,corners[(i+1)%4]]]
   }))}]};
  host.hidden=true;
  await sketch().openPaper({
    id,name:template().name,support:frameTarget?'Sheet frame':'Title block',canvas,parameters:parameters(),definitionId,scene,origin,
    reset:navigation.reset,data:()=>template().sketchData,snapshot:()=>clone({data:template().sketchData,drivers:template().drivers??[]}),
    restore:({data,drivers})=>{template().sketchData=data;template().drivers=drivers;template().items=templateSketchItems(data.entities);paint();return data;},
    drivers:()=>template().drivers??[],
    frame:()=>{
     const matrix=canvas.querySelector('svg')?.getScreenCTM(),rect=canvas.getBoundingClientRect();
     if(!matrix||!rect.width||!rect.height)return null;
     const o=screen([0,0],matrix),x=screen([1,0],matrix),y=screen([0,1],matrix),w=rect.width,h=rect.height;
     return {width:w,height:h,matrix:[
      2*(x.x-o.x)/w,-2*(x.y-o.y)/h,0,0,
      2*(y.x-o.x)/w,-2*(y.y-o.y)/h,0,0,0,0,0,0,
      2*(o.x-rect.left)/w-1,1-2*(o.y-rect.top)/h,.5,1
     ]};
    },
    coordinate:annotationPoint,
    rename:name=>{template().name=name;template().sketchData.name=name;saveRecovery();},
    solve:drag=>preview({sketchId:id,data:template().sketchData,command:'diagnose',inputs:drag??{}}),
    change:async (name,inputs)=>{
     const result=await preview({sketchId:id,data:template().sketchData,drivers:template().drivers??[],command:name.startsWith('sketch.')?name.slice(7):name,inputs});
     template().sketchData=result.data;template().drivers=result.drivers;template().items=templateSketchItems(result.data.entities);paint();return result;
    },
    pickField:(element,event)=>{
     const id=element.closest('[data-drawing-feature]')?.dataset.drawingFeature;
     const field=id?.startsWith('title-field-')&&template().fields.find(f=>f.id===id.replace(/^title-field-(label-)?/,''));
     const note=template().annotations.find(f=>f.type==='note'&&f.id===id);
     if(!field&&!note)return false;
     const item=field||note;
     annotationDrag={item,start:annotationPoint(event),from:[...item.positionMm],id:event.pointerId,field:!!field,
      nodes:[...canvas.querySelectorAll('[data-title-block-editor] [data-drawing-feature]')].filter(node=>[id,...(field?['title-field-'+field.id,'title-field-label-'+field.id]:[])].includes(node.dataset.drawingFeature))};
     canvas.setPointerCapture?.(event.pointerId);
     if(field)renderFields(field);else renderNote(note);
     return true;
    },
    clearAnnotation(){selectedNote=selectedField=null;},
    deleteAnnotation,
    previewAnnotation,
    addNote:positionMm=>{
     sketch().showPaperAnnotation(host);
     host.replaceChildren();
     const ui=drawingFields(document,host,notice),input=ui.field('Note','',()=>{});
     host.append(button('Apply note',null,()=>{if(!input.value.trim())return;template().annotations.push({id:uid('note'),name:'Note',type:'note',positionMm,references:[],text:input.value});paint();sketch().refreshInspector();sketch().redraw();}));
     input.focus();
    },
    addField:positionMm=>{
     const field={id:uid('field'),label:'Field '+(template().fields.length+1),positionMm,heightMm:3,defaultValue:'',displayLabel:false};
     template().fields.push(field);selectedField=field.id;paint();renderFields(field);
    },
    finish:()=>{fixedOrigin=null;annotationDrag=null;selectedNote=selectedField=null;if(closing)return;editing=false;mode=null;if(!frameTarget)library=[...library.filter(t=>t.id!==template().id),clone(template())];frameTarget=false;paint();inspector();}
  });
 }
 function annotationPoint(event){
  const svg=canvas.querySelector('svg'),p=new DOMPoint(event.clientX,event.clientY).matrixTransform(svg.getScreenCTM().inverse());
  return viewModel(virtual().views[0],[p.x,draft.heightMm-p.y]).map(value=>Math.round(value*1e6)/1e6);
 }
 function previewAnnotation(kind,position){
  canvas.querySelector('.template-annotation-preview')?.remove();
  if(!kind)return;
  const svg=canvas.querySelector('svg'),page=virtual(true),group=document.createElementNS(svg.namespaceURI,'g');
  group.classList.add('template-annotation-preview');
  group.setAttribute('transform',`translate(0 ${draft.heightMm}) scale(1 -1)`);
  group.setAttribute('pointer-events','none');
  const feature={name:'Preview',type:'note',references:[],positionMm:viewPaper(page.views[0],position),text:kind==='field'?'[Field]':'Note'};
  const node=annotationPreview(document,page,source(),feature);
  if(node){group.append(node);svg.append(group);}
 }
 function deleteAnnotation(){
  if(!editing||!selectedField&&!selectedNote)return false;
  const t=template();
  if(selectedField)t.fields=t.fields.filter(f=>f.id!==selectedField);
  if(selectedNote)t.annotations=t.annotations.filter(f=>f.id!==selectedNote);
  selectedField=selectedNote=null;paint();sketch().refreshInspector();sketch().redraw();return true;
 }
 canvas.addEventListener('pointermove',event=>{
  if(!annotationDrag||event.pointerId!==annotationDrag.id)return;
  const p=annotationPoint(event);
  annotationDrag.item.positionMm=annotationDrag.from.map((x,i)=>x+p[i]-annotationDrag.start[i]);
  const view=virtual().views[0],a=viewPaper(view,annotationDrag.from),b=viewPaper(view,annotationDrag.item.positionMm);
  for(const node of annotationDrag.nodes)node.setAttribute('transform',`translate(${b[0]-a[0]} ${b[1]-a[1]})`);
 });
 for(const kind of ['pointerup','pointercancel'])canvas.addEventListener(kind,event=>{
  if(!annotationDrag||event.pointerId!==annotationDrag.id)return;
  const {item,field}=annotationDrag;annotationDrag=null;
  paint();sketch().redraw();
  if(field)renderFields(item);else renderNote(item);
 });
 function renderNote(note){
  selectedNote=note.id;selectedField=null;sketch().showPaperAnnotation(host);
  host.replaceChildren();const heading=document.createElement('h3');heading.textContent='Note';host.append(heading);
  const ui=drawingFields(document,host,notice),update=patch=>{Object.assign(note,patch);paint();sketch().redraw();};
  ui.field('Note',note.text,text=>update({text}),'textarea');
  ui.pair('Position',note.positionMm,positionMm=>update({positionMm}));
  ui.choice('Font',note.textStyle?.font??'Helvetica',['Helvetica','Times','Courier'].map(font=>[font,font]),font=>update({textStyle:{...note.textStyle,font}}));
  ui.field('Text height',note.textStyle?.textHeight??3.5,textHeight=>{
   if(textHeight<1||textHeight>30)throw Error('Use 1 to 30 mm.');
   update({textStyle:{...note.textStyle,textHeight}});
  },'number');
  noteFormatting(ui,note,update);
  host.append(button('Delete note','delete',deleteAnnotation),button('Done',null,()=>{selectedNote=null;sketch().refreshInspector();}));
 }
 function renderFields(field){
  selectedField=field.id;selectedNote=null;
  sketch().showPaperAnnotation(host);
  host.replaceChildren();
  const heading=document.createElement('h3');heading.textContent='Input field';host.append(heading);
  const ui=drawingFields(document,host,notice);
  const pick=(label,options,current,update)=>{
   const row=document.createElement('label'),select=document.createElement('select');row.textContent=label;
   for(const item of options){const option=document.createElement('option');option.value=item;option.textContent=item;select.append(option);}
   select.value=current;select.onchange=()=>{update(select.value);paint();sketch().redraw();};row.append(select);host.append(row);
  };
  ui.field('Field label',field.label,v=>{field.label=v;paint();sketch().redraw();});
  ui.toggle('Display field label',field.displayLabel!==false,displayLabel=>{field.displayLabel=displayLabel;paint();sketch().redraw();});
  ui.pair('Position',field.positionMm,positionMm=>{field.positionMm=positionMm;paint();sketch().redraw();});
  ui.field('Placeholder',field.placeholder??'',v=>{field.placeholder=v;});
  ui.field('Default value',field.defaultValue,v=>{if(!validField(field,v))throw Error('Enter a valid field value.');field.defaultValue=v;paint();sketch().redraw();});
  pick('Input type',TITLE_FIELD_KINDS,field.inputKind??'text',v=>{field.inputKind=v;});
  pick('Font',['Helvetica','Times','Courier'],field.font??'Helvetica',v=>{field.font=v;});
  ui.field('Maximum characters',field.maxChars??512,v=>{if(!Number.isInteger(v)||v<1||v>512)throw Error('Use 1 to 512 characters.');field.maxChars=v;},'number');
  ui.field('Text height',field.heightMm,v=>{if(v<1||v>30)throw Error('Use 1 to 30 mm.');field.heightMm=v;paint();sketch().redraw();},'number');
  ui.toggle('Bold',!!field.bold,v=>{field.bold=v;paint();sketch().redraw();});
  ui.toggle('Italic',!!field.italic,v=>{field.italic=v;paint();sketch().redraw();});
  ui.toggle('Underline',!!field.underline,v=>{field.underline=v;paint();sketch().redraw();});
  host.append(button('Delete field','delete',deleteAnnotation),button('Done',null,()=>{selectedField=null;sketch().refreshInspector();}));
 }
 function accept(next){const clean=f=>Object.fromEntries(Object.entries(f).filter(([k])=>Object.hasOwn(FEATURE_SCHEMA.properties,k)));const placement=blockPlacement(draft,block()).view;template().annotations=next.features.filter(f=>!f.id.startsWith('title-field-')&&f.id!=='title-block-points').map(f=>({...clean(clone(f)),positionMm:viewModel(placement,f.positionMm),...(f.leader?{leader:viewModel(placement,f.leader)}:{})}));paint();return Promise.resolve();}
 document.addEventListener('keydown',event=>{if(!draft||sketch().paperActive||event.key!=='Escape'||tools()?.active)return;event.preventDefault();event.stopImmediatePropagation();if(anchors.length){anchors=[];return;}if(mode&&mode!=='select'){mode='select';inspector();return;}close();},true);
 return {open,close,paint,inspector,accept,async editField(fieldId,blockId){
  if(!draft)await open();if(editing)return;
  const blocks=[draft.titleBlock,...(draft.additionalTitleBlocks??[])];
  const found=blocks.findIndex(b=>(b.id??b.template?.id)===blockId&&b.template?.fields.some(field=>field.id===fieldId));
  if(found>=0)activeIndex=found;
  paint();inspector();
  const input=[...host.querySelectorAll('[data-title-field-id]')].find(el=>el.dataset.titleFieldId===fieldId);
  if(input){input.scrollIntoView({block:'nearest'});input.focus({preventScroll:true});input.select();}
 },choose(id){if(id.startsWith('title-field-')){selectedField=id.replace(/^title-field-(label-)?/,'');selected=null;inspector();}else if(id!=='title-block-points')tools()?.properties(virtual().features.find(f=>f.id===id));},get state(){return {editing,mode,anchors:clone(anchors)};},get active(){return !!draft;},get editing(){return editing;},get sheet(){return draft&&template()?virtual():null;},get geometry(){return draft&&template()?virtual():null;},prepareTool(){if(!editing)throw Error('Choose Edit template before drawing title block annotations.');mode=null;anchors=[];},get button(){return entry();}};
}
