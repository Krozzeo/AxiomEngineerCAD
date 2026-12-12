import {check} from '../errors.mjs';
import {profileOutline} from '../proof/project-e-evidence.mjs';

// This SVG is a reproducible witness for the interpreted geometry. Its source
// readings and file hashes stay in the task review, not in the SVG geometry.
export function transcribedDrawing(input,sources){
  const measurements=[];
  const read=(item,key)=>{
    check(item&&Number.isFinite(item.mm)&&item.mm>0&&typeof item.quote==='string'&&item.quote.trim().length>=1,
      'NeedsClarification','Provide an explicit measurement for '+key+'.');
    const source=sources.find(candidate=>candidate.hash===item.source);
    const page=source?.pages?.find(candidate=>candidate.page===item.page);
    const normalize=text=>text.normalize('NFKC').replace(/\s+/g,' ').trim().toLowerCase();
    check(page&&normalize(page.notes).includes(normalize(item.quote)),'NeedsClarification','The cited page reading does not support '+key+'.');
    const values=[...item.quote.matchAll(/\d+\s*\/\s*\d+|\d+(?:[.,]\d+)?/g)].map(([literal])=>{
      const [numerator,denominator]=literal.replace(',','.').split('/');
      return Number(numerator)/Number(denominator??1);
    });
    const unit=text=>/\b(?:in|inch|inches)\b\s*$|["″]/i.test(text)?25.4:/\bcm\b/i.test(text)?10:/\b(?:mm|millimet(?:er|re)s?)\b/i.test(text)?1:null;
    const pageUnits=page.notes.match(/(?:drawing units|units|all dimensions)\s*[:=]?\s*(?:are\s+)?(?:in\s+)?(?:mm|cm|inches|inch|millimeters|millimetres)\b/i)?.[0];
    const interpreted=unit(item.quote)??(pageUnits&&unit(pageUnits));
    check(interpreted,'NeedsClarification','Specify the drawing units for '+key+'.');
    check(values.some(value=>Math.abs(value*interpreted-item.mm)<1e-6),'NeedsClarification','The cited dimension does not match the millimetre value for '+key+'.');
    const mm=Number(item.mm.toFixed(6));
    measurements.push({field:key,valueMm:mm,file:source.file,page:item.page,quote:item.quote,source:source.hash});
    return mm;
  };
  const width=read(input.width,'width'),height=read(input.height,'height'),depth=read(input.thickness,'depth');
  const values={width,height,depth};
  if(input.notch){
    values.notchWidth=read(input.notch.width,'notch-width');
    values.notchHeight=read(input.notch.height,'notch-height');
  }
  check(Array.isArray(input.holes),'InvalidInput','Describe the through-holes as a list.');
  const holes=input.holes.map((hole,index)=>{
    const id='h'+(index+1);
    const source=sources.find(candidate=>candidate.hash===hole.through?.source);
    const page=source?.pages?.find(candidate=>candidate.page===hole.through.page);
    const quote=hole.through?.quote?.trim();
    check(quote&&page?.notes.toLowerCase().includes(quote.toLowerCase())&&
      (/\b(?:thru|through|through-all|passante|pasante)\b/i.test(quote)||
        values.depth&&/\b(?:section|corte)\b/i.test(quote)&&/\b(?:full thickness|espesor completo)\b/i.test(quote)),
    'NeedsClarification','Confirm that '+id+' passes through the entire thickness.');
    measurements.push({field:id+'-through',file:source.file,page:hole.through.page,quote,source:source.hash});
    return {id,diameter:read(hole.diameter,id+'-diameter'),x:read(hole.x,id+'-x'),y:read(hole.y,id+'-y')};
  });
  const decimals=value=>String(Number(value.toFixed(6)));
  const outline=profileOutline(values).map(([x,y])=>[x,height-y].map(decimals).join(',')).join(' ');
  const frontY=height+5,lines=[`<polygon data-role="top" points="${outline}"/>`,`<rect data-role="front" x="0" y="${decimals(frontY)}" width="${width}" height="${depth}"/>`];
  const edge=(id,x)=>`<line data-role="${id}" x1="${decimals(x)}" x2="${decimals(x)}" y1="${decimals(frontY)}" y2="${decimals(frontY+depth)}"/>`;
  if(values.notchWidth)lines.push(edge('notch-edge',width-values.notchWidth));
  for(const {id,x,y,diameter} of holes){
    const radius=diameter/2;
    lines.push(`<circle data-role="${id}" cx="${x}" cy="${decimals(height-y)}" r="${decimals(radius)}"/>`,edge(id+'-left',x-radius),edge(id+'-right',x+radius));
  }
  for(const {field,valueMm} of measurements)if(valueMm!==undefined)lines.push(`<text data-dimension="${field}">${valueMm} mm</text>`);
  const svg=['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 297" data-units="mm" data-scale="1" data-profile="axiom-project-e-v1">',...lines,'</svg>'].join('\n');
  return {svg,measurements};
}
