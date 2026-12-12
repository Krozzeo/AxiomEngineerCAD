const close=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])<1e-5;
export function contiguousCircularEdges(view,seed){
 if(!seed?.circle||seed.circle.full)return seed?[seed]:[];
 const matching=view.visible.filter(e=>e.circle&&!e.circle.full&&!view.hiddenEdges?.includes(e.id)&&
  Math.abs(e.circle.radius-seed.circle.radius)<1e-5&&close(e.circle.center,seed.circle.center));
 const result=[seed],seen=new Set([seed.id]);
 for(const current of result){
  const endpoints=[current.points[0],current.points.at(-1)];
  for(const other of matching){
   if(seen.has(other.id)||!endpoints.some(p=>close(p,other.points[0])||close(p,other.points.at(-1))))continue;
   result.push(other);seen.add(other.id);
  }
 }
 return result;
}

