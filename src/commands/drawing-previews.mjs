import {hash} from '../native/schema.mjs';
import {check} from '../errors.mjs';
export const drawingGeometryHash=value=>hash({...value.native.graph,drawings:[],drawingPreferences:undefined});
const recipe=v=>hash({orientation:v.orientation,direction:v.direction,right:v.right,parentViewId:v.parentViewId,section:v.section,detail:v.detail});
// Short aliases are transaction inputs only. Stored references remain exact stable IDs.
export function resolveDrawingAliases(input,target,getArtifact){
 const views=new Map(target.native.graph.drawings.flatMap(d=>d.sheets?.flatMap(s=>s.views)??[]).map(v=>[v.id,v]));for(const v of input.sheet?.views??input.patch?.upsertViews??[])views.set(v.id,v);if(input.view)views.set(input.view.id,input.view);const result=structuredClone(input),geometryHash=drawingGeometryHash(target);
 function visit(value){if(!value||typeof value!=='object')return;if(typeof value.edgeId==='string'&&(value.edgeId.startsWith('@preview:')||value.edgeId.startsWith('@p:'))){const match=value.edgeId.match(/^@preview:([a-f0-9-]{36}):(\d+)$/)??value.edgeId.match(/^@p:([a-f0-9]{8}):(\d+)$/);check(match,'InvalidInput','Invalid exact-preview alias.');const artifact=getArtifact(match[1]);check(artifact?.geometryHash===geometryHash,'ProposalStale','The exact model changed after this preview. Rebuild it.');const {view}=JSON.parse(artifact.text),expected=views.get(value.viewId);check(view.id===value.viewId&&expected&&recipe(view)===recipe(expected),'LostReference','This preview does not describe the selected view.');const edge=[...view.visible,...view.hidden][Number(match[2])];check(edge,'LostReference','The exact projected reference is missing.');value.edgeId=edge.id;}for(const child of Object.values(value))if(child&&typeof child==='object')visit(child);}
 visit(result);return result;
}
