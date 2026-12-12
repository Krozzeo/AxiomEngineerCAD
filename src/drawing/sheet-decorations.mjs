export const FRAME_PRESETS={
  standard:{name:'Standard',margins:[10,10,10,10]},
  iso:{name:'ISO',margins:[20,10,10,10]},
  asme:{name:'ASME metric',margins:[20,10,10,10]},
  custom:{name:'Custom',margins:[10,10,10,10]}
};
export const BLOCK_ANCHORS=['bottom-right','bottom','bottom-left','left','top-left','top','top-right','right'];
export function sheetPrintFrame(sheet){
  const [left,right,bottom,top]=sheet.frame?.margins??FRAME_PRESETS.standard.margins;
  return [left,bottom,sheet.widthMm-right,sheet.heightMm-top];
}
export function frameTemplateContext(sheet){
 const frame={preset:'standard',margins:[0,0,0,0]},titleBlock={visible:true,anchor:'bottom-left',title:'',number:'',revision:'',template:sheet.frame?.template};
 return {...sheet,frame,titleBlock,additionalTitleBlocks:[]};
}
export function placedTitleBlocks(sheet){
  return [sheet.titleBlock,...(sheet.additionalTitleBlocks??[])].filter(block=>block?.visible);
}
export function blockPlacement(sheet,block){
  const rotationDeg=block.rotationDeg??0,anchor=block.anchor??'bottom-right';
  const width=block.template?.widthMm??180,height=block.template?.heightMm??30;
  const rotate=([x,y])=>rotationDeg===90?[-y,x]:rotationDeg===180?[-x,-y]:rotationDeg===270?[y,-x]:[x,y];
  const geometry=block.template?.autoBounds?block.template.items.flatMap(item=>item.points):[];
  const corners=(geometry.length?geometry:[[0,0],[width,0],[0,height],[width,height]]).map(rotate);
  const minima=[0,1].map(i=>Math.min(...corners.map(p=>p[i])));
  const extents=minima.map((lo,i)=>Math.max(...corners.map(p=>p[i]))-lo);
  const [left,bottom,right,top]=sheetPrintFrame(sheet);
  const inset=sheet.frame?.preset&&sheet.frame.preset!=='standard'?.5:0;
  const x=anchor.endsWith('left')?left+inset:anchor.endsWith('right')?right-extents[0]-inset:(left+right-extents[0])/2;
  const y=anchor.startsWith('bottom')?bottom+inset:anchor.startsWith('top')?top-extents[1]-inset:(bottom+top-extents[1])/2;
  return {view:{scale:[1,1],originMm:block.fixedOriginMm??[x-minima[0],y-minima[1]],rotationDeg},bounds:[x,y,x+extents[0],y+extents[1]]};
}

