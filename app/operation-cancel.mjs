import {editorDocument as document} from './editor-document.mjs';
import {icon} from './icons.mjs';
const ribbon=document.querySelector('.command-ribbon'),button=document.createElement('button');
button.type='button';button.id='cancel-current-operation';button.className='operation-command operation-large universal-cancel';button.dataset.commandSize='large';button.innerHTML=icon('close')+'<span>Cancel</span>';button.title='Cancel current operation (Escape)';const content=document.createElement('div');content.className='ribbon-content';for(const page of ribbon.querySelectorAll(':scope > .operation-page'))content.append(page);const actions=document.createElement('div');actions.className='ribbon-shared-actions';actions.append(button);content.append(actions);ribbon.append(content);
const active=()=>!!(window.engineerFeatureConstruction?.()||window.engineerAssemblyConstruction||window.engineerMateConstruction||window.engineerSketch?.operationActive||window.engineerSketch?.view()?.tool&&window.engineerSketch.view().tool!=='select'||window.engineerDrawings?.operation||document.getElementById('assembly-analysis')?.hidden===false||document.getElementById('assembly-measure')?.hidden===false);
const update=()=>button.disabled=!active();
button.onclick=()=>{document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));};
new MutationObserver(update).observe(document.body,{attributes:true,attributeFilter:['hidden','class','aria-pressed'],subtree:true});update();

// One construction context owns the shared Inspector, independently of ribbon tab.
window.engineerBeginOperation=async owner=>{
 if(owner!=='drawing'&&window.engineerDrawings?.operation)await window.engineerDrawings.finishEditing();
 if(owner!=='feature'&&window.engineerFeatureConstruction?.())await window.engineerCancelFeature?.();
 if(owner!=='assembly'&&window.engineerAssemblyConstruction)await window.engineerCancelAssembly?.();
 if(owner!=='mate'&&window.engineerMateConstruction)await window.engineerCancelMate?.();
 if(owner!=='measure'&&window.engineerMeasureState?.().open)await window.engineerCloseMeasure?.();
 if(owner!=='analysis'&&document.getElementById('assembly-analysis')?.hidden===false)window.engineerCloseAnalyze?.();
};
