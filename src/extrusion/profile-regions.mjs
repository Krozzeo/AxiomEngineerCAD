import {check} from '../errors.mjs';

export function classifyProfile(loops,inside,sample,entityIds){
  const ordered=loops.map(loop=>({loop,containers:loops.filter(other=>other!==loop&&inside(other,sample(loop)))}));
  const regions=ordered.filter(r=>r.containers.length%2===0).map(({loop,containers})=>({
    outer:loop,holes:ordered.filter(h=>h.containers.length===containers.length+1&&h.containers.includes(loop)).map(h=>h.loop)
  }));
  const signed=ordered.map(({loop,containers})=>({loop,area:loop.area*(containers.length%2===0?1:-1)}));
  const area=signed.reduce((sum,r)=>sum+r.area,0);
  check(area>1e-7,'InvalidGeometry','Profile has no positive material area.');
  return {regions,loops,outer:regions[0].outer,holes:regions[0].holes,area,
    perimeter:loops.reduce((sum,l)=>sum+l.perimeter,0),
    centroid:[0,1].map(i=>signed.reduce((sum,r)=>sum+r.area*r.loop.centroid[i],0)/area),entityIds};
}

