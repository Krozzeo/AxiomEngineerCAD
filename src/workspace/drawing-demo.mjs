import {workspaceAcceptanceDemo} from './acceptance-demo.mjs';
import {command} from '../commands/domain.mjs';
import {verifyNative} from '../native/verify.mjs';
import {buildDrawingSheets} from '../drawing/kernel.mjs';
export const DRAWING_WORKSPACE_DEMO={id:'e5-m1-drawing-sheets',name:'E5.M1 Drawing Sheets'};
export const ANNOTATED_DRAWING_DEMO={id:'e5-m2-drawing-annotations',name:'E5.M2 Sections and Annotations'};
export async function workspaceDrawingDemo(){
 const demo=await workspaceAcceptanceDemo();
 demo.documents=demo.documents.filter(([p])=>!p.includes('Scale'));const paths=new Set(demo.documents.map(([p])=>p));demo.index.files=demo.index.files.filter(f=>f.kind==='folder'||paths.has(f.path));
 for(const entry of demo.documents.filter(([p])=>['Assembly.engineer.json','Parts/Base.engineer.json'].includes(p))){const value=entry[1],assembly=entry[0]==='Assembly.engineer.json',views=[['front',[190,145]],['top',[190,75]],['right',[90,145]],['isometric',[305,175]]].map(([orientation,originMm],i)=>({id:'drawing-view-'+i,name:orientation[0].toUpperCase()+orientation.slice(1),orientation,originMm,scale:[1,1],hiddenLines:true,border:false,...(i>0&&i<3?{parentViewId:'drawing-view-0',projection:'first-angle'}:{})}));entry[1]=command(value,'cad.drawing.sheet.set.v1',{drawingId:'drawing-sheet-1',sheet:{id:'sheet-1',name:'Sheet 1',format:'A3',widthMm:420,heightMm:297,projection:'first-angle',titleBlock:{visible:true,title:assembly?'Bracket assembly':'Bracket part',number:assembly?'ASM-001':'PART-001',revision:'A'},views}});await verifyNative(entry[1]);}
 demo.anchor.metadata.name=DRAWING_WORKSPACE_DEMO.name;demo.index.name=DRAWING_WORKSPACE_DEMO.name;return demo;
}
export async function workspaceAnnotatedDrawingDemo(){
 const demo=await workspaceDrawingDemo();
 for(const entry of demo.documents.filter(([path])=>['Assembly.engineer.json','Parts/Base.engineer.json'].includes(path))){const d=entry[1],drawing=d.native.graph.drawings[0],sheet=structuredClone(drawing.sheets[0]),proof=await buildDrawingSheets(d),top=proof.sheets[0].views.find(v=>v.orientation==='top'),circle=top&&[...top.visible,...top.hidden].find(e=>e.circle);sheet.features=[{id:'drawing-demo-note',type:'note',name:'Inspection note',positionMm:[35,270],text:'E5.M2: select views, create sections/details, dimensions and drafting sketches.',references:[]}];if(circle)sheet.features.push({id:'drawing-demo-diameter',type:'dimension',name:'Hole diameter',viewId:top.id,positionMm:[235,55],references:[{viewId:top.id,edgeId:circle.id,point:'curve'}],mode:'diametral',reference:true},{id:'drawing-demo-center',type:'centerline',name:'Hole center',viewId:top.id,positionMm:[235,65],references:[{viewId:top.id,edgeId:circle.id,point:'curve'}],centerMode:'individual'});entry[1]=command(d,'cad.drawing.sheet.set.v1',{drawingId:drawing.id,sheet});await verifyNative(entry[1]);}
 demo.anchor.metadata.name=ANNOTATED_DRAWING_DEMO.name;demo.index.name=ANNOTATED_DRAWING_DEMO.name;return demo;
}
