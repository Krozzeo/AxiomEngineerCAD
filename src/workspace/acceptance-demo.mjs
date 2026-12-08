import {randomUUID} from 'node:crypto';
import {blank} from '../document.mjs';
import {upgrade} from '../native/schema.mjs';
import {MATE_PROFILE} from '../assembly/native-profile.mjs';
import {workspaceAnalysisDemo} from './analysis-demo.mjs';
import {command} from '../commands/domain.mjs';
import {createVersion} from '../native/session.mjs';
import {verifyNative} from '../native/verify.mjs';
import {initialMainId} from './version-series.mjs';
import {BINDING_PROFILE} from './version-bindings.mjs';
import {M5_PROFILE} from '../sketch/relations.mjs';
export const ACCEPTANCE_WORKSPACE_DEMO={id:'e4-m6-bracket-assembly',name:'E4.M6 Bracket Assembly'};
export async function workspaceAcceptanceDemo(){
 const demo=await workspaceAnalysisDemo(),lookup=path=>demo.documents.find(([p])=>p===path),baseEntry=lookup('Parts/Base.engineer.json'),pin=lookup('Parts/Pin.engineer.json')[1],assemblyEntry=lookup('Assembly.engineer.json');let base=baseEntry[1],assembly=assemblyEntry[1];
 const run=(value,name,input)=>command(value,'cad.'+name+'.v1',input);
 base=run(base,'sketch.create',{sketchId:'upright-profile',definitionId:'definition-main',name:'Bracket upright profile',plane:{kind:'face',producerId:'solid',role:'top'},profile:M5_PROFILE});
 const points=[[-40,20],[40,20],[40,25],[-40,25]];for(const [i,a]of points.entries())base=run(base,'sketch.entity.add',{sketchId:'upright-profile',entity:{id:'upright-edge-'+i,type:'line',construction:false,a,b:points[(i+1)%4]},unit:'mm'});
 base=run(base,'extrusion.create',{definitionId:'definition-main',featureId:'upright',sketchId:'upright-profile',name:'Bracket upright',depthMm:20,reverse:false,operation:'add',baseFeatureId:'solid'});base.metadata.name='Bracket';base.native.graph.definitions[0].name='Bracket';baseEntry[1]=base;
 pin.native.graph.definitions[0].material={name:'Nominal steel',densityKgM3:7850};
 for(const part of [base,pin]){const version=createVersion(part,await verifyNative(part));for(const dependency of assembly.native.graph.dependencies.filter(d=>d.documentId===part.documentId))Object.assign(dependency,{profile:BINDING_PROFILE,versionNodeId:initialMainId(part.documentId),policy:'Latest',channel:'version-series',effectiveVersion:version.id,snapshot:version.content});}
 assembly=run(assembly,'component.definition.create',{id:'pin-carrier',kind:'assembly',name:'Pin carrier'});assembly=run(assembly,'component.instance.insert',{id:'carrier-0',ownerDefinitionId:'definition-main',definitionId:'pin-carrier',transform:{position:[0,0,0],quaternion:[0,0,0,1]}});
 for(const instance of assembly.native.graph.instances.filter(i=>['pin-0','pin-1'].includes(i.id)))instance.ownerDefinitionId='pin-carrier';
 for(const mate of assembly.native.graph.spatial.mates)for(const ref of [mate.a,mate.b].filter(Boolean))if(['pin-0','pin-1'].includes(ref.occurrencePath.at(-1)))ref.occurrencePath.splice(1,0,'carrier-0');
 const pinned={...structuredClone(assembly.native.graph.dependencies.find(d=>d.id==='dependency-pin')),id:'dependency-pin-retained',policy:'Pinned'};pinned.requestedVersion=pinned.effectiveVersion;assembly.native.graph.dependencies.push(pinned);assembly.native.graph.instances.find(i=>i.id==='pin-1').dependencyId=pinned.id;
 assembly.metadata.name='Bracket Assembly';assembly.native.graph.definitions[0].name='Bracket Assembly';assemblyEntry[1]=assembly;await verifyNative(assembly);
 for(const file of demo.index.files){const value=demo.documents.find(([path])=>path===file.path)?.[1];if(value)file.name=value.metadata.name;}
 demo.anchor.metadata.name=ACCEPTANCE_WORKSPACE_DEMO.name;demo.index.name=ACCEPTANCE_WORKSPACE_DEMO.name;
 let scaleBase=upgrade(blank('Scale base'));scaleBase=run(scaleBase,'sketch.create',{sketchId:'scale-profile',definitionId:'definition-main',name:'Scale base profile',plane:{kind:'datum',role:'xy'},profile:M5_PROFILE});const corners=[[-210,-110],[210,-110],[210,110],[-210,110]];for(const [i,a]of corners.entries())scaleBase=run(scaleBase,'sketch.entity.add',{sketchId:'scale-profile',entity:{id:'scale-edge-'+i,type:'line',construction:false,a,b:corners[(i+1)%4]},unit:'mm'});scaleBase=run(scaleBase,'extrusion.create',{featureId:'scale-base',sketchId:'scale-profile',name:'Scale base',depthMm:6,reverse:false,operation:'new-body'});scaleBase.native.graph.definitions[0].material={name:'Nominal steel',densityKgM3:7850};
 const scale=upgrade(blank('Scale study — 200 pins')),g=scale.native.graph;g.definitions[0].kind='assembly';g.definitions[0].name=scale.metadata.name;
 for(const [id,part,locator]of [['scale-base',scaleBase,'Parts/ScaleBase.engineer.json'],['pin',pin,'Parts/Pin.engineer.json']]){const version=createVersion(part,await verifyNative(part));g.dependencies.push({id:'dependency-'+id,documentId:part.documentId,definitionId:'definition-main',profile:BINDING_PROFILE,channel:'version-series',policy:'Latest',versionNodeId:initialMainId(part.documentId),effectiveVersion:version.id,snapshot:version.content,locator});}
 const retained={...structuredClone(g.dependencies.find(d=>d.id==='dependency-pin')),id:'dependency-pin-retained',policy:'Pinned'};retained.requestedVersion=retained.effectiveVersion;g.dependencies.push(retained);g.instances.push({id:'base-0',ownerDefinitionId:'definition-main',definitionId:'definition-main',dependencyId:'dependency-scale-base',transform:{position:[0,0,0],quaternion:[0,0,0,1]}});
 g.spatial={profile:MATE_PROFILE,grounded:[['definition-main','base-0']],mates:[]};for(let group=0;group<10;group++){const id='rack-'+group;g.definitions.push({id:'definition-'+id,name:'Rack '+(group+1),kind:'assembly',datumRoles:['origin','axis-z','plane-xy']});g.instances.push({id,ownerDefinitionId:'definition-main',definitionId:'definition-'+id,transform:{position:[0,0,0],quaternion:[0,0,0,1]}});}
 for(let i=0;i<200;i++){const id='pin-'+i,owner='rack-'+Math.floor(i/20);g.instances.push({id,ownerDefinitionId:'definition-'+owner,definitionId:'definition-main',dependencyId:i%20===0?'dependency-pin-retained':'dependency-pin',transform:{position:[(i%20-9.5)*20,(Math.floor(i/20)-4.5)*20,6],quaternion:[0,0,0,1]}});g.spatial.mates.push({id:'height-'+i,name:'Pin '+(i+1)+' height',type:'distance',value:6,a:{kind:'datum',producerId:'reference-frame',role:'xy',occurrencePath:['definition-main','base-0'],sourceDocumentId:scaleBase.documentId},b:{kind:'datum',producerId:'reference-frame',role:'xy',occurrencePath:['definition-main',owner,id],sourceDocumentId:pin.documentId}});}
 await verifyNative(scale);for(const [path,value]of [['Parts/ScaleBase.engineer.json',scaleBase],['Scale-200.engineer.json',scale]]){demo.documents.push([path,value]);demo.index.files.push({id:randomUUID(),kind:'part',path,name:value.metadata.name,documentId:value.documentId});}return demo;
}
