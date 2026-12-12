// The input is the editor's own vector PDF. Unknown PDF operators are rejected.
// Follow the export's xref and page tree, not the interactive drawing DOM.
function exportedPage(bytes, pageIndex) {
  const text=new TextDecoder('iso-8859-1').decode(bytes);
  const tail=/startxref\s+(\d+)\s+%%EOF\s*$/.exec(text);
  if(!tail)throw Error('Drawing PDF has no cross-reference table.');
  const table=/^xref\s+0\s+(\d+)\s*\n/.exec(text.slice(Number(tail[1])));
  if(!table)throw Error('Unrecognized drawing PDF export.');
  const entries=text.slice(Number(tail[1])+table[0].length).split('\n',Number(table[1]));
  function object(id){
    const address=Number(entries[id]?.slice(0,10));
    if(!address||!text.startsWith(id+' 0 obj',address))throw Error('Missing drawing PDF object.');
    const next=id+1<entries.length?Number(entries[id+1].slice(0,10)):Number(tail[1]);
    return text.slice(address,next);
  }
  const kids=/\/Kids\s*\[([^\]]*)\]/.exec(object(2));
  const id=kids&&[...kids[1].matchAll(/(\d+) 0 R/g)][pageIndex]?.[1];
  if(!id)throw Error('Requested PDF page is missing.');
  const entry=object(Number(id)),box=/\/MediaBox\s*\[0 0 ([\d.]+) ([\d.]+)\]/.exec(entry);
  const contents=/\/Contents (\d+) 0 R/.exec(entry);
  if(!box||!contents)throw Error('Drawing PDF has an unsupported page definition.');
  const stream=object(Number(contents[1])),start=stream.indexOf('stream\n');
  const length=/\/Length (\d+)/.exec(stream);
  if(start<0||!length)throw Error('Missing PDF drawing stream.');
  return {width:+box[1]*25.4/72,height:+box[2]*25.4/72,ops:stream.slice(start+7,start+7+Number(length[1]))};
}

function replay(ctx,stream){
  const decoder=new TextDecoder('windows-1252');
  const tokens=stream.match(/\((?:\\[0-7]{1,3}|\\.|[^\\)])*\)|\[[^\]]*\]|\/F\d+|-?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?|[a-zA-Z]+\*?/gi)??[];
  let args=[],font=1,size=3,horizontal=1,spacing=0,matrix=[1,0,0,1,0,0];
  ctx.beginPath();
  const rgb=values=>'rgb('+values.map(n=>Math.round(255*n)).join(',')+')';
  for(const token of tokens){
    if(token.startsWith('/')||token.startsWith('(')||token.startsWith('[')){args.push(token);continue;}
    if(Number.isFinite(Number(token))){args.push(Number(token));continue;}
    switch(token){
      case 'q':ctx.save();break;
      case 'Q':ctx.restore();break;
      case 'cm':ctx.transform(...args);break;
      case 'rg':ctx.fillStyle=rgb(args);break;
      case 'RG':ctx.strokeStyle=rgb(args);break;
      case 'w':ctx.lineWidth=args[0];break;
      case 'd':ctx.setLineDash(args[0].slice(1,-1).trim().split(/\s+/).filter(Boolean).map(Number));ctx.lineDashOffset=args[1];break;
      case 'm':ctx.moveTo(...args);break;
      case 'l':ctx.lineTo(...args);break;
      case 'h':ctx.closePath();break;
      case 'S':ctx.stroke();ctx.beginPath();break;
      case 'f':case 'f*':ctx.fill(token==='f'?'nonzero':'evenodd');ctx.beginPath();break;
      case 'BT':case 'ET':break;
      case 'Tf':font=Number(args[0].slice(2));size=args[1];break;
      case 'Tz':horizontal=args[0]/100;break;
      case 'Tc':spacing=args[0];break;
      case 'Tm':matrix=args.slice();break;
      case 'Tj':{
        const literal=args[0].slice(1,-1).replace(/\\([0-7]{1,3}|.)/g,(_,x)=>/^[0-7]/.test(x)?String.fromCharCode(parseInt(x,8)):x);
        const value=decoder.decode(Uint8Array.from(literal,ch=>ch.charCodeAt(0)));
        const family=['Arial','Times New Roman','Courier New'][Math.floor((font-1)/4)];
        if(!family)throw Error('Unknown PDF font.');
        ctx.save();ctx.transform(...matrix);ctx.scale(horizontal,-1);
        const variant=(font-1)%4;
        ctx.font=(variant>=2?'italic ':'')+(variant%2?'bold ':'')+size+'px "'+family+'"';
        if(!spacing)ctx.fillText(value,0,0);
        else{let x=0;for(const glyph of value){ctx.fillText(glyph,x,0);x+=ctx.measureText(glyph).width+spacing;}}
        ctx.restore();break;
      }
      default:throw Error('Unsupported drawing PDF instruction '+token+'.');
    }
    args=[];
  }
}

export async function captureDrawingPage(request,proof){
  if(proof?.proposalId!==request.proposalId||proof.proposalRevision!==request.proposalRevision)throw Error('Drawing preview changed before print review.');
  const drawing=proof.drawing,index=drawing?.sheets?.findIndex(s=>s.id===request.sheetId&&s.drawingId===request.drawingId);
  if(!(index>=0)||!drawing.pdfBase64)throw Error('The requested sheet has no final vector PDF.');
  const bytes=Uint8Array.from(atob(drawing.pdfBase64),c=>c.charCodeAt(0));
  const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
  if(hash!==request.pdfHash)throw Error('PDF revision changed. Audit the current drawing before capture.');
  const page=exportedPage(bytes,index);
  const [x0,y0,x1,y1]=request.regionMm??[0,0,page.width,page.height];
  if(!(x1>x0&&y1>y0))throw Error('Empty PDF review region.');
  const canvas=document.createElement('canvas');canvas.width=request.width;canvas.height=request.height;
  const ctx=canvas.getContext('2d'),scale=Math.min(canvas.width/(x1-x0),canvas.height/(y1-y0));
  ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
  const left=(canvas.width-(x1-x0)*scale)/2,top=(canvas.height-(y1-y0)*scale)/2;
  ctx.translate(left-x0*scale,top+y1*scale);ctx.scale(scale*25.4/72,-scale*25.4/72);
  replay(ctx,page.ops);
  return {base64:canvas.toDataURL('image/png').split(',')[1],pdfHash:hash,sheetId:request.sheetId,pageNumber:index+1};
}
