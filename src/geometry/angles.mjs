export function angularSector(a,b,pointer){
 const u=a[1].map((x,i)=>x-a[0][i]),v=b[1].map((x,i)=>x-b[0][i]),cross=(p,q)=>p[0]*q[1]-p[1]*q[0],den=cross(u,v);
 if(Math.abs(den)<=1e-12*Math.hypot(...u)*Math.hypot(...v))return null;
 const t=cross(b[0].map((x,i)=>x-a[0][i]),v)/den,center=a[0].map((x,i)=>x+u[i]*t),tau=Math.PI*2,normal=x=>(x%tau+tau)%tau;
 const rays=[Math.atan2(u[1],u[0]),Math.atan2(v[1],v[0])].flatMap(x=>[normal(x),normal(x+Math.PI)]).sort((x,y)=>x-y),angle=normal(Math.atan2(pointer[1]-center[1],pointer[0]-center[0]));
 let index=rays.findLastIndex(x=>x<=angle);if(index<0)index=rays.length-1;
 const start=rays[index],sweep=normal(rays[(index+1)%rays.length]-start);
 return {center,start,sweep,value:sweep*180/Math.PI};
}
