import test from 'node:test';
import assert from 'node:assert/strict';
import {command} from '../src/commands/domain.mjs';
import {composeDrawing} from '../src/drawing/compose.mjs';
import {exactDrawingAudit} from '../src/drawing/quality.mjs';
import {repairDrawing} from '../src/drawing/repair.mjs';
import {workspacePlanningDrawingDemo} from '../src/workspace/planning-demo.mjs';

test('Project D detects and restores a missing grouped bore diameter with exact PDF evidence',async()=>{
  const demo=await workspacePlanningDrawingDemo();
  const source=demo.documents[0][1],drawingId='quality-regression';
  const {document}=await composeDrawing(source,{drawingId,primaryView:'top',views:['front','right','isometric'],sectionThroughCircles:true});
  const sheet=document.native.graph.drawings[0].sheets[0],scope={drawingId,sheetId:sheet.id};
  const diameter=sheet.features.find(f=>f.mode==='diametral');
  assert.ok(diameter);
  const correct=await exactDrawingAudit(document,scope);
  assert.equal(correct.summary.blocking,0,JSON.stringify(correct.issues));
  assert.match(correct.pdfHash,/^[a-f0-9]{64}$/);
  const damaged=command(document,'cad.drawing.sheet.set.v1',{drawingId,sheet:{...sheet,features:sheet.features.filter(f=>f.id!==diameter.id)}});
  const damagedAudit=await exactDrawingAudit(damaged,scope);
  const missing=damagedAudit.issues.filter(i=>i.code==='MissingManufacturingFact'&&i.factId.endsWith(':diameter'));
  assert.equal(missing.length,3);
  const repaired=await repairDrawing(damaged,{...scope,issueIds:missing.map(i=>i.issueId)});
  const repairedAudit=await exactDrawingAudit(repaired.document,scope);
  assert.notEqual(damagedAudit.pdfHash,repairedAudit.pdfHash);
  assert.equal(repairedAudit.summary.blocking,0,JSON.stringify(repairedAudit.issues));
  assert.deepEqual(repaired.document.native.graph.features,source.native.graph.features);
  assert.equal(repairedAudit.manufacturingApproved,false);
});
