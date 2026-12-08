import {dot,sub} from '../reference/geometry.mjs';

const tolerance=1e-5;
const distance=(a,b)=>Math.hypot(...sub(a,b));
const samePoint=(a,b)=>distance(a,b)<tolerance;
const project=(point,view)=>[view.frame.right,view.frame.up]
  .map((axis,i)=>dot(point,axis)-view.projectionOriginMm[i]-(view.detailOffsetMm?.[i]??0));
const reference=(view,witness)=>({viewId:view.id,edgeId:witness.edge.id,point:witness.point});

// A plane seen edge-on is defined by its physical station, or the coordinates of
// two distinct stations in the oblique case. Require visible exact endpoints.
export function planarFaceWitnesses(fact,view){
  if(view.detail||Math.abs(dot(fact.normal,view.frame.normal))>tolerance)return [];
  const axis=[dot(fact.normal,view.frame.right),dot(fact.normal,view.frame.up)];
  const tangent=[-axis[1],axis[0]],projected=fact.vertices.map(point=>project(point,view));
  projected.sort((a,b)=>dot(a,tangent)-dot(b,tangent));
  const first=projected[0],last=projected.at(-1);
  if(!first||samePoint(first,last))return [];
  const ends=view.visible.filter(edge=>!edge.circle?.full).flatMap(edge=>[
    {edge,point:'a',position:edge.points[0]}, {edge,point:'b',position:edge.points.at(-1)},
  ]);
  const a=ends.find(w=>samePoint(w.position,first)),b=ends.find(w=>samePoint(w.position,last));
  if(!a||!b||!ends.some(w=>samePoint(w.position,first)&&samePoint(
    w.point==='a'?w.edge.points.at(-1):w.edge.points[0],last)&&
    w.edge.points.every(point=>Math.abs(dot(sub(point,first),axis))<tolerance)))return [];
  const mode=['horizontal','vertical'];
  const indices=[0,1].filter(i=>Math.abs(axis[i])>tolerance);
  const targets=indices.length===1?[a]:[a,b];
  const anchors=ends.filter(w=>Math.abs(dot(sub(w.position,a.position),axis))>tolerance)
    .map(anchor=>({anchor,pairs:targets.flatMap(target=>indices
      .filter(i=>Math.abs(target.position[i]-anchor.position[i])>tolerance)
      .map(i=>({mode:mode[i],references:[reference(view,anchor),reference(view,target)],
        points:[anchor.position,target.position],value:Math.abs(anchor.position[i]-target.position[i])})))}));
  anchors.sort((x,y)=>x.pairs.length-y.pairs.length||
    distance(x.anchor.position,a.position)-distance(y.anchor.position,a.position));
  return anchors[0]?.pairs??[];
}

export function planarAngleWitness(fact,view){
  if(!view.section||!planarFaceWitnesses(fact,view).length)return null;
  const axis=[dot(fact.normal,view.frame.right),dot(fact.normal,view.frame.up)];
  if(axis.some(x=>Math.abs(x)<tolerance))return null;
  const station=dot(project(fact.vertices[0],view),axis);
  const lines=view.visible.filter(edge=>edge.sourceType==='LINE');
  const slope=lines.find(edge=>edge.points.every(point=>Math.abs(dot(point,axis)-station)<tolerance));
  if(!slope)return null;
  const [a,b]=[slope.points[0],slope.points.at(-1)];
  const straight=lines.filter(edge=>edge!==slope&&Math.abs(edge.points[0][1]-edge.points.at(-1)[1])<tolerance)
   .sort((x,y)=>Math.min(...x.points.map(p=>Math.min(distance(p,a),distance(p,b))))-
     Math.min(...y.points.map(p=>Math.min(distance(p,a),distance(p,b)))))[0];
  return straight?[reference(view,{edge:slope,point:'curve'}),reference(view,{edge:straight,point:'curve'})]:null;
}
