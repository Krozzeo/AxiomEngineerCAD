export function workshopEditor({host,read,save,editable,notice}){
  const form=document.createElement('form'),heading=document.createElement('h3');
  heading.textContent='Workshop specifications';form.append(heading);host.append(form);
  const fields=[['number','Drawing number',96],['revision','Drawing revision',32],['generalTolerance','General tolerances',200],
    ['surfaceFinish','Surface finish',200],['treatment','Treatment or coating',200],['specification','Governing specification',200]];
  for(const [key,title,max] of fields){
    const label=document.createElement('label'),entry=document.createElement('input');
    label.textContent=title;entry.name=key;entry.maxLength=max;label.append(entry);form.append(label);
  }
  const submit=document.createElement('button');submit.type='submit';submit.textContent='Save specifications';form.append(submit);
  let busy=false,dirty=false,loaded=null;
  function paint(){
    const snapshot=read(),id=snapshot?.documentId??null,profile=snapshot?.native?.graph.drawingPreferences?.workshop??{};
    if(id!==loaded){loaded=id;dirty=false;}
    for(const [key] of fields){form.elements[key].disabled=busy||!editable();if(!dirty)form.elements[key].value=profile[key]??'';}
    submit.disabled=busy||!editable();
  }
  form.oninput=()=>{dirty=true;};
  form.onsubmit=async event=>{
    event.preventDefault();if(busy||!editable())return;
    const profile=Object.fromEntries(fields.map(([key])=>[key,form.elements[key].value.trim()]).filter(([,value])=>value));
    busy=true;paint();
    try{await save(profile);dirty=false;notice('Workshop specifications saved to the drawing preferences.');}
    catch(error){notice(error.message);}finally{busy=false;paint();}
  };
  paint();return {paint};
}
