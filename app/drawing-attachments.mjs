import {DRAWING_UPLOAD_BYTES} from './capacity.mjs';

export const DRAWING_FILES='.pdf,.svg,.png,.jpg,.jpeg,.webp,.gif,.bmp,.avif,application/pdf,image/*';
const types={pdf:'application/pdf',svg:'image/svg+xml',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp',gif:'image/gif',bmp:'image/bmp',avif:'image/avif'};
const imageBudget=210*1024;
const maxPixels=12_000_000;
export function drawingType(file){return types[file.name?.split('.').at(-1).toLowerCase()]??(Object.values(types).includes(file.type)?file.type:null);}

function dataURL(blob){
  return new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve(reader.result);
    reader.onerror=()=>reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

async function encoded(canvas){
  for(const quality of [.91,.78,.62,.48]){
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',quality));
    if(blob?.size<=imageBudget)return dataURL(blob);
  }
  const smaller=document.createElement('canvas');
  smaller.width=Math.max(1,Math.floor(canvas.width*.8));
  smaller.height=Math.max(1,Math.floor(canvas.height*.8));
  smaller.getContext('2d').drawImage(canvas,0,0,smaller.width,smaller.height);
  return encoded(smaller);
}

async function raster(file,type){
  const blob=new Blob([file],{type});
  const url=URL.createObjectURL(blob);
  try{
    const image=new Image();
    image.src=url;
    await image.decode();
    const width=image.naturalWidth,height=image.naturalHeight;
    const scale=Math.min(type==='image/svg+xml'?2:1,3000/Math.max(width,height),Math.sqrt(maxPixels/(width*height)));
    const canvas=document.createElement('canvas');
    canvas.width=Math.max(1,Math.round(width*scale));
    canvas.height=Math.max(1,Math.round(height*scale));
    const context=canvas.getContext('2d',{alpha:false});
    context.fillStyle='white';context.fillRect(0,0,canvas.width,canvas.height);
    context.drawImage(image,0,0,canvas.width,canvas.height);
    return encoded(canvas);
  }catch{
    throw Error('Cannot read '+file.name+'. Export it as PDF, SVG, PNG or JPEG and try again.');
  }finally{URL.revokeObjectURL(url);}
}

async function pdfPages(bytes){
  const pdfjs=await import('/drawing-pdf.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc='/drawing-pdf.worker.mjs';
  const task=pdfjs.getDocument({data:bytes,isEvalSupported:false,useSystemFonts:true,enableXfa:false,
    cMapUrl:'/pdf-resources/cmaps/',cMapPacked:true,standardFontDataUrl:'/pdf-resources/standard_fonts/',
    wasmUrl:'/pdf-resources/wasm/',iccUrl:'/pdf-resources/iccs/'});
  try{
    const pdf=await task.promise,pages=[];let encodedBytes=0;
    for(let index=1;index<=pdf.numPages;index++){
      const page=await pdf.getPage(index),base=page.getViewport({scale:1});
      const viewport=page.getViewport({scale:Math.min(4,3000/Math.max(base.width,base.height))});
      const canvas=document.createElement('canvas');
      canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
      await page.render({canvas,canvasContext:canvas.getContext('2d',{alpha:false}),viewport}).promise;
      const text=(await page.getTextContent()).items.map(item=>item.str??'').join(' ');
      const image=await encoded(canvas);
      encodedBytes+=new TextEncoder().encode(JSON.stringify({text,image})).byteLength;
      if(encodedBytes>DRAWING_UPLOAD_BYTES-2048)throw Error('This PDF exceeds the drawing upload capacity. Split it into smaller PDFs.');
      pages.push({number:index,text,image});
      page.cleanup();
    }
    return pages;
  }finally{await task.destroy();}
}

export async function prepareDrawing(file){
  const type=drawingType(file);
  if(!type||!file.size)throw Error('Choose a valid PDF, SVG or image file.');
  const bytes=await file.arrayBuffer();
  const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),byte=>byte.toString(16).padStart(2,'0')).join('');
  const source={name:file.name||'Pasted drawing',type,sha256:digest,size:file.size};
  if(type==='application/pdf')return {...source,pages:await pdfPages(bytes)};
  if(type==='image/svg+xml'){
    const text=new TextDecoder().decode(bytes);
    const parsed=new DOMParser().parseFromString(text,'image/svg+xml');
    if(parsed.documentElement.localName!=='svg'||parsed.querySelector('parsererror'))throw Error('Cannot read the SVG drawing.');
    const labels=Array.from(parsed.querySelectorAll('text')).map(node=>node.textContent.trim()).join('\n');
    return {...source,...(file.size<=8192?{svg:text}:{}),pages:[{number:1,text:labels,image:await raster(file,type)}]};
  }
  return {...source,pages:[{number:1,image:await raster(file,type)}]};
}

export function watchDrawingFiles(node,{receive,active=()=>true}){
  const filesIn=event=>{
    const transfer=event.dataTransfer??event.clipboardData;
    const files=Array.from(transfer?.files??[]);
    return files.length?files:Array.from(transfer?.items??[],item=>item.kind==='file'?item.getAsFile():null).filter(Boolean);
  };
  node.addEventListener('paste',event=>{
    if(!active())return;
    const files=filesIn(event).filter(drawingType);
    if(files.length){event.preventDefault();receive(files);}
  });
  node.addEventListener('dragover',event=>{
    if(!active()||!Array.from(event.dataTransfer.types).includes('Files'))return;
    event.preventDefault();event.dataTransfer.dropEffect='copy';
  });
  node.addEventListener('drop',event=>{
    if(!active()||!filesIn(event).length)return;
    event.preventDefault();receive(filesIn(event));
  });
}

