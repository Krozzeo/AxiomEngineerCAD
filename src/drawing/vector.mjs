const n=v=>{if(!Number.isFinite(v))throw Error('Nonfinite drawing coordinate');return String(Number(v.toFixed(7)));};
const xml=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
const literal=s=>String(s).replace(/[^\x20-\x7e]/g,'?').replace(/[\\()]/g,c=>'\\'+c);
export function renderSheets(sheets,source){
 const pages=sheets.map(sheet=>renderSheet(sheet,source)),objects=['',''],kids=[];
 for(const p of pages){const pageId=objects.length+1,fontId=pageId+1,streamId=pageId+2;kids.push(pageId+' 0 R');objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${n(p.width*72/25.4)} ${n(p.height*72/25.4)}] /Resources << /Font << /F1 ${fontId} 0 R >> >> /Contents ${streamId} 0 R >>`,'<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',`<< /Length ${Buffer.byteLength(p.stream)} >>\nstream\n${p.stream}endstream`);}
 objects[0]='<< /Type /Catalog /Pages 2 0 R >>';objects[1]=`<< /Type /Pages /Kids [${kids.join(' ')}] /Count ${pages.length} >>`;
 let pdf='%PDF-1.4\n',offsets=[0];for(let i=0;i<objects.length;i++){offsets.push(Buffer.byteLength(pdf));pdf+=`${i+1} 0 obj\n${objects[i]}\nendobj\n`;}const xref=Buffer.byteLength(pdf);pdf+=`xref\n0 ${objects.length+1}\n0000000000 65535 f \n${offsets.slice(1).map(v=>String(v).padStart(10,'0')+' 00000 n \n').join('')}trailer\n<< /Size ${objects.length+1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
 return {svg:pages[0]?.svg??'',pages:pages.map((p,i)=>({sheetId:sheets[i].id,svg:p.svg})),pdfBase64:Buffer.from(pdf).toString('base64'),sheet:sheets[0]?{widthMm:sheets[0].widthMm,heightMm:sheets[0].heightMm,size:sheets[0].format}:null,views:sheets[0]?.views??[],vector:{images:0,fonts:['Helvetica'],maxCurveDeviationMm:.005}};
}
function renderSheet(sheet,source){
 const {widthMm:w,heightMm:h}=sheet,svg=[],ops=[];
 const path=(points,hidden=false)=>{if(!points.length)return;const d=points.map((p,i)=>(i?'L':'M')+p.map(n).join(' ')).join('');svg.push(`<path d="${d}"${hidden?' stroke-dasharray="1.5 1"':''}/>`);ops.push(`${hidden?'[1.5 1] 0 d':'[] 0 d'} ${points.map((p,i)=>p.map(n).join(' ')+(i?' l':' m')).join(' ')} S`);};
 const text=(x,y,size,value)=>{svg.push(`<text x="${n(x)}" y="${n(-y)}" transform="scale(1,-1)" font-size="${n(size)}" stroke="none" fill="#172b40">${xml(value)}</text>`);ops.push(`BT /F1 ${n(size)} Tf 1 0 0 1 ${n(x)} ${n(y)} Tm (${literal(value)}) Tj ET`);};
 path([[10,10],[w-10,10],[w-10,h-10],[10,h-10],[10,10]]);
 if(sheet.titleBlock.visible){const x=Math.max(10,w-190),y=10;path([[x,y],[x,y+30],[w-10,y+30]]);path([[x,y+15],[w-10,y+15]]);text(x+3,y+21,4,sheet.titleBlock.title);text(x+3,y+9,3,`No. ${sheet.titleBlock.number}   Rev. ${sheet.titleBlock.revision}   ${sheet.name}`);text(x+3,y+3,2.3,`${sheet.format} | mm | ${sheet.projection} | source revision ${source.revision}`);}
 for(const view of sheet.views){const start=svg.length,ratio=view.scale[0]/view.scale[1],point=p=>p.map((v,i)=>v*ratio+view.originMm[i]);
  for(const group of ['hidden','visible'])if(group!=='hidden'||view.hiddenLines)for(const edge of view[group])path(edge.points.map(point),group==='hidden');
  const [a,b,c,d]=view.bounds,[left,bottom]=point([a,b]),[right,top]=point([c,d]);
  if(view.border)path([[left,bottom],[right,bottom],[right,top],[left,top],[left,bottom]]);
  const body=svg.splice(start).join('');svg.push(`<g data-drawing-view="${xml(view.id)}"><rect class="drawing-view-hit" x="${n(left-2)}" y="${n(bottom-2)}" width="${n(Math.max(4,right-left+4))}" height="${n(Math.max(4,top-bottom+4))}" fill="transparent" stroke="transparent" pointer-events="all"/>${body}</g>`);
 }
 return {width:w,height:h,stream:`q\n2.834645669291339 0 0 2.834645669291339 0 0 cm\n0.18 w\n0.09 0.17 0.25 RG\n${ops.join('\n')}\nQ\n`,svg:`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}mm" height="${h}mm"><rect width="${w}" height="${h}" fill="white"/><g transform="translate(0,${h}) scale(1,-1)" fill="none" stroke="#172b40" stroke-width="0.18">${svg.join('')}</g></svg>`};
}
