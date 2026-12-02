// Bounded semantic planning evidence. Exact edge IDs still come from HLR previews.
export function drawingModelInventory(value){
 const g=value.native?.graph;if(!g)return [{kind:'unsupported',reason:'Convert this document to the native CAD format first.'}];
 return [
 {kind:'source',documentId:value.documentId,revision:value.revision,definitionId:g.primaryDefinitionId,name:value.metadata.name,units:'mm',drawings:g.drawings.map(d=>({id:d.id,profile:d.profile,sheets:d.sheets?.map(s=>({id:s.id,name:s.name,views:s.views.map(v=>({id:v.id,orientation:v.orientation,parentViewId:v.parentViewId})),annotationCount:s.features?.length??0}))}))},
 ...g.definitions.map(d=>({kind:'definition',id:d.id,name:d.name,type:d.kind,material:d.material??null})),
 ...g.features.map(f=>({kind:'feature',id:f.id,name:f.name??f.id,type:f.type,definitionId:f.definitionId,disabled:!!f.disabled,profile:f.data?.profile??f.profile??null,inspectionTool:'cad.feature.inspect.v1'})),
 ...g.parameters.map(p=>({kind:'parameter',id:p.id,name:p.name,definitionId:p.definitionId,unit:p.unit,value:p.value,description:p.description??'',inspectionTool:'cad.parameter.inspect.v1'})),
 ...g.dependencies.map(d=>({kind:'dependency',id:d.id,documentId:d.documentId,definitionId:d.definitionId,policy:d.policy,effectiveVersion:d.effectiveVersion,versionName:d.versionName??null})),
 ];
}
export function drawingPlanAudit(value){
 const g=value.native?.graph,drawings=g?.drawings.filter(d=>d.profile==='E5.M1-sheets/1')??[],sheets=drawings.flatMap(d=>d.sheets),features=sheets.flatMap(s=>s.features??[]),dimensioned=new Set(features.filter(f=>f.type==='dimension'&&!f.overrideValue).map(f=>f.parameterId).filter(Boolean)),drivers=(g?.parameters??[]).filter(p=>['mm','rad'].includes(p.unit)),uncovered=drivers.filter(p=>!dimensioned.has(p.id)).map(p=>({id:p.id,name:p.name,unit:p.unit,value:p.value})),warnings=[];
 if(!sheets.length)warnings.push({code:'NoSheets',message:'Create a native drawing sheet.'});
 if(sheets.reduce((n,s)=>n+s.views.length,0)<2)warnings.push({code:'InsufficientViews',message:'A single projection usually cannot define a solid. Add projections or a section supported by the geometry.'});
 if(!features.some(f=>f.type==='dimension'))warnings.push({code:'NoDimensions',message:'No dimensional annotations were provided.'});
 if(uncovered.length)warnings.push({code:'UncoveredDrivers',message:'Source drivers without an explicit parameter-linked annotation require review. Geometric witness dimensions may cover some of them.'});
 if(features.some(f=>f.overrideValue))warnings.push({code:'DisplayOverrides',message:'Display overrides do not prove measured geometry.'});
 return {profile:'E5.M4-drawing-plan/1',sourceRevision:value.revision,sheets:sheets.length,views:sheets.reduce((n,s)=>n+s.views.length,0),sections:sheets.reduce((n,s)=>n+s.views.filter(v=>v.section).length,0),dimensions:features.filter(f=>f.type==='dimension').length,uncoveredDrivers:uncovered,warnings,manufacturingApproved:false,completenessProven:false,validation:'Semantic audit only. Resolve exact HLR references, inspect the vector PDF, and obtain human approval; this audit does not certify manufacturing completeness.'};
}
