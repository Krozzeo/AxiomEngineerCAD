import {check} from '../errors.mjs';

export const PROJECT_E_PROFILE='axiom-project-e-v1';
const epsilon=1e-5;
const near=(a,b)=>Math.abs(a-b)<=epsilon;
const decimal=/^-?\d{1,7}(?:\.\d{1,6})?$/;
const mm=(text,key)=>{
  check(decimal.test(text??''),'InvalidInput','Invalid drawing measurement: '+key+'.');
  return Number(text);
};

export function profileOutline({width,height,notchWidth=0,notchHeight=0}){
  return notchWidth?[[0,0],[width,0],[width,height-notchHeight],[width-notchWidth,height-notchHeight],[width-notchWidth,height],[0,height]]:
    [[0,0],[width,0],[width,height],[0,height]];
}

export function segmentsOf(points){return points.map((a,i)=>({a,b:points[(i+1)%points.length]}));}

export function segmentDifference(expected,actual){
  const point=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
  return Math.min(
    Math.max(point(expected.a,actual.a),point(expected.b,actual.b)),
    Math.max(point(expected.a,actual.b),point(expected.b,actual.a))
  );
}

export function projectEEvidence(svg){
  const rows=svg.trim().split(/\r?\n/).map(line=>line.trim()).filter(Boolean);
  const header=rows.shift();
  check(/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 (?:210 297|297 210|297 420|420 297)" data-units="mm" data-scale="1" data-profile="axiom-project-e-v1">$/.test(header)&&rows.pop()==='</svg>',
    'UnsupportedCapability','Project E needs an orthographic A3 or A4 SVG in millimetres at 1:1.');
  const dimensions=new Map(),shapes=new Map();
  for(const row of rows){
    const element=/^<(polygon|rect|circle|line|text)((?: [a-z][a-z0-9-]*="[^"<>&]*")*)(\/>|>[^<]+<\/text>)$/.exec(row);
    check(element,'UnsupportedCapability','Project E accepts flat SVG geometry and explicit dimension text.');
    const [,kind,raw,tail]=element,entries=[...raw.matchAll(/ ([a-z][a-z0-9-]*)="([^"]*)"/g)];
    const attrs=Object.fromEntries(entries.map(([,key,value])=>[key,value]));
    check(entries.length===Object.keys(attrs).length,'InvalidInput','Duplicate SVG attribute.');
    if(kind==='text'){
      const field=attrs['data-dimension'],label=/^>(\d+(?:\.\d{1,6})?) mm<\/text>$/.exec(tail);
      check(/^(width|height|depth|notch-width|notch-height|h[1-9]\d*-(diameter|x|y))$/.test(field??'')&&label&&
        Object.keys(attrs).every(key=>['data-dimension','x','y'].includes(key)),
      'UnsupportedCapability','Use explicit millimetre labels for the plate, notch and hole locations.');
      check(!dimensions.has(field),'NeedsClarification','Which '+field+' dimension should be used?');
      dimensions.set(field,mm(label[1],field));
      continue;
    }
    const role=attrs['data-role'];
    const keys=role==='top'&&kind==='polygon'?['points']:role==='front'&&kind==='rect'?['x','y','width','height']:
      /^h[1-9]\d*$/.test(role??'')&&kind==='circle'?['cx','cy','r']:
      (/^h[1-9]\d*-(left|right)$/.test(role??'')||role==='notch-edge')&&kind==='line'?['x1','y1','x2','y2']:null;
    check(keys&&tail==='/>'&&Object.keys(attrs).every(key=>['data-role','fill','stroke','stroke-dasharray',...keys].includes(key)),
      'UnsupportedCapability','Unsupported Project E view geometry.');
    check(!shapes.has(role),'NeedsClarification','Which '+role+' element should be used?');
    const geometry=kind==='polygon'?{points:(attrs.points??'').trim().split(/ +/).map(pair=>{
      const xy=pair.split(',');
      check(xy.length===2,'InvalidInput','The top outline needs two coordinates per vertex.');
      return xy.map(n=>mm(n,role));
    })}:Object.fromEntries(keys.map(key=>[key,mm(attrs[key],role+'.'+key)]));
    shapes.set(role,geometry);
  }
  const holes=[...new Set([...shapes.keys(),...dimensions.keys()].map(key=>/^h[1-9]\d*/.exec(key)?.[0]).filter(Boolean))];
  const top=shapes.get('top'),front=shapes.get('front');
  check(top&&front,'NeedsClarification','Supply both the top outline and the front view.');
  const notched=top.points.length===6||dimensions.has('notch-width')||dimensions.has('notch-height')||shapes.has('notch-edge');
  const required=['width','height','depth',...(notched?['notch-width','notch-height']:[]),...holes.flatMap(id=>['diameter','x','y'].map(key=>id+'-'+key))];
  const missing=required.filter(key=>!dimensions.has(key));
  check(!missing.length,'NeedsClarification','Provide these explicit dimensions in mm: '+missing.join(', ')+'.');
  const values={width:dimensions.get('width'),height:dimensions.get('height'),depth:dimensions.get('depth'),
    ...(notched?{notchWidth:dimensions.get('notch-width'),notchHeight:dimensions.get('notch-height')}:{})};
  const {width,height,depth,notchWidth=0,notchHeight=0}=values;
  check(width>0&&height>0&&depth>0&&(!notched||notchWidth>0&&notchWidth<width&&notchHeight>0&&notchHeight<height),
    'InvalidGeometry','The plate and notch dimensions do not form a closed profile.');
  const topX=Math.min(...top.points.map(p=>p[0])),topY=Math.max(...top.points.map(p=>p[1]));
  const outline=profileOutline(values),drawn=segmentsOf(top.points.map(([x,y])=>[x-topX,topY-y]));
  const expected=segmentsOf(outline);
  check(drawn.length===expected.length&&expected.every(edge=>drawn.some(line=>segmentDifference(edge,line)<=epsilon))&&near(front.width,width)&&near(front.height,depth),
    'NeedsClarification','The top or front outline conflicts with the stated plate dimensions.');
  const through=(edge,edgeX)=>edge&&near(edge.x1,edgeX)&&near(edge.x2,edgeX)&&near(Math.min(edge.y1,edge.y2),front.y)&&near(Math.max(edge.y1,edge.y2),front.y+depth);
  if(notched)check(through(shapes.get('notch-edge'),front.x+width-notchWidth),
    'NeedsClarification','Show the notched shoulder as a hidden edge in the front view.');
  const bores=holes.map(id=>{
    const bore=shapes.get(id),left=shapes.get(id+'-left'),right=shapes.get(id+'-right');
    check(bore&&left&&right,'NeedsClarification','Show the circle and both hidden through-edges for '+id+'.');
    const diameter=dimensions.get(id+'-diameter'),x=dimensions.get(id+'-x'),y=dimensions.get(id+'-y'),radius=diameter/2;
    check(near(bore.cx-topX,x)&&near(topY-bore.cy,y)&&near(bore.r,radius)&&through(left,front.x+x-radius)&&through(right,front.x+x+radius),
      'NeedsClarification','The orthographic geometry conflicts with the dimensions or through-depth of '+id+'.');
    check(radius>0&&x>radius&&x<width-radius&&y>radius&&y<height-radius&&
      (!notched||Math.hypot(Math.max(0,width-notchWidth-x),Math.max(0,height-notchHeight-y))>radius),
    'InvalidGeometry','Hole '+id+' does not fit inside the plate profile.');
    return {id,diameter,x,y};
  });
  for(const [i,bore] of bores.entries())check(bores.slice(i+1).every(other=>
    Math.hypot(bore.x-other.x,bore.y-other.y)>(bore.diameter+other.diameter)/2),
  'InvalidGeometry','The drawing calls for intersecting holes.');
  return {profile:PROJECT_E_PROFILE,capability:'reconstructible',unit:'mm',values,outline,bores,
    plan:[{operation:'Extrude plate profile',depthMm:depth},...bores.map(bore=>({operation:'Through hole',...bore}))],
    references:required.map(field=>({field,source:'data-dimension='+field,valueMm:dimensions.get(field)}))};
}
