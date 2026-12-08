import {arcFromPoints,circularSegments,splineSegments,equationSegments} from '/curves.mjs';

export function templateSketchData(template){
 if(template.sketchData)return structuredClone(template.sketchData);
 const entities=template.items.flatMap(({id,type,points,construction})=>{
  const core={id,type,construction:!!construction},a=points[0],b=points.at(-1);
  if(type==='point')return {...core,point:a};
  if(type==='line')return {...core,a,b};
  if(type==='circle'||type==='arc'){
   const arc=arcFromPoints(a,points[Math.floor(points.length/3)],points[Math.floor(points.length*2/3)]);
   if(!arc)return [];
   return type==='circle'?{...core,center:arc.center,radius:arc.radius}:{...core,a,b,center:arc.center,radius:arc.radius,clockwise:arc.clockwise};
  }
  return points.slice(1).map((end,index)=>({id:id+'-'+index,type:'line',a:points[index],b:end,construction:!!construction}));
 });
 return {profile:'E1.M5-sketch/1',name:'Paper template',plane:{kind:'datum',role:'xy'},entities,constraints:[]};
}

export function templateSketchItems(entities){
 return entities.filter(entity=>!entity.construction&&!entity.referenceOnly).map(e=>{
  const base={id:e.id,type:e.type==='equation-curve'?'spline':e.type,construction:false};
  if(e.type==='point')return {...base,points:[e.point]};
  if(e.type==='line')return {...base,points:[e.a,e.b]};
  const segments=e.type==='spline'?splineSegments(e):e.type==='equation-curve'?equationSegments(e):circularSegments(e);
  return {...base,points:[segments[0][0],...segments.map(segment=>segment[1])]};
 });
}

