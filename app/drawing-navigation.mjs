// Navigation changes the viewport only. Native sheet coordinates and exported pages stay physical.
export function drawingNavigation(host){
 const states=new Map(),sheets=new Map();let id=null,svg=null,drag=null,lastMiddle=null;
 const state=()=>states.get(id),apply=()=>{if(svg&&state()){svg.setAttribute('viewBox',state().join(' '));const scale=svg.getScreenCTM()?.a??1;for(const path of svg.querySelectorAll('path:not([stroke=none])')){const inherited=path.getAttribute('stroke-width')??path.closest('[stroke-width]')?.getAttribute('stroke-width')??'.18';if(Number.isFinite(Number(inherited)))path.style.strokeWidth=String(Math.max(Number(inherited),.6/Math.abs(scale)));}host.dispatchEvent(new Event('drawing-navigation-changed'));}};
 const position=e=>new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM().inverse());
 function mount(key){svg=host.querySelector('svg');if(!svg)return;id=key;if(!sheets.has(key)){const v=svg.viewBox.baseVal;sheets.set(key,[v.x,v.y,v.width,v.height]);}if(!states.has(key))states.set(key,[...sheets.get(key)]);apply();}
 host.addEventListener('wheel',e=>{if(!svg)return;e.preventDefault();const p=position(e),v=state(),factor=Math.exp(Math.max(-1,Math.min(1,e.deltaY*.0015))),w=v[2]*factor,h=v[3]*factor;if(w<.0001||w>1e9)return;states.set(id,[p.x-(p.x-v[0])*factor,p.y-(p.y-v[1])*factor,w,h]);apply();},{passive:false});
 host.addEventListener('pointerdown',e=>{if(e.button!==1||!svg)return;e.preventDefault();const now=performance.now();if(lastMiddle&&now-lastMiddle.time<350&&Math.hypot(e.clientX-lastMiddle.x,e.clientY-lastMiddle.y)<6){lastMiddle=null;drag=null;reset();return;}lastMiddle={time:now,x:e.clientX,y:e.clientY};drag={point:position(e),state:[...state()]};host.setPointerCapture(e.pointerId);});
 host.addEventListener('pointermove',e=>{if(!drag)return;e.preventDefault();const p=position(e),v=state();states.set(id,[v[0]+drag.point.x-p.x,v[1]+drag.point.y-p.y,v[2],v[3]]);apply();});
 for(const type of ['pointerup','pointercancel'])host.addEventListener(type,e=>{if(e.button===1||type==='pointercancel')drag=null;});
 host.addEventListener('auxclick',e=>e.preventDefault());
 host.addEventListener('dblclick',e=>{if(e.button===1){e.preventDefault();reset();}});
 host.ownerDocument.addEventListener('keydown',e=>{if(e.key==='F8'&&!host.hidden&&host.getClientRects().length){e.preventDefault();reset();}});
 function reset(){if(!sheets.has(id))return;states.set(id,[...sheets.get(id)]);drag=null;apply();}
 return {mount,screenDistance(mm){return svg?Math.abs(mm*svg.getScreenCTM().a):Infinity;},reset};
}
