import {runWorker} from '../src/lab/jobs.mjs';
import {composeDrawing} from '../src/drawing/compose.mjs';
import {hash} from '../src/native/schema.mjs';
import {resizeCenterlineExtensions} from '../src/drawing/features.mjs';
import {workspacePlanningDrawingDemo} from '../src/workspace/planning-demo.mjs';
import {buildProof} from '../src/proof/kernel.mjs';
import {planarFaceWitnesses} from '../src/drawing/planar-witnesses.mjs';
import {contiguousCircularEdges} from '../app/drawing-circular-selection.mjs';

test('circular selection joins connected arcs without including unrelated or hidden edges',()=>{
 const arc=(id,points,center=[0,0])=>({id,points,circle:{center,radius:1,full:false}});
 const a=arc('a',[[1,0],[0,1]]),b=arc('b',[[0,1],[-1,0]]),c=arc('c',[[-1,0],[0,-1]]);
 const hidden=arc('hidden',[[0,-1],[1,0]]),other=arc('other',[[0,1],[1,1]],[1,1]);
 assert.deepEqual(contiguousCircularEdges({visible:[a,b,c,hidden,other],hiddenEdges:['hidden']},a),[a,b,c]);
});

test('an inclined face uses exact edge-on endpoints even when HLR labels its boundary as a spline',()=>{
 const fact={normal:[Math.SQRT1_2,0,Math.SQRT1_2],vertices:[[-5,3,0],[-5,-3,0],[0,3,-5],[0,-3,-5]]};
 const view={id:'side',frame:{right:[1,0,0],up:[0,0,1],normal:[0,1,0]},projectionOriginMm:[0,0],visible:[
  {id:'slope',sourceType:'BSPLINE_CURVE',points:[[-5,0],[-2.5,-2.5],[0,-5]]},
  {id:'datum',sourceType:'LINE',points:[[-5,0],[-5,-5]]},
 ]};
 const pairs=planarFaceWitnesses(fact,view);
 assert.deepEqual(pairs.map(pair=>[pair.mode,pair.value]).sort(),[['horizontal',5],['vertical',5]]);
 assert.deepEqual(planarFaceWitnesses(fact,{...view,visible:view.visible.slice(1)}),[]);
 assert.deepEqual(planarFaceWitnesses(fact,{...view,frame:{...view.frame,normal:[1,0,0]}}),[]);
});

