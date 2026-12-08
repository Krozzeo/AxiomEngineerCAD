const field={type:'string',minLength:1,maxLength:200};
export const WORKSHOP_PROFILE_SCHEMA={type:'object',additionalProperties:false,properties:{
  number:{...field,maxLength:96},revision:{...field,maxLength:32},generalTolerance:field,surfaceFinish:field,
  treatment:field,specification:field
}};
export const workshopFields=[
  ['number','Drawing number'],['revision','Drawing revision'],['generalTolerance','General tolerances'],
  ['surfaceFinish','Surface finish'],['treatment','Treatment or coating'],['specification','Governing specification']
];

export function workshopNotes(profile,sheet,material){
  const onBlock=new Set(sheet.titleBlock?.visible?(sheet.titleBlock.template?.fields??[]).map(f=>f.id):[]);
  const notes=[];
  let y=15;
  const columns=Math.max(18,Math.min(72,Math.floor((sheet.widthMm-28)/2.2)));
  for(const [key,label] of [['material','Material'],...workshopFields.slice(2)]){
    const value=key==='material'?material:profile?.[key];
    if(!value||onBlock.has(key))continue;
    const lines=[''];
    for(const word of (label+': '+value).split(/\s+/u)){
      const last=lines.length-1;
      if(lines[last]&&lines[last].length+word.length+1>columns)lines.push(word);
      else lines[last]+=(lines[last]?' ':'')+word;
    }
    y+=(lines.length-1)*4;
    notes.push({id:'workshop-note-'+key,type:'note',name:label,references:[],
      text:lines.join('\n'),positionMm:[14,y]});
    y+=7;
  }
  return notes;
}
