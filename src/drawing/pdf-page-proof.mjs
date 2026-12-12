// Read back the exact subset emitted by the native vector writer. This is a
// producer-side consistency check, deliberately not a reader for arbitrary PDFs.
export function verifyPrintedPdf(pdf,renderedPages,expectedFonts) {
  const end=/startxref\s+(\d+)\s+%%EOF\s*$/.exec(pdf);
  const table=end&&/^xref\s+0 (\d+)\s+([\s\S]*?)trailer/.exec(pdf.slice(Number(end[1])));
  if(!table)return {valid:false,pages:[]};
  const offsets=table[2].match(/^\d{10} \d{5} [fn]/gm)??[];
  const object=(id)=>{
    const entry=offsets[id];
    if(!entry?.endsWith('n'))return '';
    const start=Number(entry.slice(0,10)),next=offsets[id+1];
    // PDF output is ASCII; WinAnsi glyphs are escaped in the stream.
    const segment=pdf.slice(start,next?Number(next.slice(0,10)):Number(end[1]));
    return segment.startsWith(id+' 0 obj\n')?segment:'';
  };
  const tree=object(2),children=/\/Kids \[([^\]]*)\]/.exec(tree);
  const ids=children?[...children[1].matchAll(/(\d+) 0 R/g)].map(m=>Number(m[1])):[];
  const pages=renderedPages.map((rendered,index)=>{
    const entry=object(ids[index]),box=/\/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/.exec(entry);
    const sizeMm=box?[Number(box[1])*25.4/72,Number(box[2])*25.4/72]:[];
    const contents=/\/Contents (\d+) 0 R/.exec(entry);
    const stream=contents?object(Number(contents[1])):'',start=stream.indexOf('\nstream\n')+8;
    const count=Number(/\/Length (\d+)/.exec(stream)?.[1]),body=stream.slice(start,start+count);
    const resources=[...entry.matchAll(/\/F(\d+) (\d+) 0 R/g)];
    const fontsMatch=resources.length===expectedFonts.length&&resources.every(match=>{
      const face=expectedFonts[Number(match[1])-1],font=object(Number(match[2]));
      return font.includes('/BaseFont /'+face+' ')&&font.includes('/Encoding /WinAnsiEncoding');
    });
    const matchesExport=ids.length===renderedPages.length&&sizeMm.length===2&&
      Math.abs(sizeMm[0]-rendered.width)<.001&&Math.abs(sizeMm[1]-rendered.height)<.001&&
      fontsMatch&&body===rendered.stream&&stream.slice(start+count).startsWith('endstream');
    return {page:index+1,mediaBoxMm:sizeMm.map(n=>Math.round(n*1000)/1000),
      streamBytes:Number.isFinite(count)?count:0,matchesExport};
  });
  return {valid:ids.length===renderedPages.length&&pages.every(p=>p.matchesExport),pages};
}