test('native multi-feature branch can be presented before its first drawing sheet exists',async()=>{
  const demo=await workspacePlanningDrawingDemo(),base=demo.documents[0][1];
  assert.equal(base.native.graph.drawings.length,0);
  assert.ok(base.native.graph.features.filter(feature=>feature.type==='sketch-extrusion').length>1);
  const proof=await buildProof(base);
  assert.equal(proof.drawing,null);
  assert.ok(proof.scene.models[0]?.mesh);
});
import {sectionPreviewView,previewDrawingView} from '../src/drawing/kernel.mjs';
import {breakDimensionLine} from '../src/drawing/dimension-geometry.mjs';
import {drawingGeometryHash,resolveDrawingAliases} from '../src/commands/drawing-previews.mjs';
import {apiReference,assistantApiReference} from '../src/workbench/api-reference.mjs';
import {DEFAULT_DIMENSION_STYLE,validateStyleLibrary} from '../src/drawing/dimension-settings.mjs';
import {drawingModelInventory,drawingPlanAudit} from '../src/drawing/planning.mjs';
import {tableRows} from '../src/drawing/tables.mjs';
import {centerlinePaths} from '../src/drawing/features.mjs';
import {dimensionIntent} from '../src/sketch/dimension-intent.mjs';
import {measure} from '../src/sketch/relation-kinds.mjs';
import {solveParametric} from '../src/sketch/solver.mjs';
import {M5_PROFILE} from '../src/sketch/relations.mjs';
import {dimensionStyle,formatDimensionNumber,DIMENSION_STYLE_SCHEMA} from '../src/drawing/dimension-settings.mjs';
import {validate} from 'axiom-platform/tools';
import {extrusionDemo} from '../src/extrusion/demo.mjs';
import {command} from '../src/commands/domain.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {dimensionValue,annotationState} from '../src/drawing/features.mjs';
import {angularSector,dimensionLabel,sectionNormal,deviationLabels} from '../src/drawing/style.mjs';
import {renderSheet} from '../src/drawing/vector.mjs';
const line=(id,points)=>({id,sourceType:'LINE',points});
const view={id:'v',originMm:[0,0],scale:[1,1],bounds:[0,0,10,10],visible:[],hidden:[]};
const sheet={widthMm:100,heightMm:100,titleBlock:{visible:false},views:[],features:[]};
test('linear cylindrical dimensions accept projected points and retain real distance',()=>{
 const a={view,edge:line('e',[[0,0],[10,0]]),point:[0,0],reference:{point:'a'}};
 const b={...a,point:[10,0],reference:{point:'b'}};
 const value=dimensionValue('cylindrical',[a,b]);assert.equal(value.value,10);assert.equal(value.prefix,'Ø');
 assert.equal(dimensionLabel({},value),'Ø10.000');assert.equal(dimensionLabel({decimals:2},{value:10}),'10.00');
});
test('angular sector uses the pointer quadrant and is invariant under line direction',()=>{
 const a=[[0,0],[10,0]],b=[[0,0],[10,10]];
 assert.ok(Math.abs(angularSector(a,b,[5,2]).value-45)<1e-8);
 assert.ok(Math.abs(angularSector(a,b,[-2,5]).value-135)<1e-8);
 assert.ok(Math.abs(angularSector([...a].reverse(),b,[-2,5]).value-135)<1e-8);
 assert.equal(angularSector(a,[[0,1],[10,1]],[0,2]),null);
 const v={...view,visible:[line('a',a),line('b',b)]},f={type:'dimension',mode:'angle',positionMm:[-2,5],references:['a','b'].map(edgeId=>({viewId:'v',edgeId,point:'curve'}))};
 assert.ok(Math.abs(annotationState(f,[v]).value-135)<1e-8);
});
test('radial leaders end on the perimeter instead of starting at the selected curve endpoint',()=>{
 const edge={id:'circle',sourceType:'CIRCLE',points:[[5,0],[0,5],[-5,0]],circle:{center:[0,0],radius:5}},v={...view,visible:[edge]},f={id:'radius',name:'Radius',type:'dimension',mode:'radial',positionMm:[0,15],references:[{viewId:'v',edgeId:'circle',point:'curve'}]};
 const result=renderSheet({...sheet,views:[v],features:[f]},{});
 assert.match(result.svg,/M0 5L0 15/);assert.match(result.svg,/R5.000/);
});

test('section direction snaps near axes and Ctrl preserves the actual angle',()=>{
 assert.deepEqual(sectionNormal([2,3],[12,4]),[1,0]);
 assert.deepEqual(sectionNormal([2,3],[3,13]),[0,1]);
 const free=sectionNormal([2,3],[12,4],true);assert.ok(free[0]>0&&free[1]>0);assert.ok(Math.abs(Math.hypot(...free)-1)<1e-12);
 assert.equal(sectionNormal([2,3],[2,3]),null);
});

test('deviation tolerances preserve text and blank slots and render vertically',()=>{
 const f={id:'dim',type:'dimension',name:'D',positionMm:[20,20],references:[],state:'Resolved',value:10,tolerance:{mode:'deviation',upper:'H7',lower:''}};
 assert.deepEqual(deviationLabels(f),{upper:'H7',lower:''});
 const result=renderSheet({...sheet,features:[f]},{});assert.match(result.svg,/data-dimension-tolerance="stacked"/);assert.match(result.svg,/>H7</);assert.doesNotMatch(result.svg,/>[^<]* \/ [^<]*</);
});

