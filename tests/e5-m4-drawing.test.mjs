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
 assert.ok(Math.abs(sectionNormal([2,3],[12,4])[0])===0);assert.equal(sectionNormal([2,3],[12,4])[1],1);
 assert.deepEqual(sectionNormal([2,3],[3,13]),[-1,0]);
 const free=sectionNormal([2,3],[12,4],true);assert.ok(free[0]<0);assert.ok(Math.abs(Math.hypot(...free)-1)<1e-12);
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
