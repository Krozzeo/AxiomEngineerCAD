import test from 'node:test';
import assert from 'node:assert/strict';
import {sectionNormal,sectionLine,sectionPlacementFrame,paperBounds,dimensionLabel} from '../src/drawing/style.mjs';
import {clipDetail} from '../src/drawing/features.mjs';
import {dimensionStyle,localDimensionOverrides,toleranceLabels} from '../src/drawing/dimension-settings.mjs';

test('section pointer indicates projection direction while its cut stays perpendicular',()=>{
 const normal=sectionNormal([2,3],[12,4]),view={originMm:[0,0],scale:[1,1],bounds:[-5,-5,5,5]},line=sectionLine(view,{pointMm:[2,3],normal2D:normal});
 assert.deepEqual(normal,[1,0]);assert.equal(line.a[0],2);assert.equal(line.b[0],2);assert.ok(line.a[1]<3&&line.b[1]>3);
 const free=sectionNormal([0,0],[10,3],true),cut=sectionLine(view,{pointMm:[0,0],normal2D:free});assert.ok(Math.abs((cut.b[0]-cut.a[0])*10+(cut.b[1]-cut.a[1])*3)<1e-9);
});
test('section camera obeys first/third-angle projection and the rolled parent frame',()=>{
 const frame={normal:[0,0,1],right:[1,0,0]},first=sectionPlacementFrame(frame,[1,0],'first-angle'),third=sectionPlacementFrame(frame,[1,0],'third-angle');
 assert.ok(first.direction.every((x,i)=>Math.abs(x-[-1,0,0][i])<1e-12));assert.ok(first.right.every((x,i)=>Math.abs(x-[0,0,1][i])<1e-12));assert.equal(first.side,1);assert.ok(third.direction.every((x,i)=>Math.abs(x-[1,0,0][i])<1e-12));assert.ok(third.right.every((x,i)=>Math.abs(x-[0,0,-1][i])<1e-12));assert.equal(third.side,-1);
 const rolled=sectionPlacementFrame({normal:[0,-1,0],right:[1,0,0]},[1,0],'first-angle',90);assert.ok(Math.abs(rolled.right[0])<1e-9);assert.ok(Math.abs(rolled.right[1])<1e-9);assert.ok(Math.abs(rolled.right[2]+1)<1e-9);
 for(const n of [[1,2],[-3,1],[2,-4],[-3,-2]])for(const projection of ['first-angle','third-angle']){const p=sectionPlacementFrame(frame,n,projection,37);assert.ok(Math.abs(Math.hypot(...p.direction)-1)<1e-12);assert.ok(Math.abs(Math.hypot(...p.right)-1)<1e-12);assert.ok(Math.abs(p.direction.reduce((s,x,i)=>s+x*p.right[i],0))<1e-12);}
});
test('rectangular detail retains the declared empty margins instead of its tight geometry bounds',()=>{
 const clipped=clipDetail({visible:[{id:'line',sourceType:'LINE',points:[[0,0],[10,0]]}],hidden:[]},{kind:'rectangle',a:[-5,-3],b:[15,8]});
 assert.deepEqual(clipped.bounds,[-10,-5.5,10,5.5]);assert.deepEqual(clipped.visible[0].points,[[-5,-2.5],[5,-2.5]]);assert.deepEqual(paperBounds({...clipped,originMm:[70,50],scale:[3,1]}),[40,33.5,100,66.5]);
});
test('quick dimension overrides remain local when advanced settings are closed',()=>{
 const preferences={dimensionStyle:{decimals:3,font:'Times',toleranceMode:'none'}},feature={mode:'diametral',customDimension:false,dimensionStyle:{decimals:1,font:'Courier',arrowPlacement:'outside',toleranceMode:'symmetric',toleranceUpper:.2}},style=dimensionStyle(feature,preferences);
 assert.equal(style.decimals,1);assert.equal(style.font,'Times');assert.equal(style.arrowPlacement,'outside');assert.equal(style.toleranceMode,'symmetric');assert.equal(preferences.dimensionStyle.decimals,3);
 assert.equal(dimensionStyle({...feature,customDimension:true},preferences).font,'Courier');
});
test('legacy dimension text and tolerances retain their rendered value when moved into shared overrides',()=>{
 const preferences={dimensionStyle:{prefix:'BASE ',suffix:' mm'}},old={mode:'horizontal',pretext:'CHECK ',postext:' REF',decimals:2,arrowOutside:true,tolerance:{mode:'deviation',upper:.2,lower:''}},values=localDimensionOverrides(old,preferences),next={...old,pretext:undefined,postext:undefined,decimals:undefined,arrowOutside:undefined,tolerance:undefined,customDimension:false,dimensionStyle:values},measured={value:20,unit:'mm'};
 assert.equal(dimensionLabel(old,measured,dimensionStyle(old,preferences)),dimensionLabel(next,measured,dimensionStyle(next,preferences)));assert.deepEqual(toleranceLabels(old,dimensionStyle(old,preferences)),toleranceLabels(next,dimensionStyle(next,preferences)));assert.equal(dimensionStyle(next,preferences).arrowPlacement,'outside');assert.equal(dimensionStyle(next,preferences).decimals,2);
});

import {dimensionTextLayout,dimensionTextWidth} from '../src/drawing/dimension-geometry.mjs';
test('dimension text gaps use the rendered advance and remain centered for reversed and rotated axes',()=>{const style={textHeight:4,textGap:.75,textPlacement:'centered',widthFactor:1,orientation:'aligned',font:'Helvetica'};for(const axis of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,-1]]){const layout=dimensionTextLayout([30,40],axis,'Ø123.456',style),normal=layout.normal,along=layout.along;const xs=layout.box.map(p=>(p[0]-30)*along[0]+(p[1]-40)*along[1]),ys=layout.box.map(p=>(p[0]-30)*normal[0]+(p[1]-40)*normal[1]);assert.ok(Math.abs(Math.min(...xs)+Math.max(...xs))<1e-8);assert.ok(Math.abs(Math.min(...ys)+Math.max(...ys))<1e-8);}assert.ok(dimensionTextWidth('WWW',4,style)>dimensionTextWidth('iii',4,style));});
test('Above placement clears the entire text box regardless of endpoint order and orientation',()=>{for(const axis of [[1,0],[-1,0],[0,1],[0,-1],[1,-1]])for(const orientation of ['horizontal','aligned']){const style={textHeight:4,textGap:.75,textPlacement:'above',widthFactor:1,orientation},layout=dimensionTextLayout([0,0],axis,'200',style),lowest=Math.min(...layout.box.map(p=>p[0]*layout.normal[0]+p[1]*layout.normal[1]));assert.ok(Math.abs(lowest-.75)<1e-8);assert.equal(layout.floor.length,2);}});