test('document, type and local styles inherit at property level without changing measured values',()=>{
 const prefs={dimensionStyle:{decimals:2,units:'in',textHeight:4},dimensionTypes:{diametral:{decimals:4}}},f={mode:'diametral',customDimension:true,dimensionStyle:{textHeight:5}};
 let style=dimensionStyle(f,prefs);assert.equal(style.decimals,4);assert.equal(style.textHeight,5);assert.equal(formatDimensionNumber(25.4,style),'1.0000');
 style=dimensionStyle({...f,customDimension:false},prefs);assert.equal(style.textHeight,4);assert.equal(formatDimensionNumber(25.4,{...style,units:'mm',decimals:3,separator:','}),'25,400');
 assert.throws(()=>validate(DIMENSION_STYLE_SCHEMA,{decimals:9}));assert.throws(()=>validate(DIMENSION_STYLE_SCHEMA,{lineColor:'red;display:none'}));
});
test('drawing style settings persist through real native commands and preserve projection',async()=>{
 let d=await extrusionDemo();d=command(d,'cad.drawing.settings.set.v1',{projection:'third-angle'});d=command(d,'cad.drawing.settings.set.v1',{dimensionStyle:{decimals:2,units:'in'},dimensionTypes:{radial:{prefix:'RADIUS '}}});
 assert.equal(d.native.graph.drawingPreferences.projection,'third-angle');assert.equal(d.native.graph.drawingPreferences.dimensionStyle.units,'in');assert.equal(d.native.graph.drawingPreferences.dimensionTypes.radial.prefix,'RADIUS ');
 assert.throws(()=>command(d,'cad.drawing.settings.set.v1',{dimensionStyle:{textHeight:-1}}));
});

test('sketch supplementary sector preserves the actual line directions in the solver',async()=>{
 const entities=[{id:'a',type:'line',a:[0,0],b:[10,0],construction:false},{id:'b',type:'line',a:[0,0],b:[10,10],construction:false}],refs=entities.map(e=>({entityId:e.id,role:'entity'})),c={id:'angle',...dimensionIntent(entities,refs,'angle',{x:-2,y:5})};
 assert.equal(c.angleSupplementary,true);assert.ok(Math.abs(c.value-Math.PI*.75)<1e-9);assert.ok(Math.abs(measure(entities,c)-c.value)<1e-9);
 const result=await solveParametric({profile:M5_PROFILE,plane:'XY',entities,constraints:[c]});assert.equal(result.valid,true);for(let i=0;i<entities.length;i++)for(const key of ['a','b'])assert.ok(Math.hypot(...result.entities[i][key].map((x,k)=>x-entities[i][key][k]))<1e-6);
});

test('BOM display names and visible columns preserve the underlying version identity',()=>{
 const f={type:'bom',visibleColumns:[0,2,5],rows:[{key:'k',item:1,code:'part',name:'Bracket',quantity:2,material:'Steel',version:'sha256:immutable',versionName:'Production A',policy:'Pinned'}]};assert.deepEqual(tableRows(f),[['Item','Name','Version'],['1','Bracket','Production A']]);assert.equal(f.rows[0].version,'sha256:immutable');
});
test('pitch centerlines pass through hole centers and keep radial dash anchors',()=>{
 const circles=[[10,0],[0,10],[-10,0]].map(center=>({circle:{center,radius:1},points:[center]})),paths=centerlinePaths(circles,'circular');
 assert.equal(paths.filter(p=>p.axisCenter).length,3);for(const p of paths.filter(p=>p.shortDash))for(const point of p)assert.ok(Math.abs(Math.hypot(...point)-10)<1e-8);
 assert.ok(centerlinePaths(circles.slice(0,1),'circular-center',[0,0]).length>1);assert.throws(()=>centerlinePaths(circles.slice(0,2),'circular'));
});
test('planning audit reports incomplete output and never certifies manufacturing',async()=>{
 const d=await extrusionDemo(),rows=drawingModelInventory(d),audit=drawingPlanAudit(d);assert.ok(rows.some(r=>r.kind==='feature'));assert.ok(rows.some(r=>r.kind==='parameter'));assert.ok(audit.warnings.some(w=>w.code==='NoSheets'));assert.equal(audit.completenessProven,false);assert.equal(audit.manufacturingApproved,false);
});

