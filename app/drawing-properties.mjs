import {dimensionStyle,localDimensionOverrides,DIMENSION_STYLE_PROPERTIES} from './dimension-settings.mjs';
import {dimensionSettingsEditor} from './drawing-dimension-settings.mjs';
import {BORDER_STYLES,TOLERANCE_MODES,GEOMETRIC_SYMBOLS,sectionLine} from './style.mjs';
import {icon} from './icons.mjs';
export function drawingFields(document,host,notice=console.warn){
 const guard=fn=>()=>Promise.resolve().then(fn).catch(e=>notice(e.message));
 const field=(label,value,change,type='text',target=host)=>{const row=document.createElement('label'),input=document.createElement(type==='textarea'?'textarea':'input');row.textContent=label;if(type!=='textarea')input.type=type;input.value=value??'';if(type==='number')input.step='any';input.setAttribute('aria-label',label);input.onchange=guard(()=>change(type==='number'?input.valueAsNumber:input.value));row.append(input);target.append(row);return input;};
 const toggle=(label,value,change)=>{const row=document.createElement('label'),b=document.createElement('button');row.className='drawing-toggle';b.type='button';b.className='cad-toggle drawing-switch';b.role='switch';b.setAttribute('aria-label',label);b.setAttribute('aria-checked',String(!!value));b.onclick=guard(async()=>{const next=b.getAttribute('aria-checked')!=='true';await change(next);b.setAttribute('aria-checked',String(next));});row.append(b,document.createTextNode(label));host.append(row);return b;};
 const pair=(label,values,change)=>{const row=document.createElement('div'),title=document.createElement('span');row.className='drawing-pair';title.textContent=label;row.append(title);for(let i=0;i<2;i++){const input=field(label+' '+(i?'Y':'X'),values[i],n=>{const next=[...values];next[i]=n;return change(next);},'number',row);input.parentElement.className='drawing-coordinate';input.parentElement.firstChild.textContent='';}host.append(row);};
 const choice=(label,value,options,change)=>{const row=document.createElement('label'),select=document.createElement('select');row.textContent=label;select.setAttribute('aria-label',label);for(const [id,text]of options){const o=document.createElement('option');o.value=id;o.textContent=text;o.selected=id===value;select.append(o);}select.onchange=guard(()=>change(select.value));row.append(select);host.append(row);return select;};
 const icons=(label,value,options,change)=>{const row=document.createElement('div');row.className='operation-icon-row';row.setAttribute('aria-label',label);for(const [id,text,glyph]of options){const b=document.createElement('button');b.type='button';b.innerHTML=icon(glyph);b.title=text;b.setAttribute('aria-label',text);b.setAttribute('aria-pressed',String(id===value));b.onclick=guard(()=>change(id));row.append(b);}host.append(row);};
 return {field,toggle,pair,choice,icons};
}
export function viewBorderProperties({document,host,view:v,update,notice}){const ui=drawingFields(document,host,notice);
 if(v.border){const wrap=document.createElement('details'),summary=document.createElement('summary');summary.textContent='Border type: '+(v.borderType??'solid');wrap.open=true;wrap.append(summary);const list=document.createElement('div');list.role='listbox';list.setAttribute('aria-label','Border type');for(const [id,dash]of Object.entries(BORDER_STYLES)){const b=document.createElement('button');b.type='button';b.role='option';b.setAttribute('aria-label',id);b.setAttribute('aria-selected',String((v.borderType??'solid')===id));b.innerHTML=`<svg viewBox="0 0 100 12" aria-hidden="true"><path d="M2 6H98" fill="none" stroke="currentColor" stroke-width="1.5" stroke-dasharray="${dash.map(x=>x*2).join(' ')}"/></svg>`;b.onclick=()=>update({borderType:id}).catch(e=>notice(e.message));list.append(b);}wrap.append(list);host.append(wrap);}
 if(v.border&&!v.detail)ui.field('Margin (mm)',v.borderMarginMm??3,borderMarginMm=>update({borderMarginMm}),'number');
}
export function viewProperties({document,host,view,views,geometry,update,notice}){
 const ui=drawingFields(document,host,notice),v=view;
 ui.field('Rotation (°)',v.rotationDeg??0,rotationDeg=>{if(rotationDeg < -360||rotationDeg>360)throw Error('Rotation must be between -360° and 360°.');return update({rotationDeg});},'number');
 ui.toggle('Process interfering solids',v.processInterferingSolids??false,processInterferingSolids=>update({processInterferingSolids}));

 const kind=v.section?'section':v.detail?'detail':null;if(!kind)return;const data=v[kind],change=patch=>update({[kind]:{...data,...patch}});
 const label=ui.field('Label',data.label,async label=>{if(views.some(other=>other.id!==v.id&&(other.section?.label===label||other.detail?.label===label))&&!confirm('This label is already used. Keep the duplicate label?'))return;const prefix=kind==='section'?'Section ':'Detail ',patch={[kind]:{...data,label}};if(v.name===prefix+data.label)patch.name=prefix+label;await update(patch);});label.maxLength=32;
 ui.field('Title',data.title??(kind==='section'?'SECTION':'DET.'),title=>change({title}));
 ui.toggle('Show scale',data.showScale!==false,showScale=>change({showScale}));
 if(kind==='section'){
  const base=geometry?.views.find(x=>x.id===v.parentViewId),lengths=base?sectionLine(base,data).lengths:[30,30];
  ui.toggle('Reverse cut direction',data.side===-1,on=>update({section:{...data,side:on?-1:1},direction:v.direction.map(x=>-x),right:v.right.map(x=>-x)}));
  ui.toggle('Show background',data.showBackground!==false,showBackground=>change({showBackground}));
  ui.toggle('Hatching',data.hatching!==false,hatching=>change({hatching}));
  ui.pair('Section line length',data.lineLengthMm??lengths,lineLengthMm=>change({lineLengthMm}));
  ui.field('Line width (mm)',data.hatchWidth??.18,hatchWidth=>change({hatchWidth}),'number');
  ui.field('Angle (°)',data.hatchAngle??45,hatchAngle=>change({hatchAngle}),'number');
  ui.field('Spacing (mm)',data.hatchSpacing??2,hatchSpacing=>change({hatchSpacing}),'number');
  ui.toggle('Solid fill',data.hatchFill??false,hatchFill=>change({hatchFill}));
 }else ui.icons('Detail shape',data.kind,[['circle','Circle','circle'],['rectangle','Rectangle','rectangle']],kind=>change({kind}));
}
export function annotationProperties({document,host,feature,update,notice,preview=()=>{},preferences={},styleState}){
 const ui=drawingFields(document,host,notice),f=feature;
 if(f.type==='dimension'){
  const values=()=>localDimensionOverrides(f,preferences),style=dimensionStyle(f,preferences),clean={pretext:undefined,postext:undefined,decimals:undefined,arrowOutside:undefined,tolerance:undefined};
  const local=patch=>({...clean,dimensionStyle:patch?{...values(),...patch}:{}}),saveStyle=patch=>update(local(patch));
  const precision=f.mode==='angle'?'angularDecimals':f.mode==='chamfer'?'chamferDecimals':f.mode==='arc'?'arcDecimals':'decimals';
  const decimals=ui.field('Decimal places',values()[precision]??style[precision],n=>saveStyle({[precision]:n}),'number');decimals.min='0';decimals.max='8';decimals.step='1';
  const tolerance=f.tolerance?.mode??style.toleranceMode;
  ui.choice('Tolerance',tolerance,DIMENSION_STYLE_PROPERTIES.toleranceMode.enum.map(mode=>[mode,mode[0].toUpperCase()+mode.slice(1)]),toleranceMode=>saveStyle({toleranceMode}));
  const toleranceValue=(key,label)=>ui.field(label,values()[key]??style[key],value=>saveStyle({[key]:value.trim()!==''&&Number.isFinite(Number(value))?Number(value):value}));
  if(['symmetric','deviation','unilateral','limits'].includes(tolerance))toleranceValue('toleranceUpper','Upper tolerance');
  if(['deviation','limits'].includes(tolerance))toleranceValue('toleranceLower','Lower tolerance');
  if(tolerance==='fit')ui.field('Fit class',values().fitClass??style.fitClass,fitClass=>saveStyle({fitClass}));
  const pre=ui.field('Pretext',values().prefix??style.prefix,prefix=>saveStyle({prefix})),post=ui.field('Postext',values().suffix??style.suffix,suffix=>saveStyle({suffix}));
  pre.oninput=()=>preview(local({prefix:pre.value}));post.oninput=()=>preview(local({suffix:post.value}));
  ui.choice('Arrow in / out',values().arrowPlacement??style.arrowPlacement,[['automatic','Automatic'],['inside','Inside'],['outside','Outside']],arrowPlacement=>saveStyle({arrowPlacement}));
  ui.toggle('Custom dimension',f.customDimension??false,customDimension=>update({...local(values()),customDimension}));
  if(f.customDimension)dimensionSettingsEditor({document,host,state:styleState,values,inherited:dimensionStyle({...f,customDimension:false,dimensionStyle:undefined},preferences),change:saveStyle,notice});
 }
 if(f.type==='note')noteFormatting(ui,f,update);
 if(f.type==='centerline'){
  ui.pair('Overlength A / B',(f.overlength??[0,0,0,0]).slice(0,2),x=>update({overlength:[...x,...(f.overlength??[0,0,0,0]).slice(2)],centerlineOffsets:undefined}));
  ui.pair('Overlength C / D',(f.overlength??[0,0,0,0]).slice(2),x=>update({overlength:[...(f.overlength??[0,0,0,0]).slice(0,2),...x],centerlineOffsets:undefined}));
  ui.toggle('Display as center point',f.centerPoint??false,centerPoint=>update({centerPoint}));
 }
 if(f.type==='hatch'){
  ui.field('Line width (mm)',f.widthMm??.18,widthMm=>update({widthMm}),'number');ui.field('Angle (°)',f.angleDeg??45,angleDeg=>update({angleDeg}),'number');ui.field('Spacing (mm)',f.spacingMm??2,spacingMm=>update({spacingMm}),'number');ui.toggle('Solid fill',f.fill??false,fill=>update({fill}));
 }
 if(f.type==='geometric')geometricFields(ui,f,update);
}
export function noteFormatting(ui,f,update){for(const key of ['bold','italic','underline'])ui.toggle(key[0].toUpperCase()+key.slice(1),f.textStyle?.[key]??false,on=>update({textStyle:{...f.textStyle,[key]:on}}));ui.choice('Insert symbol','',[['','Symbols…'],['Ø','Ø Diameter'],['°','° Degree'],['±','± Plus/minus'],['µ','µ Micro']],symbol=>symbol&&update({text:(f.text??'')+symbol}));}
export function geometricFields(ui,f,update){ui.choice('Mode',f.geometricMode??'tolerance',[['tolerance','Geometric tolerance'],['datum','Datum feature'],['target','Datum target']],geometricMode=>update({geometricMode}));if((f.geometricMode??'tolerance')==='tolerance'){ui.choice('Characteristic',f.symbol??'position',Object.entries(GEOMETRIC_SYMBOLS).map(([k,v])=>[k,v+' '+k]),symbol=>update({symbol}));ui.field('Tolerance value',f.toleranceValue??.1,toleranceValue=>update({toleranceValue}),'number');ui.toggle('Diameter zone',f.diameterZone??false,diameterZone=>update({diameterZone}));ui.choice('Material condition',f.materialCondition??'none',[['none','None'],['M','Maximum material'],['L','Least material']],materialCondition=>update({materialCondition}));for(let i=0;i<3;i++)ui.field('Datum '+(i+1),f.datumRefs?.[i]??'',v=>{const refs=[...(f.datumRefs??['','',''])];refs[i]=v;return update({datumRefs:refs.filter(Boolean)});});}else{ui.field('Datum',f.datum??'A',datum=>update({datum}));if(f.geometricMode==='target'){ui.field('Target number',f.targetNumber??1,targetNumber=>update({targetNumber}),'number');ui.field('Target diameter',f.targetDiameter??0,targetDiameter=>update({targetDiameter}),'number');}}}
