import {randomUUID} from 'node:crypto';
import {blank} from '../document.mjs';
import {finishingDemo} from '../extrusion/finishing-demo.mjs';
import {verifyNative} from '../native/verify.mjs';
export const PLANNING_DRAWING_DEMO={id:'e5-m4-moderate-drawing',name:'E5.M4 Project D — AI Drawing'};
export async function workspacePlanningDrawingDemo(){
 const anchor=blank(PLANNING_DRAWING_DEMO.name),part=await finishingDemo(),g=part.native.graph,last=g.features.findIndex(f=>f.id==='edge-chamfer');if(last<0)throw Error('Project D finishing history is missing.');g.features=g.features.slice(0,last+1);g.drawings=[];part.native.versions=[];part.native.publications=[];part.metadata.name='Project D Bracket';g.definitions.find(d=>d.id===g.primaryDefinitionId).name=part.metadata.name;await verifyNative(part);
 const id=randomUUID(),path='Parts/Project-D-Bracket.engineer.json';return {anchor,documents:[[path,part]],index:{format:'axiom.engineer-project/1',projectId:anchor.documentId,name:PLANNING_DRAWING_DEMO.name,revision:0,files:[{id:randomUUID(),kind:'folder',path:'Parts',name:'Parts'},{id,kind:'part',path,name:part.metadata.name,documentId:part.documentId}],tabs:{open:[id],active:id}},layout:{schemaVersion:1,documentId:anchor.documentId,revision:0,layout:{positions:{project:'left',history:'left',inspector:'right',model:'center',assistant:'right',activity:'bottom'},closed:['versions','import','export','dependencies','api','assistant','parameters','properties','drawing','diagnostics'],order:['history','project'],active:{left:'history',center:'model',right:'inspector',bottom:'activity'},sizes:{bottomHeight:180,leftWidth:240,rightWidth:320}}}};
}