test('empty notes are removed by the native sheet transaction, including API edits',async()=>{
 const base=await extrusionDemo(),s={id:'sheet-empty',name:'Notes',format:'A4',widthMm:297,heightMm:210,titleBlock:{visible:false,title:'Notes',number:'',revision:''},projection:'first-angle',views:[],features:[{id:'empty',type:'note',name:'Empty',positionMm:[0,0],text:'  ',references:[]},{id:'note',type:'note',name:'Text',positionMm:[0,0],text:'Keep',references:[]}]};
 let d=command(base,'cad.drawing.sheet.set.v1',{drawingId:'drawing',sheet:s});assert.deepEqual(d.native.graph.drawings[0].sheets[0].features.map(f=>f.id),['note']);d=command(d,'cad.drawing.sheet.patch.v1',{drawingId:'drawing',patch:{fields:{},featureChanges:[{id:'note',fields:{text:''}}]}});assert.equal(d.native.graph.drawings[0].sheets[0].features.length,0);
});

test('advanced formatting preserves fixed decimals and handles carry, fractions and alternate angular units',()=>{
 const s=DEFAULT_DIMENSION_STYLE;assert.equal(formatDimensionNumber(25.4,{...s,units:'in',numericFormat:'fractional'}),'1');assert.equal(formatDimensionNumber(38.1,{...s,units:'in',numericFormat:'fractional'}),'1 1/2');assert.equal(formatDimensionNumber(304.8+25.4*1.5,{...s,numericFormat:'architectural'}),`1' 1 1/2"`);assert.equal(formatDimensionNumber(89.99999999,{...s,angularFormat:'dms',angularDecimals:2},true),`90° 00' 0.00"`);assert.equal(formatDimensionNumber(180,{...s,dualAngularUnits:'rad',dualAngularDecimals:3,dualShowUnits:true},true,true),'3.142rad');assert.equal(formatDimensionNumber(-.0000001,s),'0.000');
});
test('named style library retains stable identities and clear-local applies atomically',async()=>{
 let d=await extrusionDemo();const lib={profile:'E5.M4-dimension-styles/1',activeId:'shop',items:[{id:'shop',name:'Shop standard',values:{decimals:2,units:'mm'}}]};d=command(d,'cad.drawing.settings.set.v1',{styleLibrary:lib});assert.equal(dimensionStyle({},d.native.graph.drawingPreferences).decimals,2);d=command(d,'cad.drawing.styles.apply.v1',{clearLocalOverrides:true});assert.equal(d.native.graph.drawingPreferences.styleLibrary.items[0].id,'shop');assert.throws(()=>validateStyleLibrary({...lib,activeId:'deleted'}));assert.throws(()=>validateStyleLibrary({...lib,items:[lib.items[0],lib.items[0]]}));
});

test('short preview aliases persist actual exact IDs and reject changed models or views',async()=>{
 const d=await extrusionDemo(),job='00000000-0000-4000-8000-000000000001',v={...view,orientation:'top',visible:[line('actual-stable-edge',[[0,0],[10,0]])]},artifact={geometryHash:drawingGeometryHash(d),text:JSON.stringify({view:v})},input={sheet:{views:[v],features:[{references:[{viewId:'v',edgeId:'@preview:'+job+':0',point:'a'}]}]}},resolved=resolveDrawingAliases(input,d,()=>artifact);assert.equal(resolved.sheet.features[0].references[0].edgeId,'actual-stable-edge');assert.ok(input.sheet.features[0].references[0].edgeId.startsWith('@preview:'));
 const changed=structuredClone(d);changed.native.graph.parameters[0].value+=1;assert.throws(()=>resolveDrawingAliases(input,changed,()=>artifact),/changed/);assert.throws(()=>resolveDrawingAliases({...input,sheet:{...input.sheet,views:[{...v,orientation:'front'}]}},d,()=>artifact),/does not match the geometry/);
 const renamed={...v,id:'final-view'},renamedInput={sheet:{views:[renamed],features:[{references:[{viewId:renamed.id,edgeId:'@preview:'+job+':0',point:'a'}]}]}};
 assert.equal(resolveDrawingAliases(renamedInput,d,()=>artifact).sheet.features[0].references[0].edgeId,'actual-stable-edge');
});
test('assistant construction schema is compact without weakening the public API',()=>{
 const full=apiReference('cad.drawing.sheet.set.v1'),compact=assistantApiReference('cad.drawing.sheet.set.v1');assert.ok(JSON.stringify(compact).length<JSON.stringify(full).length*.8);assert.ok(full.schema.properties.sheet.properties.features.items.properties.dimensionStyle);assert.equal(JSON.stringify(compact.schema).includes('dimensionStyle'),false);
});

