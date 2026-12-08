import assert from 'node:assert/strict';
import {join} from 'node:path';
import {waitEditorIdle,waitCurrentViewport,saveAndWait,closeIdleSession} from './browser-support.mjs';
import {sketchDocument} from './browser-sketch.mjs';
export async function verifyTitleBlockUI({context,host,observe,evidence,report,fixtureName='E5.M3 Tables, BOM and Balloons'}){
 const entry=host.manager.catalog().recents.find(p=>p.name===fixtureName);assert.ok(entry);let session,page;
 try{
  session=await host.manager.execute({operationId:crypto.randomUUID(),action:'open',productId:entry.productId,path:entry.path});page=await context.newPage();observe(page);await page.goto(session.editorUrl);await waitEditorIdle(page);await waitCurrentViewport(page);await page.evaluate(()=>window.engineerDrawings.open());await page.waitForFunction(()=>window.engineerDrawings.ready&&!window.engineerDrawings.pending);const initial=await sketchDocument(page),inspector=page.locator('#drawing-inspector');
  await page.locator('#proof-sheet [data-sheet-edge]').dispatchEvent('dblclick');
  assert.equal(await page.locator('#proof-sheet [data-sheet-edge]').getAttribute('stroke'),'#969ca3');
  for(const name of ['Edit frame sketch','Copy frame template','New frame template','Export frame','Import frame'])await inspector.getByRole('button',{name,exact:true}).waitFor();
  await page.locator('#proof-sheet svg > rect').first().dispatchEvent('click');
  assert.equal(await page.evaluate(()=>window.engineerDrawings.titleBlock.active),true);
  const instances=inspector.getByLabel('Title block instance');
  const count=await instances.locator('option').count();
  await inspector.getByRole('button',{name:'Add title block',exact:true}).click();
  assert.equal(await instances.locator('option').count(),count+1);
  await inspector.getByRole('button',{name:'Delete title block',exact:true}).click();
  assert.equal(await instances.locator('option').count(),count);
  const choice=inspector.getByLabel('Title block template');await choice.waitFor({timeout:5000}).catch(async error=>{await page.screenshot({path:join(evidence,'title-block-error.png')});throw Error(error.message+' '+JSON.stringify(await page.evaluate(()=>({status:document.getElementById('proof-status')?.textContent,html:document.getElementById('drawing-inspector')?.innerHTML,active:window.engineerDrawings.titleBlock.active}))));});const options=await choice.locator('option').allTextContents();assert.ok(options.some(s=>s.includes('ISO 7200')));assert.ok(options.some(s=>s.includes('ASME Y14.1')));const current=await page.evaluate(()=>window.engineerDrawings.sheets.find(d=>d.id===window.engineerDrawings.active).sheets[0]);assert.ok(options.filter(s=>/ISO|ASME/.test(s)).every(s=>s.endsWith(current.format)));
  const iso=await choice.locator('option').filter({hasText:'ISO 7200'}).getAttribute('value');await choice.selectOption(iso);await inspector.getByLabel('Title',{exact:true}).fill('TITLE BLOCK TEST');await inspector.getByLabel('Title',{exact:true}).dispatchEvent('change');await inspector.getByRole('button',{name:'Copy template',exact:true}).click();const sketchInspector=page.locator('#edit-sketch-inspector');await sketchInspector.getByLabel('Template name').fill('Owner custom');await sketchInspector.getByLabel('Template name').dispatchEvent('change');
  assert.equal(await page.evaluate(()=>window.engineerSketch.paperActive&&window.engineerSketch.state!==null&&!window.engineerDrawings.sketch.active),true);
  assert.equal(await page.locator('#proof-sheet svg > g').first().getAttribute('opacity'),'.2');await page.locator('[data-operations=Sketch] [data-sketch-tool=line]').first().click();const point=async(x,y)=>page.evaluate(([x,y])=>{const s=window.engineerDrawings.titleBlock.sheet,svg=document.querySelector('#proof-sheet svg'),p=new DOMPoint(x,s.heightMm-y).matrixTransform(svg.getScreenCTM());return [p.x,p.y];},[x,y]);
  const initialEntityCount=await page.evaluate(()=>window.engineerSketch.state?.items.length??0);const a=await point(30,70),b=await point(90,70);await page.mouse.click(...a);await page.mouse.click(...b);await page.waitForFunction(count=>window.engineerSketch.state?.items.length>count,initialEntityCount,{timeout:3000}).catch(async error=>{const diagnostics=await page.evaluate(()=>({mode:window.engineerSketch.view()?.tool,entities:window.engineerSketch.state?.items.length,status:document.querySelector('#proof-status')?.textContent,notice:document.querySelector('#drawing-notice')?.textContent,body:document.body.innerText.slice(-1200)}));throw Error(error.message+' '+JSON.stringify(diagnostics));});
  const line=await page.evaluate(()=>window.engineerSketch.state.items.at(-1));
  assert.ok(Math.abs(line.a[1]-line.b[1])<1e-6);
  await page.locator('[data-sketch-tool=select]').click();
  await page.mouse.move(...await point(90,70));await page.mouse.down();
  await page.mouse.move(...await point(105,77),{steps:6});await page.mouse.up();
  await page.waitForFunction(({id,x})=>window.engineerSketch.state.items.find(e=>e.id===id)?.b[0]>x,{id:line.id,x:line.b[0]+5},{timeout:6000}).catch(async error=>{throw Error('Template drag '+error.message+' '+await page.locator('#edit-sketch-status').textContent()+' '+JSON.stringify(await page.evaluate(()=>window.engineerSketch.state?.items.at(-1))));});
  await page.keyboard.press('Control+z');
  await page.waitForFunction(({id,x})=>Math.abs(window.engineerSketch.state.items.find(e=>e.id===id)?.b[0]-x)<1e-6,{id:line.id,x:line.b[0]},{timeout:6000}).catch(async error=>{const diagnostics=await page.evaluate(id=>({focus:document.activeElement?.id,entity:window.engineerSketch.state?.items.find(e=>e.id===id),status:document.querySelector('#edit-sketch-status')?.textContent}),line.id);throw Error('Template undo '+error.message+' '+JSON.stringify({original:line.b,...diagnostics}));});
  await page.locator('#sketch-dimension-tool').click();await page.mouse.click(...await point(45,70));await page.mouse.click(...await point(45,90));await page.waitForFunction(()=>window.engineerSketch.state?.constraints.some(c=>c.driving&&c.placement),undefined,{timeout:5000});
  await page.locator('#sketch-dimension-tool').click();
  await page.getByRole('button',{name:'Input field',exact:true}).click();await page.mouse.move(...await point(30,60));await page.locator('.template-annotation-preview [data-drawing-feature=tool-preview]').waitFor();await page.mouse.click(...await point(30,60));await inspector.getByLabel('Field label',{exact:true}).fill('Customer');await inspector.getByLabel('Field label',{exact:true}).dispatchEvent('change');
  for(const name of ['Display field label','Bold','Italic','Underline']){
   const toggle=inspector.getByRole('switch',{name,exact:true});
   assert.equal(await toggle.getAttribute('aria-checked'),'false');
   await toggle.click();await toggle.and(inspector.locator('[aria-checked=true]')).waitFor();
   await toggle.click();await toggle.and(inspector.locator('[aria-checked=false]')).waitFor();
  }
  await inspector.getByRole('button',{name:'Done',exact:true}).click();
  await page.locator('[data-operations=Sketch]').getByRole('button',{name:'Note',exact:true}).click();await page.mouse.click(...await point(40,80));await inspector.getByLabel('Note',{exact:true}).fill('Template note');await inspector.getByRole('button',{name:'Apply note'}).click();await page.getByRole('button',{name:'Finish template',exact:true}).click();
  const downloadEvent=page.waitForEvent('download');await inspector.getByRole('button',{name:'Export title block',exact:true}).click();const download=await downloadEvent;assert.ok(download.suggestedFilename().endsWith('.axiom-titleblock'));const file=join(evidence,'owner-template.axiom-titleblock');await download.saveAs(file);
  const chooser=page.waitForEvent('filechooser');await inspector.getByRole('button',{name:'Import title block',exact:true}).click();await (await chooser).setFiles(file);await inspector.getByLabel('Customer',{exact:true}).waitFor();await inspector.getByLabel('Customer',{exact:true}).fill('ACME');await inspector.getByLabel('Customer',{exact:true}).dispatchEvent('change');await inspector.getByRole('button',{name:'Apply',exact:true}).click();await page.waitForFunction(()=>!window.engineerDrawings.titleBlock.active&&window.engineerDrawings.ready&&!window.engineerDrawings.pending,undefined,{timeout:6000}).catch(async error=>{throw Error(error.message+' '+await page.locator('#proof-status').textContent());});
  const after=await sketchDocument(page),s=after.native.graph.drawings.find(d=>d.id===current.drawingId||d.sheets[0].id===current.id).sheets[0];assert.equal(s.titleBlock.template.name,'Owner custom');assert.ok(s.titleBlock.template.annotations.some(f=>f.text==='Template note'));assert.ok(s.titleBlock.template.sketchData.constraints.some(f=>f.driving));assert.ok(Object.values(s.titleBlock.values).includes('ACME'),JSON.stringify({values:s.titleBlock.values,fields:s.titleBlock.template.fields}));assert.deepEqual(after.native.graph.features,initial.native.graph.features);assert.deepEqual(s.views,current.views);assert.deepEqual(s.features,current.features);assert.equal(await page.locator('#proof-sheet [data-dimension-id]').count(),0);
  const customerId=s.titleBlock.template.fields.find(f=>f.label==='Customer').id;
  const fieldInDrawing=id=>page.locator('#proof-sheet [data-title-block] [data-drawing-feature="title-field-'+id+'"]');
  await fieldInDrawing('title').click();
  await page.waitForFunction(()=>document.activeElement?.dataset.titleFieldId==='title');
  await inspector.getByLabel('Title',{exact:true}).fill('Updated before switching fields');
  await fieldInDrawing(customerId).click();
  await page.waitForFunction(id=>document.activeElement?.dataset.titleFieldId===id&&document.activeElement.selectionStart===0&&document.activeElement.selectionEnd===4,customerId);
  await inspector.getByLabel('Title',{exact:true}).fill('CANCELLED');await inspector.getByLabel('Title',{exact:true}).dispatchEvent('change');await inspector.getByRole('button',{name:'Cancel',exact:true}).click();assert.equal((await sketchDocument(page)).revision,after.revision);
  await saveAndWait(page);await page.reload();await waitEditorIdle(page);await page.evaluate(()=>window.engineerDrawings.open());await page.waitForFunction(()=>window.engineerDrawings.ready);assert.ok((await sketchDocument(page)).native.graph.drawings.some(d=>d.sheets[0].titleBlock.template?.name==='Owner custom'));await page.screenshot({path:join(evidence,'title-block.png')});report.titleBlock={templates:true,formatFilter:true,copy:true,draw:true,fields:true,notes:true,portableFile:true,cancel:true,saveReload:true,sourcePreserved:true};
 }finally{await page?.close();if(session)await closeIdleSession(host,session.sessionId);}
}
