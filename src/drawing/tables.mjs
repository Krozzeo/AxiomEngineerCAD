export const customRowsActive=feature=>feature.customRows??(feature.rowEdits??[]).some(r=>['code','name','material'].some(k=>Object.hasOwn(r,k)));
export const BOM_COLUMNS=['Item','Part code','Name','Quantity','Material','Version','Policy','Notes'];
export function tableColumnIndices(feature){const count=feature.type==='bom'?BOM_COLUMNS.length:Math.max(0,...(feature.cells??[['','']]).map(r=>r.length));return feature.visibleColumns??Array.from({length:count},(_,i)=>i);}
export function tableRows(feature){const rows=feature.type!=='bom'?feature.cells??[['',''],['','']]:[BOM_COLUMNS,...(feature.rows??[]).map(row=>{const stored=feature.rowEdits?.find(e=>e.key===row.key)??{},edit=customRowsActive(feature)?stored:{notes:stored.notes};return [String(row.item),edit.code??row.code,edit.name??row.name,String(row.quantity),edit.material??row.material,row.versionName??'Retained version (name unavailable)',row.policy,edit.notes??''];})];const columns=tableColumnIndices(feature);return rows.map(row=>columns.map(i=>row[i]??''));}

export function bomIdentity(node){return [node.sourceDocumentId,node.definitionId,node.effectiveVersion??'working',node.contentHash??''].join('|');}
