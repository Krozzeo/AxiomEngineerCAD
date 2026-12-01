// Source-owned projection helpers and ordinary constrained copies share this path.
export function addDrawingProjection(feature,hit,uid){
 const r=hit.reference,e=hit.edge,prior=feature.referenceEntities?.find(b=>JSON.stringify(b.reference)===JSON.stringify(r));
 if(prior)return {entityId:prior.entityId,role:r.point==='curve'?'entity':'point'};
 const id=uid('projection');let entity;
 if(r.point!=='curve')entity={id,type:'point',point:[...hit.point],construction:true};
 else if(e.sourceType==='LINE')entity={id,type:'line',a:[...e.points[0]],b:[...e.points.at(-1)],construction:true};
 else if(e.circle?.full)entity={id,type:'circle',center:[...e.circle.center],radius:e.circle.radius,construction:true};
 else if(e.circle){const a=e.points[0],b=e.points.at(-1),c=e.circle.center,m=e.points[1];entity={id,type:'arc',a:[...a],b:[...b],center:[...c],radius:e.circle.radius,clockwise:(a[0]-c[0])*(m[1]-c[1])-(a[1]-c[1])*(m[0]-c[0])<0,construction:true};}
 else throw Error('This projected curve has no supported analytic sketch reference.');
 const data=feature.sketchData;data.entities.push(entity);
 const fixed=(role,value)=>data.constraints.push({id:uid('projection-lock'),type:'fixed',refs:[{entityId:id,role}],driving:true,value:[...value]});
 if(entity.type==='point')fixed('point',entity.point);
 else if(entity.type==='line'){fixed('a',entity.a);fixed('b',entity.b);}
 else{fixed('center',entity.center);data.constraints.push({id:uid('projection-radius'),type:'radius',refs:[{entityId:id,role:'entity'}],driving:true,value:entity.radius});if(entity.type==='arc')for(const role of ['a','b']){const p=entity[role],axis=Math.abs(p[0]-entity.center[0])>Math.abs(p[1]-entity.center[1])?'y':'x';data.constraints.push({id:uid('projection-angle'),type:axis,refs:[{entityId:id,role}],driving:true,value:p[axis==='x'?0:1]});}}
 (feature.referenceEntities??=[]).push({entityId:id,reference:structuredClone(r)});feature.references.push(structuredClone(r));
 return {entityId:id,role:r.point==='curve'?'entity':'point'};
}
export function convertDrawingProjections(feature,hits,uid){
 const ids=[];
 for(const hit of hits){const ref=addDrawingProjection(feature,hit,uid),source=feature.sketchData.entities.find(e=>e.id===ref.entityId),copy={...structuredClone(source),id:uid('converted'),construction:false};feature.sketchData.entities.push(copy);ids.push(copy.id);
 const start=feature.sketchData.constraints.length;const bind=(type,role)=>feature.sketchData.constraints.push({id:uid('projection-copy'),type,refs:[{entityId:copy.id,role},{entityId:source.id,role}],driving:true,value:null});
 if(copy.type==='point')bind('coincident','point');else if(copy.type==='line'){bind('coincident','a');bind('coincident','b');}else{bind('coincident','center');bind('equal','entity');if(copy.type==='arc')for(const role of ['a','b']){const p=copy[role],axis=Math.abs(p[0]-copy.center[0])>Math.abs(p[1]-copy.center[1])?'y':'x';feature.sketchData.constraints.push({id:uid('projection-copy'),type:'distance-'+axis,refs:[{entityId:copy.id,role},{entityId:source.id,role}],driving:true,value:0});}}
 (feature.projectionCopies??=[]).push({entityId:copy.id,sourceEntityId:source.id,constraintIds:feature.sketchData.constraints.slice(start).map(c=>c.id)});
 }
 return ids;
}
