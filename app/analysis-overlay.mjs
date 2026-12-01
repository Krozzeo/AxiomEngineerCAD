import {project} from './cad-camera.mjs';
import {editorDocument as document} from './editor-document.mjs';
// Read-only witnesses are projected with the frame actually presented by the GPU.
export function analysisOverlay(name){
 const r=window.engineerViewport.renderer,ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');
 svg.classList.add('analysis-overlay');svg.setAttribute('aria-label',name);Object.assign(svg.style,{position:'absolute',inset:'0',width:'100%',height:'100%',pointerEvents:'none',zIndex:'5'});r.canvas.parentElement.append(svg);let data=null,drag=null,labelIndex=0;const offsets=new Map();
 function paint(){labelIndex=0;svg.replaceChildren();const f=r.presentedFrame;if(!data||!f||f.scene!==r.scene)return;svg.setAttribute('viewBox',`0 0 ${f.width} ${f.height}`);
  const el=(tag,attrs,text)=>{const n=document.createElementNS(ns,tag);for(const [k,v]of Object.entries(attrs))n.setAttribute(k,v);if(text!==undefined)n.textContent=text;svg.append(n);return n;};
  const p=point=>project(point,f.matrix,f.width,f.height),label=(point,text,color='#fff')=>{const q=p(point),id=labelIndex++,offset=offsets.get(id)??[8,-8],x=q[0]+offset[0],y=q[1]+offset[1];el('path',{d:`M${q[0]} ${q[1]}L${x} ${y}`,stroke:color,'stroke-width':1,fill:'none','pointer-events':'none'});const node=el('text',{x,y,fill:color,stroke:'#101a28','stroke-width':3,'paint-order':'stroke','font-size':12,'pointer-events':'all',cursor:'move','data-measure-label':id},text);node.onpointerdown=event=>{if(event.button!==0)return;event.preventDefault();event.stopPropagation();drag={id,client:[event.clientX,event.clientY],offset:[...offset]};svg.setPointerCapture(event.pointerId);};};
  const segment=(a,b,text,color='#ffe061')=>{const x=p(a),y=p(b);if(x[2]<0||y[2]<0)return;el('path',{d:`M${x[0]} ${x[1]}L${y[0]} ${y[1]}`,stroke:color,'stroke-width':1.7,fill:'none'});for(const q of [x,y])el('circle',{cx:q[0],cy:q[1],r:3,fill:color});if(text)label(a.map((v,i)=>(v+b[i])/2),text,color);};
  if(data.center){const q=p(data.center);el('circle',{cx:q[0],cy:q[1],r:7,fill:'#ffe061',stroke:'#111','stroke-width':2});el('path',{d:`M${q[0]-10} ${q[1]}h20M${q[0]} ${q[1]-10}v20`,stroke:'#111','stroke-width':1});label(data.center,'Center of mass');}
  if(data.witness){const [a,b]=data.witness;segment(a,b,data.label);if(data.components){let start=a;for(let i=0;i<3;i++){const end=[...start];end[i]=b[i];segment(start,end,`${['X','Y','Z'][i]}: ${(b[i]-a[i]).toFixed(3)} mm`,['#ff6565','#71e797','#70a9ff'][i]);start=end;}}}
  if(data.angle){const {origin,a,b,degrees,origins}=data.angle;if(origins&&!origins[0].every((v,i)=>Math.abs(v-origins[1][i])<1e-9))segment(origins[0],origins[1],'Reference origins','#93a8c8');const extent=f.camera.span*.08;segment(origin,origin.map((v,i)=>v+a[i]*extent));segment(origin,origin.map((v,i)=>v+b[i]*extent));const points=[];for(let i=0;i<=32;i++){const t=i/32,theta=degrees*Math.PI/180,s=Math.sin(theta),v=Math.abs(s)>1e-9?a.map((x,k)=>(Math.sin((1-t)*theta)*x+Math.sin(t*theta)*b[k])/s):a;points.push(p(origin.map((x,k)=>x+v[k]*extent*.65)));}el('path',{d:points.map((q,i)=>`${i?'L':'M'}${q[0]} ${q[1]}`).join(''),fill:'none',stroke:'#ffe061','stroke-width':1.5});label(origin,`${degrees.toFixed(3)}°`);}
 }
 svg.addEventListener('pointermove',event=>{if(!drag)return;event.preventDefault();event.stopPropagation();const box=svg.getBoundingClientRect(),frame=r.presentedFrame;offsets.set(drag.id,[drag.offset[0]+(event.clientX-drag.client[0])*frame.width/box.width,drag.offset[1]+(event.clientY-drag.client[1])*frame.height/box.height]);paint();});
 svg.addEventListener('pointerup',event=>{if(drag){event.preventDefault();event.stopPropagation();drag=null;}});svg.addEventListener('pointercancel',()=>drag=null);
 for(const event of ['engineer-camera-presented','engineer-proof-built','resize'])window.addEventListener(event,paint);
 for(const event of ['engineer-workspace-activated','engineer-document-changed','engineer-assembly-motion-staged'])window.addEventListener(event,()=>{data=null;paint();});
 return {set(value){data=value;paint();},clear(){data=null;drag=null;offsets.clear();paint();},element:svg};
}

export function downloadAnalysisEvidence(value,filename){
 if(!value)return;const a=document.createElement('a'),url=URL.createObjectURL(new Blob([JSON.stringify(value,null,2)+'\n'],{type:'application/json'}));a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