test('native cut preview derives orthonormal axes and reveals actual Project D bores',async()=>{
 const demo=await workspacePlanningDrawingDemo(),base=demo.documents[0][1],v={id:'top',name:'Top',orientation:'top',originMm:[100,100],scale:[1,1],hiddenLines:false,border:false},d=command(base,'cad.drawing.sheet.set.v1',{drawingId:'D',sheet:{id:'s',name:'D',format:'A3',widthMm:420,heightMm:297,projection:'first-angle',titleBlock:{visible:true,title:'D',number:'D',revision:'A'},views:[v]}}),input={baseViewId:'top',viewId:'section',label:'A',pointMm:[0,13],normal2D:[0,1],side:1,originMm:[250,100],scale:[1,1]},cut=await sectionPreviewView(d,input),proof=await previewDrawingView(d,cut);assert.ok(proof.view.visible.length>4);assert.ok(proof.view.sectionHatch.length>=3);assert.ok(Math.abs(cut.direction.reduce((n,x,i)=>n+x*cut.right[i],0))<1e-10);const oblique=await sectionPreviewView(d,{...input,normal2D:[Math.SQRT1_2,Math.SQRT1_2]});assert.ok(Math.abs(Math.hypot(...oblique.direction)-1)<1e-10);await assert.rejects(()=>sectionPreviewView(d,{...input,normal2D:[2,0]}),/unit/);await assert.rejects(()=>sectionPreviewView(d,{...input,baseViewId:'missing'}),/parent/);
});
test('dimension line gaps split only real crossings and keep endpoints',()=>{
 const segments=breakDimensionLine([0,0],[10,0],[[[5,-2],[5,2]]],2);assert.deepEqual(segments,[[[0,0],[4,0]],[[6,0],[10,0]]]);assert.deepEqual(breakDimensionLine([0,0],[10,0],[[[0,1],[10,1]]],2),[[[0,0],[10,0]]]);
});

test('connected centerline extensions scale all arms proportionally and Shift mirrors only the selected pair',()=>{const paths=[[[0,0],[10,0]],[[0,0],[0,20]],[[0,0],[30,0]]],f={overlength:[1,2,3,4]},scaled=resizeCenterlineExtensions(f,paths,0,6,{scale:true});assert.deepEqual(scaled,[7,9,16,18,17,19]);const mirrored=resizeCenterlineExtensions(f,paths,4,2,{mirror:true});assert.deepEqual(mirrored,[1,2,3,4,3,4]);});

test('BOM project properties stay associative unless text overrides are explicitly enabled',()=>{const f={type:'bom',customRows:false,rows:[{key:'k',item:1,code:'A',name:'Updated source',quantity:2,material:'Steel',versionName:'V2',policy:'Latest'}],rowEdits:[{key:'k',name:'Old override',notes:'Inspect'}]};assert.equal(tableRows(f)[1][2],'Updated source');assert.equal(tableRows(f)[1][7],'Inspect');assert.equal(tableRows({...f,customRows:true})[1][2],'Old override');});

