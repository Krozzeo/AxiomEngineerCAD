import {icon} from './icons.mjs';
export function drawingIcon(name){
 const wrap=body=>`<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round">${body}</svg>`;
 if(name==='first-angle'||name==='third-angle'){const cone='<path d="M2 5 12 8v8L2 19zM2 12h10"/>',ring='<circle cx="18" cy="12" r="4"/><circle cx="18" cy="12" r="2"/>';return wrap(name==='first-angle'?cone+ring:`<g transform="translate(24 0) scale(-1 1)">${cone+ring}</g>`);}
 if(name==='auto')return wrap('<path d="M12 2v20M2 12h20M9 5l3-3 3 3M9 19l3 3 3-3M5 9l-3 3 3 3M19 9l3 3-3 3"/>');
 if(name==='custom')return icon('orbit');
 const faces={front:'M3 8h12v13H3z',back:'M9 3h12v13H9z',top:'M3 8 9 3h12l-6 5z',bottom:'M3 21l6-5h12l-6 5z',left:'M3 8l6-5v13l-6 5z',right:'M15 8l6-5v13l-6 5z',isometric:'M3 8 9 3h12v13l-6 5H3z'};
 return faces[name]?wrap(`<path d="${faces[name]}" fill="currentColor" fill-opacity=".5"/><path d="M3 8 9 3h12v13l-6 5H3zM3 8h12v13M15 8l6-5"/>`):icon('drawing');
}
