import {paperViewFrame} from './style.mjs';
import {cameraBasis,normalView} from './cad-camera.mjs';
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=v=>{const length=Math.hypot(...v);return v.map(x=>x/length);};
export const VIEW_AXES={front:{direction:[0,-1,0],right:[1,0,0]},back:{direction:[0,1,0],right:[-1,0,0]},top:{direction:[0,0,1],right:[1,0,0]},bottom:{direction:[0,0,-1],right:[1,0,0]},right:{direction:[1,0,0],right:[0,1,0]},left:{direction:[-1,0,0],right:[0,-1,0]},isometric:{direction:unit([1,-1,1]),right:unit([1,1,0])}};
export function projectedAxes(base,dx,dy,projection){
 const frame=paperViewFrame(base.frame??VIEW_AXES[base.orientation]??base,base.rotationDeg??0),toward=frame.direction,right=frame.right,up=frame.up,sign=projection==='first-angle'?-1:1;
 const horizontal=Math.abs(dx)>=Math.abs(dy),side=(horizontal?Math.sign(dx):Math.sign(dy))||1;
 return horizontal?{direction:right.map(n=>n*side*sign),right:toward.map(n=>-n*side*sign)}:{direction:up.map(n=>n*side*sign),right:[...right]};
}
export function viewCamera(view){const axes=VIEW_AXES[view.orientation]??view;return normalView(axes.direction,{right:axes.right});}
export function cameraAxes(camera){const b=cameraBasis(camera);return {direction:b.toward,right:b.right};}