test('semantic composition resolves Project D and independent spacing holdout without changing the solid',async()=>{const demo=await workspacePlanningDrawingDemo(),base=demo.documents[0][1],input={drawingId:'review',format:'A3',primaryView:'top',views:['front','right','isometric'],sectionThroughCircles:true,dimensions:['overall-width','overall-height','thickness','profile-edges','circular-diameters','circular-locations','circular-spacing','arc-radii','chamfers']};for(const span of [40,30]){const source=span===40?base:command(base,'cad.parameter.set.v1',{parameter:{id:'hole-span',name:'HoleSpan',unit:'mm',definitionId:null,expression:'30 mm',description:'Independent spacing holdout'}}),before=hash(source),result=await composeDrawing(source,input);assert.equal(hash(source),before);assert.deepEqual(result.document.native.graph.features,source.native.graph.features);assert.equal(result.plan.views,5);assert.equal(result.plan.audit.summary.blocking,0);assert.ok(result.plan.audit.summary.facts>=20);assert.equal(result.plan.warnings.length,0);assert.equal(result.plan.manufacturingApproved,false);const p=await import('../src/drawing/kernel.mjs').then(m=>m.buildDrawingSheets(result.document)),dimensions=p.sheets[0].features;assert.ok(dimensions.every(f=>f.state==='Resolved'));assert.equal(dimensions.find(f=>f.name==='Circular pattern span').value,span);assert.equal(dimensions.find(f=>f.name==='First circular center Y').value,7);await assert.rejects(()=>composeDrawing(result.document,input),/identity/);}});
test('noncollinear circular centers can be dimensioned independently and preserve source bytes',async()=>{const demo=await workspacePlanningDrawingDemo(),base=demo.documents[0][1];base.native.graph.features=base.native.graph.features.slice(0,base.native.graph.features.findIndex(f=>f.id==='first-hole')+1);let source=base;for(const [i,center]of [[10,30],[50,7]].entries()){const sketchId='independent-profile-'+i;source=command(source,'cad.sketch.create.v1',{sketchId,definitionId:'definition-main',name:sketchId,profile:M5_PROFILE,plane:{kind:'datum',role:'xy'}});source=command(source,'cad.sketch.entity.add.v1',{sketchId,unit:'mm',entity:{id:'independent-hole-'+i,type:'circle',center,radius:2,construction:false}});source=command(source,'cad.extrusion.create.v1',{featureId:'independent-cut-'+i,sketchId,name:'Independent hole',depthMm:12,reverse:false,operation:'cut',baseFeatureId:i?'independent-cut-0':'first-hole'});}const before=hash(source);const result=await composeDrawing(source,{drawingId:'independent',format:'A3',primaryView:'top',views:['front','right']});const {exactDrawingAudit}=await import('../src/drawing/quality.mjs');const audit=await exactDrawingAudit(result.document,{drawingId:'independent'});const locations=audit.coverage.filter(f=>['location-u','location-v'].includes(f.kind));assert.ok(locations.length>=6);assert.ok(locations.every(f=>f.status!=='missing'),JSON.stringify(locations));assert.equal(hash(source),before);});

test('composition runs through the actual isolated command worker and returns a verified candidate',async()=>{const demo=await workspacePlanningDrawingDemo(),document=demo.documents[0][1],{result}=await runWorker('drawing-compose',{document,input:{drawingId:'worker-review',format:'A3',primaryView:'top',views:['front','right','isometric'],sectionThroughCircles:true,dimensions:['overall-width','overall-height','thickness','circular-diameters','circular-locations','circular-spacing','arc-radii','chamfers']}});assert.ok(result.candidate);assert.equal(result.plan.views,5);assert.ok(result.plan.dimensions>=8);assert.equal(result.candidate.native.graph.drawings.length,1);assert.equal(document.native.graph.drawings.length,0);});

test('a parameter-linked chamfer retains measured semantics and mandatory angle precision',()=>{const e={id:'chamfer',sourceType:'LINE',points:[[0,1],[1,0]],chamfer:{mode:'distance-angle',distanceMm:1,angleDeg:45}},v={...view,visible:[e]},f={type:'dimension',mode:'chamfer',parameterId:'c',positionMm:[20,20],references:[{viewId:'v',edgeId:'chamfer',point:'curve'}]},state=annotationState(f,[v],[{id:'c',unit:'mm',value:1}]);assert.equal(state.state,'Resolved');assert.equal(state.chamfer.angleDeg,45);assert.equal(dimensionLabel(f,state),'1.000 × 45.000°');});
