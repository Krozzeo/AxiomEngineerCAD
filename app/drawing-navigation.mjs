// Navigation changes the viewport only. Native sheet coordinates and exported pages stay physical.
export function drawingNavigation(host){
 const states=new Map();let id=null,svg=null,drag=null;
 const state=()=>states.get(id),apply=()=>{if(svg&&state())svg.setAttribute('viewBox',state().join(' '));};
 const position=e=>new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM().inverse());
 function mount(key){svg=host.querySelector('svg');if(!svg)return;id=key;if(!states.has(key)){const v=svg.viewBox.baseVal;states.set(key,[-10,-10,v.width+20,v.height+20]);}apply();}
 host.addEventListener('wheel',e=>{if(!svg)return;e.preventDefault();const p=position(e),v=state(),factor=Math.exp(Math.max(-1,Math.min(1,e.deltaY*.0015))),w=v[2]*factor,h=v[3]*factor;if(w<.0001||w>1e9)return;states.set(id,[p.x-(p.x-v[0])*factor,p.y-(p.y-v[1])*factor,w,h]);apply();},{passive:false});
 host.addEventListener('pointerdown',e=>{if(e.button!==1||!svg)return;e.preventDefault();drag={point:position(e),state:[...state()]};host.setPointerCapture(e.pointerId);});
 host.addEventListener('pointermove',e=>{if(!drag)return;e.preventDefault();const p=position(e),v=state();states.set(id,[v[0]+drag.point.x-p.x,v[1]+drag.point.y-p.y,v[2],v[3]]);apply();});
 for(const type of ['pointerup','pointercancel'])host.addEventListener(type,e=>{if(e.button===1||type==='pointercancel')drag=null;});
 host.addEventListener('auxclick',e=>e.preventDefault());
 return {mount,screenDistance(mm){return svg?Math.abs(mm*svg.getScreenCTM().a):Infinity;},reset(){states.delete(id);mount(id);}};
}
