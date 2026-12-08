import {icon} from './icons.mjs';
export function drawingIcon(name){
 const wrap=body=>`<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round">${body}</svg>`;
 if(name==='first-angle'||name==='third-angle'){const cone='<path d="M2 5 12 8v8L2 19zM2 12h10"/>',ring='<circle cx="18" cy="12" r="4"/><circle cx="18" cy="12" r="2"/>';return wrap(name==='first-angle'?cone+ring:`<g transform="translate(24 0) scale(-1 1)">${cone+ring}</g>`);}
 if(name==='auto')return wrap('<path d="M12 2v20M2 12h20M9 5l3-3 3 3M9 19l3 3 3-3M5 9l-3 3 3 3M19 9l3 3-3 3"/>');
 if(name==='custom')return icon('orbit');
 const faces={front:'M3 8h12v13H3z',back:'M9 3h12v13H9z',top:'M3 8 9 3h12l-6 5z',bottom:'M3 21l6-5h12l-6 5z',left:'M3 8l6-5v13l-6 5z',right:'M15 8l6-5v13l-6 5z',isometric:'M3 8 9 3h12v13l-6 5H3z'};
 return faces[name]?wrap(`<path d="${faces[name]}" fill="currentColor" fill-opacity=".5"/><path d="M3 8 9 3h12v13l-6 5H3zM3 8h12v13M15 8l6-5"/>`):icon('drawing');
}

export function dimensionIcon(mode){
 const wrap=body=>`<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
 const horizontal='<path d="M3 5v14M21 5v14M3 12h18M7 9l-4 3 4 3M17 9l4 3-4 3"/>';
 if(mode==='auto')return icon('dimension');
 if(mode==='horizontal')return wrap(horizontal);
 if(mode==='vertical')return wrap('<g transform="rotate(90 12 12)">'+horizontal+'</g>');
 if(mode==='distance')return wrap('<g transform="rotate(-35 12 12)">'+horizontal+'</g>');
 if(mode==='angle')return wrap('<path d="M3 3v18h18M3 8a13 13 0 0 1 13 13M3 8l3 1-2 3M16 21l-2-3 4 1"/>');
 if(mode==='radial')return wrap('<circle cx="10" cy="14" r="7"/><path d="M10 14 21 3M14 9l1 4 3-1"/>');
 if(mode==='diametral')return wrap('<circle cx="12" cy="12" r="8"/><path d="M4 20 20 4M6 16l-2 4 4-2M16 6l4-2-2 4"/>');
 if(mode==='cylindrical')return wrap('<path d="M5 4v16M19 4v16M5 12h14M8 10l-3 2 3 2M16 10l3 2-3 2M9 2h6M9 22h6"/><circle cx="12" cy="5" r="2"/>');
 if(mode==='arc')return wrap('<path d="M3 18A15 15 0 0 1 18 3M6 19A13 13 0 0 1 19 6M3 18l3-1-1 3M18 3l-1 3 3-1"/>');
 if(mode==='chamfer')return wrap('<path d="M3 21V10l7-7h11M3 7V2h10M3 2l3 2-1 2M13 2l-3 2M16 8v8h-8"/>');
 return icon('dimension');
}
