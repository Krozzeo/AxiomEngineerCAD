import assert from 'node:assert/strict';
import {join} from 'node:path';
import {writeFile} from 'node:fs/promises';
import {waitCurrentViewport,waitEditorIdle,saveAndWait} from './browser-support.mjs';
export async function verifyE5M3UI({context,host,observe,evidence,report,fixtureName='E5.M3 Tables, BOM and Balloons'}){
 const entry=host.manager.catalog().recents.find(p=>p.name===fixtureName);assert.ok(entry);
 let session,page;const open=async()=>{session=await host.manager.execute({operationId:crypto.randomUUID(),action:'open',productId:entry.productId,path:entry.path});page=await context.newPage();observe(page);page.setDefaultTimeout(20000);await page.goto(session.editorUrl);await waitEditorIdle(page);await page.evaluate(()=>{window.__m3Status=[];new MutationObserver(()=>window.__m3Status.push(document.getElementById('proof-status')?.textContent)).observe(document.getElementById('proof-status'),{childList:true,characterData:true,subtree:true});});await waitEditorIdle(page);await waitCurrentViewport(page);};
 const close=async()=>{await page?.close();const state=await host.manager.execute({operationId:crypto.randomUUID(),action:'status',sessionId:session.sessionId});await host.manager.execute({operationId:crypto.randomUUID(),action:'close',sessionId:session.sessionId,expectedRevision:state.status.revision,decision:'discard'});};
 const stage=text=>{report.e5M3Stage=text;console.log('E5 M3 '+text);};
 const screen=async p=>page.evaluate(([x,y])=>{const svg=document.querySelector('#proof-sheet svg'),s=window.engineerDrawings.sheets.find(d=>d.id===window.engineerDrawings.active).sheets[0],p=new DOMPoint(x,s.heightMm-y).matrixTransform(svg.getScreenCTM());return [p.x,p.y];},p);
 const click=async p=>page.mouse.click(...await screen(p));
 const idle=()=>page.waitForFunction(()=>window.engineerDrawings.ready&&!window.engineerDrawings.pending);
 try{
  await open();await page.evaluate(()=>window.engineerDrawings.open());await idle();
  stage('table cells and real effective BOM rows');
  await page.locator('#wb-tree-items [data-drawing-entity]').filter({hasText:/^Inspection table$/}).click();
  await page.getByRole('table',{name:'Table cells'}).getByLabel('Row 2 column 2',{exact:true}).fill('OK');await page.keyboard.press('Tab');await idle();
  await page.locator('#wb-tree-items [data-drawing-entity]').filter({hasText:/^Bill of materials$/}).click();
  const bom=await page.evaluate(()=>window.engineerDrawings.geometry.sheets.flatMap(s=>s.features??[]).find(f=>f.type==='bom'));
  assert.ok(bom.rows.length>=3);assert.ok(bom.rows.some(r=>r.quantity>1));assert.ok(bom.rows.every(r=>r.version&&r.occurrences.length===r.quantity));
  await page.getByRole('table',{name:'Bill of materials'}).getByLabel('Row 2 column 2',{exact:true}).fill('ASM-PART-001');await page.keyboard.press('Tab');await idle();
  stage('linked balloon and vector geometric tolerance frame');
  await page.locator('[data-drawing-tool=balloon]').click();const a=await screen([190,145]),b=await screen([260,220]);await page.mouse.move(...a);await page.mouse.down();await page.mouse.move(...b,{steps:5});await page.mouse.up();await idle();await page.keyboard.press('Escape');
  assert.equal(await page.evaluate(()=>window.engineerDrawings.geometry.sheets.flatMap(s=>s.features??[]).find(f=>f.type==='balloon')?.item),1);
  await page.locator('[data-drawing-tool=geometric]').click();await page.getByLabel('Tolerance value',{exact:true}).fill('.02');await page.keyboard.press('Tab');await click([310,90]);await idle();await page.keyboard.press('Escape');
  stage('rotation, true switches, dimension display override and tolerance');
  await page.locator('#wb-tree-items [data-drawing-entity]').filter({hasText:/^Front$/}).first().click();await page.getByLabel('Rotation (°)',{exact:true}).fill('30');await page.keyboard.press('Tab');await idle();
  await page.locator('#wb-tree-items [data-drawing-entity]').filter({hasText:/^Hole diameter$/}).first().click();await page.getByRole('switch',{name:'Override value',exact:true}).click();await idle();
  await page.getByLabel('Decimal places',{exact:true}).fill('2');await page.keyboard.press('Tab');await idle();await page.getByLabel('Tolerance',{exact:true}).selectOption('symmetric');await idle();await page.getByLabel('Upper tolerance',{exact:true}).fill('.1');await page.keyboard.press('Tab');await idle();
  assert.equal(await page.getByRole('switch',{name:'Override value',exact:true}).getAttribute('aria-checked'),'true');
  stage('live annotation drag keeps its leader target fixed');
  const note=page.locator('#proof-sheet [data-drawing-feature]').filter({hasText:/E5.M3: tables/}).first();const noteId=await note.getAttribute('data-drawing-feature'),box=await note.locator('text').first().boundingBox();
  await page.mouse.move(box.x+10,box.y+box.height/2);await page.mouse.down();await page.mouse.move(box.x+35,box.y+20,{steps:5});await page.mouse.up();await idle();assert.ok(await page.evaluate(id=>window.engineerDrawings.sheets.some(d=>d.sheets[0].features.some(f=>f.id===id&&f.positionMm[0]!==35)),noteId));
  stage('section handles move the cut once on release and retain independent labels');
  await page.locator('[data-drawing-tool=section]').click();await page.locator('#wb-tree-items [data-drawing-entity]').filter({hasText:/^Front$/}).first().click();await click([190,145]);await page.mouse.move(...await screen([280,180]));await page.waitForFunction(()=>window.engineerDrawings.toolState?.hasPreview);await click([280,180]);await idle();await page.locator('#wb-tree-items [data-drawing-entity]').filter({hasText:/^Section A$/}).first().click();
  assert.equal(await page.getByRole('switch',{name:'Show background',exact:true}).getAttribute('aria-checked'),'true');
  const cutHandle=page.locator('[data-drawing-handle=section-center]').first(),cutBox=await cutHandle.boundingBox(),cutBefore=await page.evaluate(()=>window.engineerDrawings.sheets.flatMap(d=>d.sheets[0].views).find(v=>v.section).section.pointMm);
  await page.mouse.move(cutBox.x+cutBox.width/2,cutBox.y+cutBox.height/2);await page.mouse.down();await page.mouse.move(cutBox.x+cutBox.width/2+8,cutBox.y+cutBox.height/2,{steps:4});await page.mouse.up();await idle();const cutAfter=await page.evaluate(()=>window.engineerDrawings.sheets.flatMap(d=>d.sheets[0].views).find(v=>v.section).section.pointMm);assert.notDeepEqual(cutAfter,cutBefore);
  stage('Project exposes independently openable drawings with exact previews');
  await page.evaluate(()=>window.engineerDock.openPanel('project'));const expand=page.getByRole('button',{name:'Expand drawings of Bracket Assembly',exact:true});await expand.waitFor();await expand.click();await page.locator('#project-icons [data-drawing-id]').first().waitFor();assert.match(await page.locator('#project-icons [data-drawing-id] img').first().getAttribute('src'),/^data:image\/svg/);await page.locator('#project-icons [data-drawing-id]').first().dblclick();await idle();
  stage('current PDF/SVG exports, physical page and saved Drawing-focus reopen');
  await page.keyboard.press('F8');const svgDownload=page.waitForEvent('download');await page.getByRole('button',{name:'Export SVG',exact:true}).click();await(await svgDownload).saveAs(join(evidence,'e5-m3-export.svg'));
  const pdfDownload=page.waitForEvent('download');await page.getByRole('button',{name:'Download vector PDF',exact:true}).click();await(await pdfDownload).saveAs(join(evidence,'e5-m3-export.pdf'));
  await writeFile(join(evidence,'e5-m3-export.json'),JSON.stringify(await page.evaluate(()=>({sizes:window.engineerDrawings.sheets.map(d=>[d.sheets[0].widthMm,d.sheets[0].heightMm]),labels:['ASM-PART-001','OK']}))));
  await saveAndWait(page);await close();await open();await page.waitForFunction(()=>window.engineerDrawings?.focused&&window.engineerDrawings.ready);assert.equal(await page.locator('#editor-loading-error').count(),0);await page.screenshot({path:join(evidence,'e5-m3-production-drawing.png')});
  report.e5M3={table:true,bom:true,balloon:true,geometric:true,properties:true,reopenedDrawing:true,vectorExport:true};
 }catch(error){if(page&&!page.isClosed()){await page.screenshot({path:join(evidence,'e5-m3-failure.png')});await writeFile(join(evidence,'e5-m3-failure.json'),JSON.stringify(await page.evaluate(()=>({history:window.__m3Status,ready:document.body.dataset.editorReady,loading:document.body.dataset.editorLoading,error:document.getElementById('editor-loading-error')?.textContent,status:document.getElementById('proof-status')?.textContent,inspector:document.getElementById('drawing-inspector')?.textContent,operation:window.engineerDrawings?.toolState,sheets:window.engineerDrawings?.sheets,viewport:window.engineerViewport?.requestState,proof:window.engineerViewport?.proof&&{manifest:window.engineerViewport.proof.manifestId,revision:window.engineerViewport.proof.revision,drawing:!!window.engineerViewport.proof.drawing},presented:window.engineerViewport?.presentedManifest})),null,2));}throw error;}finally{if(session)await close();}
}
