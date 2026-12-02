import {tableRows} from './tables.mjs';
import {drawingFields} from './drawing-properties.mjs';
export function tableProperties({document,host,feature,resolved,update,notice}){
 const ui=drawingFields(document,host,notice),f=feature,rows=tableRows(resolved??f);
 ui.field('Row height (mm)',f.rowHeight??7,rowHeight=>update({rowHeight}),'number');
 const widths=document.createElement('div');widths.className='drawing-table-widths';host.append(widths);for(let i=0;i<rows[0].length;i++)ui.field('Column '+(i+1)+' width',f.columnWidths?.[i]??(f.type==='bom'?[10,26,32,14,24,35,18,26][i]:25),width=>{const columnWidths=rows[0].map((_,j)=>f.columnWidths?.[j]??25);columnWidths[i]=width;return update({columnWidths});},'number',widths);
 if(f.type==='table'){
  ui.field('Rows',rows.length,count=>{if(!Number.isInteger(count)||count<1||count>512)throw Error('Use 1–512 rows.');return update({cells:Array.from({length:count},(_,i)=>rows[i]??rows[0].map(()=>''))});},'number');
  ui.field('Columns',rows[0].length,count=>{if(!Number.isInteger(count)||count<1||count>32)throw Error('Use 1–32 columns.');return update({cells:rows.map(row=>Array.from({length:count},(_,i)=>row[i]??''))});},'number');
 }
 const table=document.createElement('table');table.className='drawing-table-editor';table.setAttribute('aria-label',f.type==='bom'?'Bill of materials':'Table cells');
 for(const [i,row]of rows.entries()){const tr=document.createElement('tr');for(const [j,value]of row.entries()){const td=document.createElement('td');if(f.type==='bom'&&(i===0||![1,2,4,7].includes(j)))td.textContent=value;else{const input=document.createElement('input');input.value=value;input.setAttribute('aria-label','Row '+(i+1)+' column '+(j+1));input.onchange=()=>{let patch;if(f.type==='table'){const cells=structuredClone(rows);cells[i][j]=input.value;patch={cells};}else{const key=resolved.rows[i-1].key,column={1:'code',2:'name',4:'material',7:'notes'}[j],rowEdits=structuredClone(f.rowEdits??[]);let entry=rowEdits.find(e=>e.key===key);if(!entry){entry={key};rowEdits.push(entry);}entry[column]=input.value;patch={rowEdits};}update(patch).catch(e=>notice(e.message));};td.append(input);}tr.append(td);}table.append(tr);}host.append(table);
}
