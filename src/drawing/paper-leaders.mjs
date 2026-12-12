// The projection samples a trimmed arc to the drawing kernel's chord tolerance.
// Choose the exact analytical radius when the bearing lies inside that span.
export function arcWitness(center,anchor,radius,points,full) {
  const angle=p=>Math.atan2(p[1]-center[1],p[0]-center[0]);
  const desired=angle(anchor),wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
  const point=[center[0]+radius*Math.cos(desired),center[1]+radius*Math.sin(desired)];
  if(full||!points.length)return point;
  for(let i=1;i<points.length;i++){
    const a=angle(points[i-1]),sweep=wrap(angle(points[i])-a),delta=wrap(desired-a);
    if(delta*sweep>=-1e-12&&Math.abs(delta)<=Math.abs(sweep)+1e-10)return point;
  }
  const distance=p=>Math.hypot(anchor[0]-p[0],anchor[1]-p[1]);
  return distance(points[0])<=distance(points.at(-1))?points[0]:points.at(-1);
}

// Terminate a leader outside the actual rotated text instead of at its anchor,
// which can be inside the lettering or on the far side of the value.
export function leaderLanding(witness,layout,gap=.75) {
  const center=layout.box.reduce((acc,p)=>[acc[0]+p[0]/4,acc[1]+p[1]/4],[0,0]);
  const angle=layout.rotation*Math.PI/180,u=[Math.cos(angle),Math.sin(angle)],v=[-u[1],u[0]];
  const delta=witness.map((x,i)=>x-center[i]),dx=delta[0]*u[0]+delta[1]*u[1],dy=delta[0]*v[0]+delta[1]*v[1];
  const halfW=layout.width/2+gap,halfH=Math.hypot(layout.box[0][0]-layout.box[3][0],layout.box[0][1]-layout.box[3][1])/2+gap;
  const factor=Math.max(Math.abs(dx)/Math.max(halfW,.01),Math.abs(dy)/Math.max(halfH,.01),1e-9);
  return center.map((c,i)=>c+(u[i]*dx+v[i]*dy)/factor);
}
