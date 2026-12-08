import {command} from '../commands/domain.mjs';
import {buildDrawingSheets,sectionPreviewView} from './kernel.mjs';
import {inspectManufacturingModel,circularWitnesses} from './manufacturing.mjs';
import {annotationState,nextViewLabel} from './features.mjs';
import {exactDrawingAudit} from './quality.mjs';
import {repairDrawingPlacement} from './paper-layout.mjs';
import {preferredDrawingScales} from './paper-audit.mjs';
import {alignedView,layoutOptions} from './composition-layout.mjs';
import {projectionCandidates,rankCompositions,summarizeComposition,viewId} from './composition-views.mjs';
import {defineDrawingDimensions} from './composition-dimensions.mjs';
import {check} from '../errors.mjs';
import {PROFILE} from './sheets.mjs';
import {workshopNotes} from './workshop-profile.mjs';

function isolated(value,id,sheet){
  const graph=value.native.graph;
  const drawing={id,revision:0,profile:PROFILE,definitionId:graph.primaryDefinitionId,sheets:[sheet]};
  return {...value,native:{...value.native,graph:{...graph,drawings:[drawing]}}};
}
async function preparation(value,input){
  const g=value.native?.graph,definition=g?.definitions.find(d=>d.id===g.primaryDefinitionId);
  check(definition?.kind==='part','UnsupportedCapability','Automatic part drawings require a single part definition. Use the assembly sheet and BOM workflow for an assembly.');
  const model=await inspectManufacturingModel(value);
  check(model.solidCount,'InvalidGeometry','Choose a part with a finished solid before creating the drawing.');
  const id=input.drawingId??'drawing-plan',projection=input.projection??g.drawingPreferences?.projection??'first-angle';
  const sheet={id:viewId(id,'sheet'),name:input.name??'Technical review',format:'A3',widthMm:420,heightMm:297,projection,
    titleBlock:{visible:false,title:'',number:'',revision:''},views:projectionCandidates(id,model)};
  const probes=await buildDrawingSheets(isolated(value,id,sheet),{geometryOnly:true});
  const options=rankCompositions(probes.sheets[0].views,model,input);
  check(options.length,'InvalidInput','The required primary direction did not produce a candidate view.');
  return {id,sheet,options,model,definitions:new Map(sheet.views.map(v=>[v.id,v]))};
}
async function selectedGeometry(value,input,work,plan){
  const {id,model,definitions}=work,projection=work.sheet.projection;
  const sheet={...work.sheet,views:plan.views.map(v=>alignedView(definitions.get(v.id),v,plan.primary,projection))};
  const scratch=isolated(value,id,sheet);
  let geometry=await buildDrawingSheets(scratch,{geometryOnly:true});
  const warnings=[];
  for(const target of plan.cutGroups){
    const base=geometry.sheets[0].views.find(v=>v.id===target.baseViewId),original=plan.views.find(v=>v.id===target.baseViewId);
    const physical=target.featureIds.map(id=>model.features.find(f=>f.id===id)).filter(Boolean);
    if(!base||!physical.length)continue;
    const axial=target.axisFeatureId&&model.features.find(f=>f.id===target.axisFeatureId);
    const world=(axial??physical[0]).center,project=(w,axis)=>w.reduce((sum,x,i)=>sum+x*axis[i],0);
    // A secondary view can have a different roll after projection alignment.
    const pointMm=[base.frame.right,base.frame.up].map((a,i)=>project(world,a)-base.projectionOriginMm[i]);
    const worldNormal=original.frame.right.map((x,i)=>x*target.normal2D[0]+original.frame.up[i]*target.normal2D[1]);
    const normal2D=[project(worldNormal,base.frame.right),project(worldNormal,base.frame.up)];
    const label=nextViewLabel(sheet.views);
    const section=await sectionPreviewView(scratch,{baseViewId:base.id,viewId:viewId(id,'section-'+label),label,pointMm,normal2D,
      side:projection==='first-angle'?1:-1,originMm:[0,0],scale:[1,1]});
    const circle=base.visible.find(e=>e.circle&&Math.abs(e.circle.radius-(axial??physical[0]).radiusMm)<1e-5&&Math.hypot(...pointMm.map((x,i)=>x-e.circle.center[i]))<1e-5);
    if(axial)section.section.showScale=false;
    if(circle)section.section.reference={viewId:base.id,edgeId:circle.id,point:'center'};
    sheet.views.push(section);
  }
  if(input.sectionThroughCircles&&!plan.cutGroups.length)warnings.push({intent:'section',message:'No verified circular entry was visible in the selected views. Specify a plane or another primary direction.'});
  if(plan.cutGroups.length)geometry=await buildDrawingSheets(scratch,{geometryOnly:true});
  function arrange(){
    const views=geometry.sheets[0].views,primary=views.find(v=>v.id===plan.primary.id);
    const first=defineDrawingDimensions(id,views,primary,model,value.native.graph,input);
    const turned=plan.cutGroups.some(group=>group.axisFeatureId);
    const layouts=layoutOptions(value,input,sheet,views,primary,first.features,{turned});
    check(layouts.length,'InvalidInput','The specified title block does not fit the requested sheet size or orientation.');
    return {sheet,views,primary,geometry,layouts,warnings};
  }
  let result=arrange();
  if(input.views===undefined){
    const detailViews=smallFeatureDetails(id,result,model);
    if(detailViews.length){
      sheet.views.push(...detailViews);
      geometry=await buildDrawingSheets(scratch,{geometryOnly:true});
      result=arrange();
    }
  }
  return result;
}
function smallFeatureDetails(id,result,model){
  const [a,b]=result.layouts[0].scale,ratio=a/b,definitions=[],zones=[];
  const covered=new Set();
  for(const feature of model.features.filter(f=>f.axis&&f.radiusMm>0).sort((u,v)=>u.radiusMm-v.radiusMm)){
    if(covered.has(feature.id)||2*feature.radiusMm*ratio>=4)continue;
    const parent=result.views.find(v=>!v.section&&v.orientation!=='isometric'&&circularWitnesses(feature,v,model).length);
    if(!parent)continue;
    const edge=circularWitnesses(feature,parent,model)[0].edge;
    const center=edge.circle.center;
    if(zones.some(z=>z.parent===parent.id&&Math.hypot(...center.map((x,i)=>x-z.center[i]))+feature.radiusMm<=z.radius))continue;
    const scale=preferredDrawingScales.find(([n,d])=>2*feature.radiusMm*n/d>=6);
    if(!scale||scale[0]/scale[1]<=ratio)continue;
    const label=nextViewLabel([...result.views,...definitions]);
    const radius=Math.max(feature.radiusMm*2.5,14*scale[1]/scale[0]);
    const def={id:viewId(id,'detail-'+label),name:'Detail '+label,orientation:parent.orientation,
      ...(parent.orientation==='custom'?{direction:parent.direction,right:parent.right}:{}),
      parentViewId:parent.id,projection:result.sheet.projection,originMm:[0,0],scale,
      hiddenLines:false,border:false,detail:{kind:'circle',label,baseViewId:parent.id,
        a:center,b:[center[0]+radius,center[1]],preserveCurves:true,reference:{viewId:parent.id,edgeId:edge.id,point:'center'}}};
    definitions.push(def);zones.push({parent:parent.id,center,radius});
    const group=model.patterns.find(p=>p.memberIds.includes(feature.id));
    for(const member of group?.memberIds??[feature.id])covered.add(member);
  }
  return definitions;
}
function layoutSummary(layout){return {format:layout.format,pageOrientation:layout.width>=layout.height?'landscape':'portrait',scale:layout.scale,overflowMm:Math.round(layout.overflow*100)/100};}
function cutMarkerLengths(section,base,scale){
  // Clip the guide to the parent view and extend only far enough for the arrows and labels.
  const tangent=[-section.normal2D[1],section.normal2D[0]];
  let first=-Infinity,last=Infinity;
  for(const [i,direction] of tangent.entries()){
    if(Math.abs(direction)<1e-9)continue;
    const station=section.pointMm[i];
    const a=(base.bounds[i]-station)/direction,b=(base.bounds[i+2]-station)/direction;
    first=Math.max(first,Math.min(a,b));last=Math.min(last,Math.max(a,b));
  }
  const extension=6*scale[1]/scale[0];
  return first<=last?[Math.max(0,-first)+extension,Math.max(0,last)+extension]:undefined;
}
export async function planDrawingComposition(value,input={}){
  const work=await preparation(value,input);
  const plans=[];
  for(const [index,plan] of work.options.slice(0,3).entries()){
    const result=await selectedGeometry(value,input,work,plan);
    plans.push({index,...summarizeComposition(plan),details:result.views.filter(v=>v.detail).map(v=>v.name),...layoutSummary(result.layouts[0])});
  }
  return {profile:'drawing-view-plan/1',sourceRevision:value.revision,family:work.model.family,
    recognizedFacts:work.model.facts.length,unknowns:work.model.unknowns.slice(0,8),plans};
}
function prepareLayout(value,input,work,geo,layout){
  const nativeViews=geo.sheet.views.map(v=>{
    const placed={...v,originMm:layout.positions.get(v.id),scale:v.detail?v.scale:layout.turned&&v.orientation==='isometric'&&layout.scale[0]>layout.scale[1]?[1,1]:layout.scale};
    if(v.section){
      const base=geo.views.find(view=>view.id===v.parentViewId);
      const lineLengthMm=base&&cutMarkerLengths(v.section,base,layout.scale);
      if(lineLengthMm)placed.section={...v.section,lineLengthMm};
    }
    return placed;
  });
  const sheet={...geo.sheet,format:layout.format,widthMm:layout.width,heightMm:layout.height,titleBlock:layout.titleBlock,views:nativeViews};
  const views=geo.views.map((v,i)=>({...v,...nativeViews[i]})),primary=views.find(v=>v.id===geo.primary.id);
  const {features,warnings}=defineDrawingDimensions(work.id,views,primary,work.model,value.native.graph,input);
  const profile=value.native.graph.drawingPreferences?.workshop;
  if(profile){
    sheet.titleBlock={...sheet.titleBlock,number:sheet.titleBlock.number||profile.number||'',revision:sheet.titleBlock.revision||profile.revision||'',
      values:{...profile,...sheet.titleBlock.values,number:sheet.titleBlock.values?.number||sheet.titleBlock.number||profile.number||'',revision:sheet.titleBlock.values?.revision||sheet.titleBlock.revision||profile.revision||''}};
  }
  const graph=value.native.graph;
  const material=graph.definitions.find(d=>d.id===graph.primaryDefinitionId)?.material?.name;
  const notes=workshopNotes(profile,sheet,material).map(note=>({...note,id:viewId(work.id,note.id)}));
  features.push(...notes);
  const resolved=features.map(f=>({...f,...annotationState(f,views,value.native.graph.parameters)}));
  const repaired=repairDrawingPlacement({...sheet,views,features:resolved},geo.geometry.source,{avoidCrossings:true,movableIds:features.filter(f=>f.type==='dimension'||f.type==='note').map(f=>f.id)});
  const edits=new Map(repaired.positions.map(c=>[c.id,c.positionMm]));
  sheet.features=features.map(f=>edits.has(f.id)?{...f,positionMm:edits.get(f.id)}:f);
  return {sheet,warnings,blocking:repaired.audit.blockingCount,repaired:edits.size,layout};
}
export async function composeDrawing(value,input,{run=(_stage,compute)=>compute()}={}){
  check(!value.native?.graph.drawings.some(d=>d.id===input.drawingId),'RevisionConflict','Choose a new drawing identity; composition does not overwrite an existing sheet.');
  const work=await run('inventory-and-probes',()=>preparation(value,input)),index=input.planIndex??0,plan=work.options[index];
  check(plan,'InvalidInput','The chosen alternative is unavailable for the specified primary view and constraints.');
  const geo=await run('chosen-projections',()=>selectedGeometry(value,input,work,plan));
  const first=geo.layouts[0],shortlist=[first],keys=new Set([first.format+first.width+first.scale.join('/')]);
  const score=layout=>layout.score-(layout.turned?layout.overflow*1000:0);
  if(first.turned&&!input.format){
    const compact=geo.layouts.find(layout=>layout.width>layout.height&&layout.scale.join('/')===first.scale.join('/')&&
      layout.width*layout.height<first.width*first.height);
    if(compact&&compact!==first){shortlist.push(compact);keys.add(compact.format+compact.width+compact.scale.join('/'));}
  }
  for(const layout of geo.layouts.slice(1)){
    const key=layout.format+layout.width+layout.scale.join('/');
    if(keys.has(key))continue;
    keys.add(key);shortlist.push(layout);if(shortlist.length>=3)break;
  }
  const best=await run('layout',()=>{
    let best;
    for(const layout of shortlist){
      const candidate=prepareLayout(value,input,work,geo,layout);
      if(!best||candidate.blocking<best.blocking||candidate.blocking===best.blocking&&score(layout)<score(best.layout))best=candidate;
      if(!layout.turned&&!candidate.blocking&&layout.overflow<.01)break;
    }
    return best;
  });
  const document=command(value,'cad.drawing.sheet.set.v1',{drawingId:work.id,sheet:best.sheet});
  const {audit,page,vectorPageGenerated}=await run('audit',async()=>{
    const proof=await buildDrawingSheets(document,{drawingId:work.id,sheetId:best.sheet.id});
    const audit=await exactDrawingAudit(document,{drawingId:work.id,sheetId:best.sheet.id,purpose:input.purpose},{proof,model:work.model});
    return {audit,page:proof.sheets.find(s=>s.drawingId===work.id&&s.id===best.sheet.id),vectorPageGenerated:proof.printAudit?.verifiedPdf===true};
  });
  const warnings=[...geo.warnings,...best.warnings];
  const additionalSheet=(!best.layout.turned&&best.layout.overflow>.01)||best.blocking>0&&audit.issues.some(i=>['TextOverlap','StrokeThroughText','OutsidePrintFrame','ViewOverlap','TitleBlockOverlap','FillBehindText'].includes(i.code));
  if(additionalSheet)warnings.push({code:'AdditionalSheetRequired',intent:'layout',message:'Dense or oversized content still needs another sheet. Preserve each section/detail parent with its annotations when splitting.'});
  const failures=audit.issues.filter(i=>i.severity==='error');
  const rows=page.features.filter(f=>f.type==='dimension');
  const compactIssues=audit.issues.slice(0,8).map(i=>({issueId:i.issueId,code:i.code,factId:i.factId,viewId:i.viewId,message:i.message}));
  const summary={profile:audit.profile,summary:audit.summary,readyForHumanReview:audit.readyForHumanReview,
    uncoveredDrivers:audit.uncoveredDrivers.slice(0,8).map(p=>p.id),issues:compactIssues};
  const ready=audit.readyForHumanReview&&!warnings.length;
  return {document,plan:{sourceRevision:value.revision,profile:'drawing-composition/2',drawingId:work.id,sheetId:best.sheet.id,
    selected:{...summarizeComposition(plan),...layoutSummary(best.layout)},alternatives:work.options.slice(0,3).map(summarizeComposition),
    views:page.views.length,dimensions:rows.length,dimensionSummary:rows.slice(0,14).map(f=>({id:f.id,name:f.name,viewId:f.viewId,mode:f.mode,value:f.value,unit:f.unit,state:f.state})),
    requestedIntents:input.dimensions??['adaptive'],readyForHumanReview:ready,manufacturingApproved:false,
    verification:{exactProjection:true,referencesResolved:page.features.every(f=>f.state==='Resolved'),
      sourceModelPreserved:true,measuredValues:rows.every(f=>f.state==='Resolved'&&!f.overrideValue),vectorPageGenerated},
    continuation:additionalSheet?{status:'additional-sheet-required',reason:'The native drawing owns one independently editable sheet. Continue in a second sheet and retain its own parent views.',
      viewIds:best.sheet.views.filter(v=>v.section||v.detail).map(v=>v.id).slice(0,8),issueIds:failures.slice(0,8).map(i=>i.issueId)}:undefined,
    repairedPlacements:best.repaired,audit:summary,warnings:[...warnings,...failures.slice(0,4).map(i=>({code:i.code,issueId:i.issueId,message:i.message}))].slice(0,10),
    nextStep:ready?'Inspect this revision of the exported drawing and present it for human review.':'Read the scoped drawing.plan.audit results and patch the affected IDs. Keep an unresolved drawing as a draft.'}};
}
