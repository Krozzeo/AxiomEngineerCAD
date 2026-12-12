import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtemp,readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {renderSheets} from '../src/drawing/vector.mjs';
import {blank} from '../src/document.mjs';
import {upgrade} from '../src/native/schema.mjs';
import {sketchDocument} from './browser-sketch.mjs';
import {closeIdleSession,waitCurrentViewport,waitEditorIdle} from './browser-support.mjs';

const drawingName='Two-page plate.pdf';
const words=['48 mm width, 32 mm height, 18 mm X, 12 mm Y, Ø8 mm THRU','12 mm thickness'];
const note='Place overall dimensions outside the outline.';
const editedNote='Prefer exterior dimensions and readable leaders.';
const outputText=text=>({type:'message',role:'assistant',content:[{type:'output_text',text}]});
const call=(name,args)=>({type:'function_call',name,call_id:crypto.randomUUID(),arguments:JSON.stringify(args)});
function fixturePdf(){
  const sheets=words.map((text,index)=>({id:'source-'+index,name:'Source '+index,format:'A4',widthMm:210,heightMm:297,views:[],
    titleBlock:{visible:false},features:[{id:'dimensions',type:'note',name:'Dimensions',positionMm:[20,150],references:[],text}]}));
  return Buffer.from(renderSheets(sheets,{revision:0}).pdfBase64,'base64');
}
async function transfer(page,locator,kind,{name,type,bytes}){
  const target=page.locator(locator);
  await target.evaluate((node,{kind,name,type,base64})=>{
    const data=new DataTransfer(),bytes=Uint8Array.from(atob(base64),c=>c.charCodeAt(0));
    data.items.add(new File([bytes],name,{type}));
    node.dispatchEvent(kind==='paste'?new ClipboardEvent('paste',{bubbles:true,cancelable:true,clipboardData:data}):
      new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer:data}));
  },{kind,name,type,base64:bytes.toString('base64')});
}
export async function verifyDrawingAttachmentsUI({context,host,observe,report}){
  const ai=host.manager.ai,old={provider:ai.provider,verified:ai.verified,defaults:ai.defaults};
  const entry=host.manager.catalog().recents.find(item=>item.name==='E5.M5 Project E — Drawing to Model');
  assert.ok(entry);
  const pdf=fixturePdf(),svg=await readFile(new URL('../app/project-e-bracket.svg',import.meta.url));
  const hash=createHash('sha256').update(pdf).digest('hex'),seenPages=[];
  const citation=(quote,page=1)=>({source:hash,page,quote});
  const measured=(mm,quote,page)=>({...citation(quote,page),mm});
  const measurements={width:measured(48,'48 mm width'),height:measured(32,'32 mm height'),thickness:measured(12,'12 mm thickness',2),notch:null,
    holes:[{diameter:measured(8,'Ø8 mm'),x:measured(18,'18 mm X'),y:measured(12,'12 mm Y'),through:citation('Ø8 mm THRU')}]};
  let didModel=false,didDraw=false,sawBank=false,analysis=0,session,page;
  ai.provider={id:'openai',key:'synthetic-attachment-test',config:{},async request(path,{body}){
    if(path==='/models')return {data:[{id:'gpt-5.6-luna'}]};
    const respond=out=>({status:'completed',output:[out],usage:{total_tokens:10}});
    assert.equal(path,'/responses');assert.equal(body.store,false);
    if(body.instructions.startsWith('Read the supplied engineering drawing page')){
      const [text,image]=body.input[0].content;
      const source=JSON.parse(text.text);
      assert.equal(image.type,'input_image');assert.match(image.image_url,/^data:image\/jpeg;base64,/);
      if(body.instructions.includes('reusable drawing conventions')){
        assert.equal(source.file,'style.svg');analysis++;
        return respond(outputText(JSON.stringify({family:'prismatic',notes:note,suggestions:{format:'A3',pageOrientation:'landscape'}})));
      }
      assert.equal(source.file,drawingName);
      assert.ok(source.literalText.includes(words[source.page-1]),JSON.stringify(source));
      seenPages.push(source.page);
      return respond(outputText(words[source.page-1]));
    }
    if(body.tools.some(tool=>tool.name==='propose_plan'))return respond(call('propose_plan',
      didModel?{summary:'Create an associative drawing with the project conventions.',deliverable:'drawing',purpose:'nominal-review'}:
        {summary:'Rebuild the 48 × 32 × 12 mm plate with its Ø8 through-hole.',deliverable:'model',purpose:'nominal-review'}));
    if(body.tools.some(tool=>tool.name==='reconstruct_read_plate')&&!didModel){
      didModel=true;return respond(call('reconstruct_read_plate',measurements));
    }
    if(didModel&&!didDraw&&body.tools.some(tool=>tool.name==='compose_sheet')){
      const input=body.input.filter(item=>item.role==='user'&&typeof item.content==='string');
      sawBank=input.some(item=>item.content.includes(editedNote));
      assert.ok(sawBank,'Source conventions must reach the drawing model');
      didDraw=true;return respond(call('compose_sheet',{drawingId:'styled-from-bank',format:null,pageOrientation:null,sectionThroughCircles:null}));
    }
    return respond(outputText('The proposal is ready for review.'));
  }};
  ai.verified=true;ai.defaults={model:'gpt-5.6-luna',reasoning:'medium'};ai.changed();
  try{
    const folder=await mkdtemp(join(host.manager.root,'drawing-attachments-'));
    const path=join(folder,'project.engineer-provisional.json');
    await writeFile(path,JSON.stringify(upgrade(blank('Attachment reconstruction'))));
    session=await host.manager.execute({operationId:crypto.randomUUID(),action:'open',productId:entry.productId,path});
    page=await context.newPage();observe(page);await page.goto(session.editorUrl);await waitEditorIdle(page);
    await page.evaluate(()=>window.engineerDock.set(window.engineerDock.value()));
    await page.locator('#config-menu summary').click();
    await page.getByRole('button',{name:'Config AI assistant',exact:true}).click();
    await page.locator('#ai-config-dialog').getByRole('button',{name:'Reference Bank',exact:true}).click();
    const bank=page.locator('#reference-bank-content');
    await bank.getByLabel('Reference drawings',{exact:true}).and(bank.locator('input')).setInputFiles({name:'style.svg',mimeType:'image/svg+xml',buffer:svg});
    await bank.getByRole('button',{name:'style.svg'}).waitFor();
    assert.equal(analysis,0,'Adding a file stores it locally');
    await bank.getByRole('button',{name:'Analyze with AI'}).click();
    await bank.getByText('Analysis saved.',{exact:false}).waitFor();
    assert.equal(await bank.getByRole('textbox',{name:'Reference notes'}).inputValue(),note);
    await bank.getByRole('textbox',{name:'Reference notes'}).fill(editedNote);
    await bank.getByRole('button',{name:'Save notes'}).click();
    await bank.getByText('Reference Bank updated.',{exact:true}).waitFor();
    await page.locator('#panels-menu summary').click();
    await page.locator('[data-open-panel=reference-bank]').click();
    assert.equal(await bank.getByRole('textbox',{name:'Reference notes'}).inputValue(),editedNote);
    await page.getByRole('button',{name:'AI Assistant',exact:true}).click();
    const chat=page.locator('#assistant-content'),message=chat.getByRole('textbox',{name:'Message to AI Assistant'});
    const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X0i0AAAAASUVORK5CYII=','base64');
    await transfer(page,'#assistant-content textarea','paste',{name:'clipboard.png',type:'image/png',bytes:png});
    await chat.getByRole('button',{name:'Remove clipboard.png'}).click();
    await transfer(page,'#assistant-content','drop',{name:'dropped.svg',type:'image/svg+xml',bytes:svg});
    await chat.getByRole('button',{name:'Remove dropped.svg'}).click();
    await chat.getByRole('button',{name:'Attach file',exact:true}).waitFor();
    await chat.locator('input[type=file]').setInputFiles({name:drawingName,mimeType:'application/pdf',buffer:pdf});
    await message.fill('Build the part from both pages.');await message.press('Enter');
    await chat.getByRole('button',{name:'Apruebo',exact:true}).waitFor({timeout:25000});
    assert.deepEqual(seenPages,[1,2]);
    assert.deepEqual((await sketchDocument(page)).native.graph.features,[]);
    await chat.getByRole('button',{name:'Apruebo',exact:true}).click();
    await chat.getByRole('button',{name:'Exit preview',exact:true}).waitFor({timeout:30000});
    await page.waitForFunction(()=>window.engineerViewport.proof?.proposalId&&window.engineerViewport.proof?.exact?.volumeMm3>0);
    assert.deepEqual((await sketchDocument(page)).native.graph.drawings,[]);
    await page.waitForFunction(()=>!document.querySelector('#assistant-content [data-apply]').disabled);
    await chat.getByRole('button',{name:'Apply',exact:true}).click();
    await page.waitForFunction(()=>window.engineerViewport.proof?.revision===1&&!window.engineerViewport.proof.proposalId);
    await waitCurrentViewport(page);
    const model=await sketchDocument(page);
    assert.equal(model.native.graph.features[1].data.depthMm,12);
    assert.deepEqual(model.native.graph.drawings,[]);
    await message.fill('Draw the new model using Reference Bank.');await message.press('Enter');
    await chat.getByRole('button',{name:'Apruebo',exact:true}).click();
    await chat.getByRole('button',{name:'Exit preview',exact:true}).waitFor({timeout:35000});
    await page.waitForFunction(()=>window.engineerViewport.proof?.proposalId&&window.engineerViewport.proof.drawing?.sheets?.[0]?.format==='A3');
    assert.ok(sawBank);
    assert.equal(await page.evaluate(()=>window.engineerViewport.proof.drawing.sheets[0].widthMm),420);
    report.drawingAttachments={pdfPages:seenPages,clipboard:true,dropped:true,editableModel:true,isolated:true,referenceNotes:true,referenceFormat:true};
  }catch(error){
    if(page)error.message+=' | '+await page.locator('#ai-chat-error').textContent().catch(()=> '');
    throw error;
  }finally{
    await page?.close();
    if(session)await closeIdleSession(host,session.sessionId);
    Object.assign(ai,old);ai.changed();
  }
}
