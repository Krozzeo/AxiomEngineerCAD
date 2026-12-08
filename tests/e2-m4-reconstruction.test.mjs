import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {drawingEvidence,compareReprojection} from '../src/proof/drawing-evidence.mjs';
import {blank} from '../src/document.mjs';
import {upgrade,hash} from '../src/native/schema.mjs';
import {command} from '../src/commands/domain.mjs';
import {verifyCommand} from '../src/commands/worker.mjs';
import {buildProof} from '../src/proof/kernel.mjs';
import {solveParametric} from '../src/sketch/solver.mjs';

const svg=await readFile(new URL('../app/e2-m4-drawing.svg',import.meta.url),'utf8');
test('SVG evidence asks for missing or conflicting dimensions and refuses active content',()=>{
 assert.throws(()=>drawingEvidence(svg.replace(/.*data-dimension="depth".*\r?\n/,'')),{code:'NeedsClarification'});
 assert.throws(()=>drawingEvidence(svg.replace('>48 mm</text>','>47 mm</text>')),{code:'NeedsClarification'});
 assert.throws(()=>drawingEvidence(svg.replace('</svg>','<script>alert(1)</script>\n</svg>')),{code:'UnsupportedCapability'});
 assert.throws(()=>drawingEvidence(' '.repeat(8193)),{code:'ResourceLimit'});
});

const projectE=await readFile(new URL('../app/project-e-bracket.svg',import.meta.url),'utf8');
test('Project E reconstructs a fully dimensioned L profile and verifies three different bores against both views',async()=>{
 const before=upgrade(blank('Project E')),evidence=drawingEvidence(projectE),after=command(before,'cad.drawing.reconstruct.v1',{svg:projectE});
 const {reprojection,after:proof}=await verifyCommand({before,after});
 assert.equal(reprojection.maxDeviationMm,0);
 assert.equal(reprojection.holeCount,3);
 assert.equal(reprojection.sourceHash,hash(Buffer.from(projectE)));
 assert.equal(reprojection.references.length,14);
 assert.ok(Math.abs(proof.geometry.volumeMm3-(80*56-28*20-Math.PI*(16+25+9))*14)<1e-6);
 assert.equal((await solveParametric(after.native.graph.features[0].data)).remainingDOF,0);
 assert.deepEqual(before.native.graph.features,[]);
 assert.deepEqual(after.native.graph.drawings,[]);
 const body=after.native.graph.features[1],updated=command(after,'cad.feature.update.v1',{featureId:body.id,parameter:'depth',quantity:{value:19,unit:'mm'}});
 const {drawing}=await buildProof(updated);
 assert.equal(drawing.depthDimension.valueMm,19);
 assert.throws(()=>compareReprojection(drawing,evidence),{code:'InvalidGeometry'});
});

test('Project E blocks unspecified hole location, mismatched projections and blind holes without guessing',()=>{
 const source=upgrade(blank('Project E ambiguity'));
 for(const svg of [
  projectE.replace(/^.*data-dimension="h3-y".*\r?\n/m,''),
  projectE.replace('x1="89" y1="155" x2="89" y2="169"','x1="89" y1="155" x2="89" y2="165"'),
  projectE.replace('>28 mm</text>','>25 mm</text>')
 ])assert.throws(()=>command(source,'cad.drawing.reconstruct.v1',{svg}),{code:'NeedsClarification'});
 assert.deepEqual(source.native.graph.features,[]);
});

test('Project E verifies an independently dimensioned two-hole rectangular plate',async()=>{
 const svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 297" data-units="mm" data-scale="1" data-profile="axiom-project-e-v1">
<polygon data-role="top" points="20,80 92,80 92,42 20,42"/>
<rect data-role="front" x="40" y="120" width="72" height="9"/>
<circle data-role="h1" cx="32" cy="67" r="2"/>
<circle data-role="h2" cx="71" cy="56" r="3"/>
<line data-role="h1-left" x1="50" x2="50" y1="120" y2="129"/>
<line data-role="h1-right" x1="54" x2="54" y1="120" y2="129"/>
<line data-role="h2-left" x1="88" x2="88" y1="120" y2="129"/>
<line data-role="h2-right" x1="94" x2="94" y1="120" y2="129"/>
<text data-dimension="width">72 mm</text>
<text data-dimension="height">38 mm</text>
<text data-dimension="depth">9 mm</text>
<text data-dimension="h1-diameter">4 mm</text>
<text data-dimension="h1-x">12 mm</text>
<text data-dimension="h1-y">13 mm</text>
<text data-dimension="h2-diameter">6 mm</text>
<text data-dimension="h2-x">51 mm</text>
<text data-dimension="h2-y">24 mm</text>
</svg>`;
 const before=upgrade(blank('Second drawing')),after=command(before,'cad.drawing.reconstruct.v1',{svg});
 const {reprojection}=await verifyCommand({before,after});
 assert.equal(reprojection.maxDeviationMm,0);
 assert.equal(reprojection.holeCount,2);
});
test('reconstruction preserves the vector source and creates a dimensionally editable exact part',async()=>{
 const before=upgrade(blank('SVG reconstruction')),candidate=command(before,'cad.drawing.reconstruct.v1',{svg});
 const verified=await verifyCommand({before,after:candidate});
 assert.equal(verified.reprojection.maxDeviationMm,0);
 assert.equal(verified.reprojection.sourceHash,hash(Buffer.from(svg)));
 assert.deepEqual(before.native.graph.features,[]);
 assert.equal(candidate.native.graph.features[0].data.constraints.filter(item=>item.driving).length>=6,true);
 assert.ok(Math.abs(verified.after.geometry.volumeMm3-(48*32-Math.PI*16)*12)<1e-6);
 const edited=command(candidate,'cad.feature.update.v1',{featureId:'drawing-extrusion',parameter:'depth',quantity:{value:15,unit:'mm'}});
 const {drawing}=await buildProof(edited);
 assert.equal(drawing.depthDimension.valueMm,15);
 assert.throws(()=>compareReprojection(drawing,drawingEvidence(svg)),{code:'InvalidGeometry'});
 await verifyCommand({before:candidate,after:edited});
 assert.throws(()=>command(candidate,'cad.drawing.reconstruct.v1',{svg}),{code:'UnsupportedCapability'});
});
