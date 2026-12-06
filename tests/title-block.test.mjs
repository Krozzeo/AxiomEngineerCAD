import test from 'node:test';
import assert from 'node:assert/strict';
import {standardTitleBlock,standardTitleBlocks,compatibleTitleBlock,titleBlockSheet,titleBlockFile,readTitleBlockFile,assertTitleBlock} from '../src/drawing/title-block.mjs';
import {validateDrawing,PROFILE} from '../src/drawing/sheets.mjs';
import {renderSheet,renderSheets} from '../src/drawing/vector.mjs';
import {DRAWING_AGENT_POLICY,drawingBudgetCheckpoint} from '../src/workbench/drawing-agent-policy.mjs';
const sheet=()=>({id:'sheet',name:'Test',format:'A4',widthMm:297,heightMm:210,projection:'first-angle',titleBlock:{visible:true,title:'Part',number:'P1',revision:'A'},views:[]});
test('title block templates are portable, format-specific and reject corrupt/foreign references',()=>{
 const s=sheet(),templates=standardTitleBlocks(s);assert.equal(templates.length,2);for(const t of templates){assert.deepEqual(readTitleBlockFile(titleBlockFile(t)),t);assert.ok(compatibleTitleBlock(t,s));assert.equal(compatibleTitleBlock(t,{...s,format:'A3',widthMm:420,heightMm:297}),false);assert.equal(compatibleTitleBlock(t,{...s,widthMm:210,heightMm:297}),false);}
 assert.throws(()=>readTitleBlockFile('{"format":"other","version":1}'));assert.throws(()=>readTitleBlockFile('x'.repeat(2_000_001)));const bad=standardTitleBlock();bad.items[0].points[0][0]=NaN;assert.throws(()=>assertTitleBlock(bad));const cross=standardTitleBlock();cross.annotations=[{id:'n',name:'n',type:'dimension',positionMm:[0,0],references:[{viewId:'model-view',edgeId:'bottom',point:'a'}]}];assert.throws(()=>assertTitleBlock(cross));
});
test('native title blocks preserve source views, instance values and vector/PDF annotations',()=>{
 const s=sheet(),t=standardTitleBlock();t.annotations.push({id:'width',name:'Width',type:'dimension',mode:'horizontal',positionMm:[0,-5],references:[{viewId:'title-block-view',edgeId:'bottom',point:'curve'}],reference:true});s.titleBlock.template=t;s.titleBlock.templates=[structuredClone(t)];s.titleBlock.values={title:'Custom & title',material:'Steel'};const before=structuredClone(s);
 validateDrawing({id:'d',revision:0,profile:PROFILE,definitionId:'part',sheets:[s]},{definitions:[{id:'part'}]},()=>{});const virtual=titleBlockSheet(s);assert.equal(virtual.features.find(f=>f.id==='width').value,180);assert.equal(virtual.features.find(f=>f.id==='width').state,'Resolved');const svg=renderSheet(s,{revision:0}).svg;assert.match(svg,/Custom &amp; title/);assert.match(svg,/180/);assert.match(svg,/data-title-block/);assert.deepEqual(s,before);assert.equal(s.features,undefined);assert.equal(s.views.length,0);const pdf=Buffer.from(renderSheets([s],{revision:0}).pdfBase64,'base64').toString();assert.match(pdf,/Custom & title/);assert.match(pdf,/Steel/);
 const other=structuredClone(s);other.titleBlock.values.title='Other';assert.match(renderSheet(other,{}).svg,/Other/);assert.match(renderSheet(s,{}).svg,/Custom &amp; title/);
});
test('drawing agent reserves review time and distinguishes semantic from visual quality',()=>{
 assert.ok(!drawingBudgetCheckpoint({maxTaskTokens:100,maxRequests:12},20,3));assert.ok(drawingBudgetCheckpoint({maxTaskTokens:100,maxRequests:12},66,3));assert.ok(drawingBudgetCheckpoint({maxTaskTokens:0,maxRequests:12},0,8));assert.ok(!drawingBudgetCheckpoint({},100000,100));for(const phrase of ['manufacturing.inspect','presentation pass','current exported PDF','issueIds']){assert.ok(DRAWING_AGENT_POLICY.includes(phrase),phrase);}
});
