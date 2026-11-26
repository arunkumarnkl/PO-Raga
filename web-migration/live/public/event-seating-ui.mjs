import {seatingReport} from "./event-seating.mjs";
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const field=(k,v,max,placeholder="")=>'<input data-seat-field="'+k+'" maxlength="'+max+'" value="'+esc(v)+'" placeholder="'+esc(placeholder)+'" aria-label="'+esc(placeholder||k)+'">';
const btn=(a,label,attrs="")=>'<button type="button" class="secondary" data-ops-action="seating-'+a+'" '+attrs+'>'+esc(label)+'</button>';
const scopes=e=>[...new Map((e.sessions||[]).map(s=>{const a=[s.name,s.hall||e.hall||""];return [JSON.stringify(a),a]})).values()];
const scopeSelect=(e,t)=>'<select data-seat-field="scope" aria-label="Meal and hall">'+[...new Map([[JSON.stringify([t.session,t.hall]),[t.session,t.hall]],...scopes(e).map(a=>[JSON.stringify(a),a])]).values()].map(a=>'<option value="'+esc(JSON.stringify(a))+'"'+(a[0]===t.session&&a[1]===t.hall?' selected':'')+'>'+esc(a.filter(Boolean).join(" · "))+'</option>').join("")+'</select>';
export function renderSeatingEditor(e,tables=[]){
 const rows=tables.map(t=>'<fieldset data-seat-table="'+esc(t.id)+'" style="margin:8px 0;padding:8px;border:1px solid #aaa"><legend>Table '+esc(t.number)+'</legend><div class="ops-work-fields"><label>Meal / hall'+scopeSelect(e,t)+'</label><label>Table number'+field("number",t.number,20,"Table number")+'</label><label>Seats<input type="number" data-seat-field="capacity" min="1" max="100" value="'+esc(t.capacity)+'"></label></div><div class="ops-work-grid"><table><thead><tr><th>Seat (0 = all)</th><th>Dietary requirement(s)</th><th>Allergy details</th><th>Instructions</th><th></th></tr></thead><tbody>'+t.requirements.map((r,i)=>'<tr data-seat-requirement><td><input type="number" data-seat-field="seat" min="0" max="'+t.capacity+'" value="'+r.seat+'" aria-label="Seat number"></td><td>'+field("diet",r.diet,120,"Dietary requirement")+'</td><td>'+field("allergy",r.allergy,180,"Allergy details")+'</td><td>'+field("notes",r.notes,240,"Instructions")+'</td><td>'+btn("remove-requirement","Remove",'data-table-id="'+esc(t.id)+'" data-index="'+i+'"')+'</td></tr>').join("")+'</tbody></table></div><div class="ops-work-actions">'+btn("add-requirement","+ Dietary requirement",'data-table-id="'+esc(t.id)+'"')+btn("remove-table","Remove table",'data-table-id="'+esc(t.id)+'"')+'</div></fieldset>').join("");
 return '<section class="ops-work-panel" data-seating-editor><h3>Table Seating · Dietary Requirements &amp; Labels</h3><p class="ops-work-note">Choose meal and hall for each table. Seat 0 applies to all seats; individual instructions are additional, not a replacement. Confirm every allergy with Kitchen. Save the Event Sheet to retain changes; print uses the saved revision.</p>'+rows+'<div class="ops-work-actions">'+btn("add-table","+ Add table")+'</div></section>';
}
export function readSeating(form){
 const value=(el,k)=>el.querySelector('[data-seat-field="'+k+'"]')?.value??"";
 return [...form.querySelectorAll("[data-seat-table]")].map(el=>{
  const [session,hall]=JSON.parse(value(el,"scope"));
  return {id:el.dataset.seatTable,session,hall,number:value(el,"number").trim(),capacity:Number(value(el,"capacity")),requirements:[...el.querySelectorAll("[data-seat-requirement]")].map(r=>({seat:value(r,"seat")===""?-1:Number(value(r,"seat")),diet:value(r,"diet").trim(),allergy:value(r,"allergy").trim(),notes:value(r,"notes").trim()}))};
 });
}
export function editSeating(action,tables,e,button,confirmRemove){
 if(action==="add-table"){
  const [session,hall]=scopes(e)[0]||[];if(!session)throw Error("Add a meal session in Weekly Planning first.");
  const used=new Set(tables.filter(t=>t.session===session&&t.hall===hall).map(t=>t.number.toLowerCase()));
  let n=1;while(used.has(String(n)))n++;
  tables.push({id:crypto.randomUUID(),session,hall,number:String(n),capacity:10,requirements:[]});return;
 }
 const index=tables.findIndex(t=>t.id===button.dataset.tableId);
 if(index<0)throw Error("Table not found.");
 const t=tables[index];
 if(action==="remove-table"){if(!t.requirements.length||confirmRemove("Remove this table and all its dietary instructions?"))tables.splice(index,1);}
 else if(action==="add-requirement"){
  const used=new Set(t.requirements.map(r=>r.seat));let seat=0;while(used.has(seat))seat++;
  if(seat>t.capacity)throw Error("All seats already have an instruction row.");
  t.requirements.push({seat,diet:"",allergy:"",notes:""});
 }else if(action==="remove-requirement"){
  if(confirmRemove("Remove this dietary instruction?"))t.requirements.splice(Number(button.dataset.index),1);
 }
}
function filtered(tables,scope,number){
 return seatingReport(tables).filter(t=>(!scope||JSON.stringify([t.session,t.hall])===scope)&&(!number||t.number===number));
}
export function seatingPrintControls(tables=[],status="Draft"){
 if(!tables.length)return '<p class="ops-work-note">No saved table seating records.</p>';
 const options=(values)=>values.map(([v,l])=>'<option value="'+esc(v)+'">'+esc(l)+'</option>').join("");
 const groups=[...new Map(tables.map(t=>[JSON.stringify([t.session,t.hall]),[JSON.stringify([t.session,t.hall]),t.session+" · "+t.hall]])).values()];
 const nums=[...new Set(tables.map(t=>t.number))].sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}));
 return '<section class="ops-work-panel" data-seating-print><h3>Dietary Reports &amp; Labels · Saved '+esc(status)+'</h3><div class="ops-work-fields"><label>Meal / hall<select data-seating-print-scope><option value="">All</option>'+options(groups)+'</select></label><label>Table<select data-seating-print-number><option value="">All</option>'+options(nums.map(n=>[n,n]))+'</select></label></div><div class="ops-work-actions">'+btn("print-report","Print Dietary Report (A4)")+btn("print-labels","Print Dietary Labels")+btn("print-numbers","Print Table Numbers")+'</div><p class="ops-work-note">Internal dietary prints are confidential. Table-number signage contains no allergy information.</p></section>';
}
export function seatingPrintDocument(kind,tables,event,sheet,scope="",number=""){
 const list=filtered(tables,scope,number);if(!list.length)throw Error("No saved tables match this selection.");
 const rows=list.flatMap(t=>t.requirements.map(r=>({t,r})));
 if(kind!=="numbers"&&!rows.length)throw Error("No dietary instructions match this selection.");
 const title=kind==="numbers"?"Table numbers":kind==="labels"?"Dietary labels":"Dietary requirements report";
 const header='<h1>'+title+'</h1><p>'+esc(event.no||event.id)+' · '+esc(event.date)+' · '+esc(event.venue)+' · Revision '+esc(sheet.revision)+' · '+esc(sheet.status)+'</p>';
 const meta=t=>esc(t.session)+' · '+esc(t.hall);
 const labels=kind==="labels"?rows.map(({t,r})=>'<article><b>'+meta(t)+'</b><h2>TABLE '+esc(t.number)+' · '+(r.seat?"SEAT "+r.seat:"ALL SEATS")+'</h2><strong>'+esc(r.diet)+'</strong><p>Allergy: '+esc(r.allergy||"Not recorded")+'</p><p>'+esc(r.notes)+'</p></article>').join(""):kind==="numbers"?list.map(t=>'<article class="number"><h2>TABLE</h2><div>'+esc(t.number)+'</div></article>').join(""):"";
 const counts=[...new Map(list.map(t=>[JSON.stringify([t.session,t.hall]),[t.session,t.hall]])).values()].map(([s,h])=>'<p>'+esc(s)+' · '+esc(h)+': '+list.filter(t=>t.session===s&&t.hall===h).reduce((a,t)=>a+t.affected,0)+' affected seats (table-wide and seat instructions counted once)</p>').join("");
 const report='<p>CONFIDENTIAL · Confirm suitability against approved menu and allergen data. Unrecorded allergies are not confirmed absent.</p>'+counts+'<table><thead><tr><th>Meal / hall</th><th>Table</th><th>Seat</th><th>Dietary requirement</th><th>Allergy</th><th>Instructions</th></tr></thead><tbody>'+rows.map(({t,r})=>'<tr><td>'+meta(t)+'</td><td>'+esc(t.number)+'</td><td>'+(r.seat||"ALL")+'</td><td>'+esc(r.diet)+'</td><td>'+esc(r.allergy)+'</td><td>'+esc(r.notes)+'</td></tr>').join("")+'</tbody></table>';
 const warn=sheet.status==="Final"?"":'<p><strong>DRAFT — NOT APPROVED FOR SERVICE</strong></p>';
 return '<!doctype html><html lang="en"><meta charset="utf-8"><title>'+title+'</title><style>@page{size:A4 portrait;margin:12mm}body{font:12px Arial,sans-serif;color:#000}h1{font-size:20px}h2{font-size:17px}table{width:100%;border-collapse:collapse;table-layout:fixed}th,td{border:1px solid #777;padding:5px;overflow-wrap:anywhere;vertical-align:top}thead{display:table-header-group}tr,article{break-inside:avoid}.labels{display:grid;grid-template-columns:1fr 1fr;gap:7mm}article{border:1px solid #000;padding:8mm;overflow-wrap:anywhere}article p{margin:5px 0}.number{text-align:center;min-height:45mm}.number div{font-size:52px;font-weight:bold}@media print{button{display:none}}</style><body>'+(kind==="numbers"?"":header+warn)+(kind==="report"?report:'<div class="labels">'+labels+'</div>')+'<button id="print-seating">Print</button></body></html>';
}
export function openSeatingPrint(kind,tables,e,sheet,scope,number,popup){
 const markup=seatingPrintDocument(kind,tables,e,sheet,scope,number);
 const w=popup||window.open("","_blank");if(!w)throw Error("Allow pop-ups to preview the print report.");w.opener=null;w.document.open();w.document.write(markup);w.document.close();w.document.getElementById("print-seating")?.addEventListener("click",()=>w.print());
}
