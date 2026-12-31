import {printRooms} from "./session-halls.mjs";
import {deliveryLimit} from "./cclg-engine.mjs";
import {counterFields} from "./session-service.mjs";
import {renderRichNote} from "./rich-instructions.mjs";
import {tableDrinksForSession,packageTableDrinkRows} from "./drinks-package-master.mjs";
import {arrangementPrintRows} from "./event-arrangements.mjs";
import {installDocumentToolbar} from "./document-export.mjs";
import {seatingReport,affectedSeats,dietaryTotals,defaultLayout,activeRequirements,generateSessionTables,FLOOR_FIXTURE_TYPES,floorMeasurements,floorAttachmentURL,isFloorImageName} from "./event-seating.mjs";
import {eventMenuSummary,eventMenuSummaryMarkup} from "./menu-event-summary.mjs";
import {itinerarySpans,combinedRunSheet,runSheetFinish,orderMealSessions} from "./run-sheet-model.mjs";
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const field=(k,v,max,placeholder="")=>'<input data-seat-field="'+k+'" maxlength="'+max+'" value="'+esc(v)+'" placeholder="'+esc(placeholder)+'" aria-label="'+esc(placeholder||k)+'">';
const btn=(a,label,attrs="")=>'<button type="button" class="secondary" data-ops-action="seating-'+a+'" '+attrs+'>'+esc(label)+'</button>';
const scopes=e=>[...new Map((e.sessions||[]).map(s=>{const a=[s.name,s.hall||e.hall||""];return [JSON.stringify(a),a]})).values()];
const scopeSelect=(e,t)=>'<select data-seat-field="scope" aria-label="Meal and hall">'+[...new Map([[JSON.stringify([t.session,t.hall]),[t.session,t.hall]],...scopes(e).map(a=>[JSON.stringify(a),a])]).values()].map(a=>'<option value="'+esc(JSON.stringify(a))+'"'+(a[0]===t.session&&a[1]===t.hall?' selected':'')+'>'+esc(a.filter(Boolean).join(" · "))+'</option>').join("")+'</select>';
export function renderSeatingEditor(e,tables=[],fixtures=[]){
 const rows=tables.map(t=>'<fieldset class="ops-seat-table" data-seat-table="'+esc(t.id)+'"><legend>Table '+esc(t.number)+' · <span data-seat-count>'+affectedSeats(t)+'</span> dietary seats</legend>'+
  '<div class="ops-work-fields ops-seat-primary"><label class="ops-seat-scope">Meal / hall'+scopeSelect(e,t)+'</label><label class="ops-seat-number">No.'+field("number",t.number,20,"Table number")+'</label><label class="ops-seat-capacity">Seats<input type="number" data-seat-field="capacity" min="1" max="100" value="'+esc(t.capacity)+'"></label><label class="ops-seat-shape">Shape<select data-seat-field="shape">'+[["round","Round"],["rectangle","Rectangle"],["cabaret","Cabaret"],["theatre","Theatre row"]].map(([v,l])=>'<option value="'+v+'"'+((t.layout?.shape||"round")===v?' selected':'')+'>'+l+'</option>').join("")+'</select></label>'+
  '<input type="hidden" data-seat-field="x" value="'+esc(t.layout?.x??"")+'"><input type="hidden" data-seat-field="y" value="'+esc(t.layout?.y??"")+'"><input type="hidden" data-seat-field="rotation" value="'+esc(t.layout?.rotation??"")+'">'+
  '<div class="ops-work-actions ops-seat-table-actions">'+btn("duplicate-table","Duplicate",'data-table-id="'+esc(t.id)+'" title="Duplicate empty table" aria-label="Duplicate empty table"')+btn("remove-table","Remove",'data-table-id="'+esc(t.id)+'" title="Remove table" aria-label="Remove table"')+'</div></div>'+
  '<details data-seat-dietary><summary>Dietary instructions</summary><div class="ops-work-grid ops-seat-diet-grid"><table><thead><tr><th>Seat (0 = all)</th><th>Guest (optional)</th><th>Dietary requirement(s)</th><th>Allergy details</th><th>Instructions</th><th></th></tr></thead><tbody>'+
  t.requirements.map((r,i)=>'<tr data-seat-requirement><td data-label="Seat (0 = all)"><input type="number" data-seat-field="seat" min="0" max="'+t.capacity+'" value="'+r.seat+'" aria-label="Seat number"></td><td data-label="Guest">'+field("guestName",r.guestName||"",100,"Guest name")+'</td><td data-label="Dietary requirement">'+field("diet",r.diet,120,"Dietary requirement")+'</td><td data-label="Allergy details">'+field("allergy",r.allergy,180,"Allergy details")+'</td><td data-label="Instructions">'+field("notes",r.notes,240,"Instructions")+'</td><td class="ops-seat-remove">'+btn("remove-requirement","×",'data-table-id="'+esc(t.id)+'" data-index="'+i+'" title="Remove dietary requirement" aria-label="Remove dietary requirement"')+'</td></tr>').join("")+
  '</tbody></table></div><div class="ops-work-actions ops-seat-diet-actions">'+btn("add-requirement","+ Dietary requirement",'data-table-id="'+esc(t.id)+'"')+'</div></details></fieldset>').join("");
 return '<section class="ops-work-panel" data-seating-editor><h3>Floor Plan Studio · Dietary Requirements &amp; Labels</h3>'+floorEditor(e)+'<div data-floor-fixtures-list>'+fixtures.map(fixtureFields).join("")+'</div><p class="ops-work-note">Choose meal and hall for each table. Seat 0 applies to all seats; individual instructions are additional, not a replacement. Confirm every allergy with Kitchen. Save the Event Sheet to retain changes; print uses the saved revision.</p><div class="ops-seat-table-list">'+rows+'</div><div class="ops-work-actions ops-seat-add-actions">'+btn("add-table","+ Add table")+'</div></section>';
}
export function readSeating(form){
 const value=(el,k)=>el.querySelector('[data-seat-field="'+k+'"]')?.value??"";
 return [...form.querySelectorAll("[data-seat-table]")].map(el=>{
  const [session,hall]=JSON.parse(value(el,"scope"));
  const layout=value(el,"x")===""||value(el,"y")===""?undefined:{x:Number(value(el,"x")),y:Number(value(el,"y")),rotation:Number(value(el,"rotation")||0),shape:value(el,"shape")};
  return {id:el.dataset.seatTable,session,hall,number:value(el,"number").trim(),capacity:Number(value(el,"capacity")),...(layout?{layout}:{}),requirements:[...el.querySelectorAll("[data-seat-requirement]")].map(r=>({seat:value(r,"seat")===""?-1:Number(value(r,"seat")),diet:value(r,"diet").trim(),allergy:value(r,"allergy").trim(),notes:value(r,"notes").trim(),...(value(r,"guestName").trim()?{guestName:value(r,"guestName").trim()}:{})}))};
 });
}
export function editSeating(action,tables,e,button,confirmRemove){
 if(action==="generate-tables"){
  const [session,hall]=JSON.parse(button.dataset.scope||"[]");
  const next=generateSessionTables(tables,e.sessions||[],session,hall,Number(button.dataset.capacity),button.dataset.shape,()=>crypto.randomUUID(),e.hall||"");
  tables.splice(0,tables.length,...next);return;
 }
 if(action==="add-table"){
  const [session,hall]=button.dataset.scope?JSON.parse(button.dataset.scope):scopes(e)[0]||[];if(!session)throw Error("Add a meal session in Weekly Planning first.");
  const used=new Set(tables.filter(t=>t.session===session&&t.hall===hall).map(t=>t.number.toLowerCase()));
  let n=1;while(used.has(String(n)))n++;
  const scoped=tables.filter(t=>t.session===session&&t.hall===hall),shape=["round","rectangle","cabaret","theatre"].includes(button.dataset.shape)?button.dataset.shape:"round";
  const capacity=Number(button.dataset.capacity)||10;
  if(!Number.isInteger(capacity)||capacity<1||capacity>100)throw Error("Enter a valid seating capacity.");
  tables.push({id:crypto.randomUUID(),session,hall,number:String(n),capacity,layout:{...defaultLayout(scoped.length,scoped.length+1),shape},requirements:[]});return;
 }
 const index=tables.findIndex(t=>t.id===button.dataset.tableId);
 if(index<0)throw Error("Table not found.");
 const t=tables[index];
 if(action==="duplicate-table"){
  const used=new Set(tables.filter(v=>v.session===t.session&&v.hall===t.hall).map(v=>v.number.toLowerCase()));let n=1;while(used.has(String(n)))n++;
  const {layout,...rest}=t;tables.push({...rest,id:crypto.randomUUID(),number:String(n),layout:{...defaultLayout(used.size,used.size+1),shape:layout?.shape||"round"},requirements:[]});
 }else if(action==="remove-table"){if(!t.requirements.length||confirmRemove("Remove this table and all its dietary instructions?"))tables.splice(index,1);}
 else if(action==="add-requirement"){
  const used=new Set(t.requirements.map(r=>r.seat));let seat=button.dataset.requestedSeat===undefined?0:Number(button.dataset.requestedSeat);if(button.dataset.requestedSeat===undefined)while(used.has(seat))seat++;else if(used.has(seat))return;
  if(seat>t.capacity)throw Error("All seats already have an instruction row.");
  t.requirements.push({seat,diet:"",allergy:"",notes:""});
 }else if(action==="remove-requirement"){
  if(confirmRemove("Remove this dietary instruction?"))t.requirements.splice(Number(button.dataset.index),1);
 }
}
function filtered(tables,scope,number){
 return seatingReport(tables).filter(t=>(!scope||JSON.stringify([t.session,t.hall])===scope)&&(!number||t.number===number));
}
export function seatingPrintControls(tables=[],status="Draft",fixtures=[]){
 if(!tables.length&&!fixtures.length)return '<section class="ops-work-panel" data-seating-print><h3>Floor plan, dietary labels &amp; table numbers</h3><div class="ops-work-actions"><button type="button" disabled>Print Floor Plan (A4)</button><button type="button" disabled>Print Dietary Report (A4)</button><button type="button" disabled>Print Dietary Labels</button><button type="button" disabled>Print Table Numbers</button></div><p class="ops-work-note">No saved table seating records. Add tables and save the Event Sheet to enable these prints.</p></section>';
 const options=(values)=>values.map(([v,l])=>'<option value="'+esc(v)+'">'+esc(l)+'</option>').join("");
 const groups=[...new Map([...tables,...fixtures].map(t=>[JSON.stringify([t.session,t.hall]),[JSON.stringify([t.session,t.hall]),t.session+" · "+t.hall]])).values()];
 const nums=[...new Set(tables.map(t=>t.number))].sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}));
 return '<section class="ops-work-panel" data-seating-print><h3>Dietary Reports &amp; Labels · Saved '+esc(status)+'</h3><div class="ops-work-fields"><label>Meal / hall<select data-seating-print-scope><option value="">All</option>'+options(groups)+'</select></label><label>Table<select data-seating-print-number><option value="">All</option>'+options(nums.map(n=>[n,n]))+'</select></label><label><input type="checkbox" data-seating-print-names> Include guest names (report only)</label></div><div class="ops-work-actions">'+btn("print-report","Print Dietary Report (A4)")+btn("print-labels","Print Dietary Labels")+btn("print-numbers","Print Table Numbers")+btn("print-floor","Print Floor Plan (A4)")+'</div><p class="ops-work-note">Internal dietary prints are confidential. Table-number signage contains no allergy information.</p></section>';
}
export function seatingPrintDocument(kind,tables,event,sheet,scope="",number="",includeNames=false){
 const list=filtered(tables,scope,number),fixtures=(sheet.data?.floorFixtures||[]).filter(o=>!scope||JSON.stringify([o.session,o.hall])===scope);if(!list.length&&!(kind==="floor"&&fixtures.length))throw Error("No saved tables match this selection.");
 const rows=list.flatMap(t=>t.requirements.map(r=>({t,r})));
 if(!["numbers","floor"].includes(kind)&&!rows.length)throw Error("No dietary instructions match this selection.");
 const title=kind==="numbers"?"Table numbers":kind==="labels"?"Dietary labels":kind==="floor"?"Floor plan":"Dietary requirements report";
 const header='<h1>'+title+'</h1><p>'+"Event ref "+esc(event.bookingCode||event.no||event.id)+' · '+esc(event.date)+' · '+esc(event.venue)+' · Revision '+esc(sheet.revision)+' · '+esc(sheet.status)+'</p>';
 const meta=t=>esc(t.session)+' · '+esc(t.hall);
 const labels=kind==="labels"?rows.map(({t,r})=>'<article><b>'+meta(t)+'</b><h2>TABLE '+esc(t.number)+' · '+(r.seat?"SEAT "+r.seat:"ALL SEATS")+'</h2><strong>'+esc(r.diet)+'</strong><p>Allergy: '+esc(r.allergy||"Not recorded")+'</p><p>'+esc(r.notes)+'</p></article>').join(""):kind==="numbers"?list.map(t=>'<article class="number"><h2>TABLE</h2><div>'+esc(t.number)+'</div></article>').join(""):"";
 const counts=[...new Map(list.map(t=>[JSON.stringify([t.session,t.hall]),[t.session,t.hall]])).values()].map(([s,h])=>'<p>'+esc(s)+' · '+esc(h)+': '+list.filter(t=>t.session===s&&t.hall===h).reduce((a,t)=>a+t.affected,0)+' affected seats (table-wide and seat instructions counted once)</p>').join("");
 const report='<p>CONFIDENTIAL · Confirm suitability against approved menu and allergen data. Unrecorded allergies are not confirmed absent.</p>'+counts+categorySummary(list)+'<table><thead><tr><th>Meal / hall</th><th>Table</th><th>Seat</th>'+(includeNames?"<th>Guest</th>":"")+'<th>Dietary requirement</th><th>Allergy</th><th>Instructions</th></tr></thead><tbody>'+rows.map(({t,r})=>'<tr><td>'+meta(t)+'</td><td>'+esc(t.number)+'</td><td>'+(r.seat||"ALL")+'</td>'+(includeNames?"<td>"+esc(r.guestName||"")+"</td>":"")+'<td>'+esc(r.diet)+'</td><td>'+esc(r.allergy)+'</td><td>'+esc(r.notes)+'</td></tr>').join("")+'</tbody></table>';
 const warn=sheet.status==="Final"?"":'<p><strong>DRAFT — NOT APPROVED FOR SERVICE</strong></p>';
 return '<!doctype html><html lang="en"><meta charset="utf-8"><title>'+title+'</title><style>@page{size:A4 portrait;margin:12mm}body{font:12px Arial,sans-serif;color:#000}h1{font-size:20px}h2{font-size:17px}table{width:100%;border-collapse:collapse;table-layout:fixed}th,td{border:1px solid #777;padding:5px;overflow-wrap:anywhere;vertical-align:top}thead{display:table-header-group}tr,article{break-inside:avoid}.labels{display:grid;grid-template-columns:1fr 1fr;gap:7mm}article{border:1px solid #000;padding:8mm;overflow-wrap:anywhere}article p{margin:5px 0}.number{text-align:center;min-height:45mm}.number div{font-size:52px;font-weight:bold}@media print{button{display:none}.floor-print-page{break-inside:avoid}.floor-print-page svg{width:100%;max-width:180mm!important;max-height:180mm;height:auto}}</style><body>'+(kind==="numbers"?"":header+warn)+(kind==="report"?report:kind==="floor"?floorPrint(list,fixtures):'<div class="labels">'+labels+'</div>')+'<button id="print-seating">Print</button></body></html>';
}
export function openSeatingPrint(kind,tables,e,sheet,scope,number,popup,includeNames=false){
 const markup=seatingPrintDocument(kind,tables,e,sheet,scope,number,includeNames);
 const w=popup||window.open("","_blank");if(!w)throw Error("Allow pop-ups to preview the print report.");installDocumentToolbar(w,markup,{seating:true,logo:kind!=="numbers"&&kind!=="labels"});
}

function categorySummary(tables){
 const scopes=[...new Map(tables.map(t=>[JSON.stringify([t.session,t.hall]),[t.session,t.hall]])).values()];
 return scopes.map(([session,hall])=>{const cats=dietaryTotals(tables.filter(t=>t.session===session&&t.hall===hall));return cats.length?'<p>'+esc(session)+' · '+esc(hall)+' — dietary categories: '+cats.map(c=>esc(c.label)+": "+c.count).join(" | ")+' (categories may overlap)</p>':"";}).join("");
}
function fixtureFields(o){
 const hidden=k=>'<input type="hidden" data-fixture-field="'+k+'" value="'+esc(o[k])+'">';
 return '<div data-floor-fixture-row="'+esc(o.id)+'" hidden>'+["session","hall","type","label","x","y","width","height","rotation"].map(hidden).join("")+'</div>';
}
export function readFloorFixtures(form){
 return [...form.querySelectorAll("[data-floor-fixture-row]")].map(el=>{
  const get=k=>el.querySelector('[data-fixture-field="'+k+'"]').value;
  return {id:el.dataset.floorFixtureRow,session:get("session"),hall:get("hall"),type:get("type"),label:get("label"),...Object.fromEntries(["x","y","width","height","rotation"].map(k=>[k,Number(get(k))]))};
 });
}
function floorEditor(e){
 return '<div data-floor-editor><div class="ops-seat-floor-controls"><div class="ops-work-fields"><label>Meal / hall<select data-floor-scope>'+scopes(e).map(a=>'<option value="'+esc(JSON.stringify(a))+'">'+esc(a.filter(Boolean).join(" · "))+'</option>').join("")+'</select></label></div><div class="ops-work-actions"><button type="button" data-floor-rotate title="Rotate selected table 45 degrees">Rotate 45°</button><button type="button" data-floor-move="-25,0" aria-label="Move selected table left">←</button><button type="button" data-floor-move="25,0" aria-label="Move selected table right">→</button><button type="button" data-floor-move="0,-25" aria-label="Move selected table up">↑</button><button type="button" data-floor-move="0,25" aria-label="Move selected table down">↓</button><label>Seating type (meal / hall)<select data-floor-generate-shape><option value="" disabled>Mixed seating — select type</option><option value="round">Round</option><option value="rectangle">Rectangular</option><option value="cabaret">Cabaret</option><option value="theatre">Theatre rows</option></select></label><label>Guests per table / seats per row<input type="number" data-floor-generate-capacity min="1" max="20" value="10"></label><button type="button" data-ops-action="seating-generate-tables" data-floor-generate>Generate missing seating</button><button type="button" data-floor-add>+ Add table here</button></div></div><p class="ops-work-note">Changing Seating type converts existing seating for the selected meal / hall; capacities, numbers and dietary instructions are retained. Drag seating or service objects. Shift-click multiple objects to align them. Shift/Ctrl-click selects multiple objects; drag or move them together. Undo/redo covers positioning, shape and service-object changes in the current unsaved draft. Click a numbered seat to expand its dietary instructions, or expand its Dietary instructions section below. This is a schematic layout, not a scale venue drawing. Tables over 20 seats use the editor below.</p><div class="ops-work-actions" data-floor-fixture-tools><label>Insert object<select data-floor-fixture-type>'+FLOOR_FIXTURE_TYPES.map(t=>'<option>'+esc(t)+'</option>').join("")+'</select></label><button type="button" data-floor-insert>+ Insert</button><label>Label<input data-floor-fixture-label maxlength="80"></label><label>Width<input data-floor-fixture-width type="number" min="20" max="900" step="5"></label><label>Depth<input data-floor-fixture-height type="number" min="20" max="900" step="5"></label><button type="button" data-floor-fixture-apply>Apply size / label</button><button type="button" data-floor-snap>Snap to grid</button><button type="button" data-floor-align="x">Align vertical</button><button type="button" data-floor-align="y">Align horizontal</button><button type="button" data-floor-history="undo">Undo</button><button type="button" data-floor-history="redo">Redo</button><button type="button" data-floor-fixture-remove>Remove object</button></div><div data-floor-summary aria-live="polite"></div><div data-floor-canvas></div></div>';
}
function layouts(tables){return tables.map((t,i)=>({...t,layout:t.layout||defaultLayout(i,tables.length)}));}
export function convertScopeSeating(tables,scope,shape){
 if(!["round","rectangle","cabaret","theatre"].includes(shape))throw Error("Select a seating type.");
 const scoped=layouts(tables.filter(t=>JSON.stringify([t.session,t.hall])===scope));
 const reflow=scoped.some(t=>(t.layout.shape==="theatre")!==(shape==="theatre"));
 const next=new Map(scoped.map((t,i)=>{
  const position=reflow?(shape==="theatre"?{x:500,y:Math.round(70+860*(i+0.5)/scoped.length),rotation:0}:defaultLayout(i,scoped.length)):t.layout;
  return [t.id,{...t,layout:{...position,shape}}];
 }));
 return tables.map(t=>next.get(t.id)||t);
}
function svgFloor(tables,interactive=false,selected="",fixtures=[],referenceURL=""){
 const placed=layouts(tables),radius=Math.max(15,Math.min(38,Math.floor(370/Math.max(1,Math.ceil(Math.sqrt(placed.length))))));
 const elements=placed.map(t=>{
  const {x,y,rotation,shape}=t.layout,rows=activeRequirements(t),whole=rows.some(r=>r.seat===0),count=affectedSeats(t);
  const seats=Number.isInteger(t.capacity)&&t.capacity>0&&t.capacity<=20?Array.from({length:t.capacity},(_,i)=>{
   const angle=shape==="cabaret"?Math.PI/6+(i+0.5)/t.capacity*(Math.PI*5/3):(i/t.capacity)*Math.PI*2-Math.PI/2;
   const sx=shape==="theatre"?Math.round((i-(t.capacity-1)/2)*24):Math.round(Math.cos(angle)*(radius+13)),sy=shape==="theatre"?0:Math.round(Math.sin(angle)*(radius+13)),marked=whole||rows.some(r=>r.seat===i+1);
   return '<g '+(interactive?'data-floor-seat="'+(i+1)+'" tabindex="0" role="button" aria-label="Table '+esc(t.number)+' seat '+(i+1)+'"':"")+' transform="translate('+sx+' '+sy+')"><circle r="9" stroke="#333" fill="'+(marked&&interactive?"#c5c5c5":"#fff")+'"/><text y="3" font-size="9" text-anchor="middle" fill="#111">'+(i+1)+'</text></g>';
  }).join(""):"";
  const outline=t.id===selected?"#555":"#111";
  const shapeSvg=shape==="theatre"?'<rect x="'+(-t.capacity*12-6)+'" y="-18" width="'+(t.capacity*24+12)+'" height="36" rx="4" fill="none" stroke="'+outline+'" stroke-dasharray="4 3"/>':shape==="rectangle"?'<rect x="'+(-radius)+'" y="'+(-radius*.7)+'" width="'+(2*radius)+'" height="'+(radius*1.4)+'" rx="3" fill="#fff" stroke="'+outline+'" stroke-width="'+(t.id===selected?4:2)+'"/>':'<circle r="'+radius+'" fill="#fff" stroke="'+outline+'" stroke-width="'+(t.id===selected?4:2)+'"/>';
  return '<g transform="translate('+x+' '+y+')" '+(interactive?'data-floor-table="'+esc(t.id)+'"':"")+'><g transform="rotate('+rotation+')">'+shapeSvg+seats+'</g><g transform="translate(0 '+(shape==="theatre"?-26:0)+')" '+(interactive?'data-floor-handle tabindex="0" role="button" aria-label="Select table '+esc(t.number)+'" style="cursor:move"':"")+'><rect x="'+(-radius)+'" y="-15" width="'+(2*radius)+'" height="30" fill="transparent"/><text text-anchor="middle" font-size="'+Math.min(15,radius*.54)+'" font-weight="bold" fill="#111" pointer-events="none">'+esc((shape==="theatre"?"Row ":"")+t.number.slice(0,12))+'</text><text y="13" text-anchor="middle" font-size="10" fill="#111" pointer-events="none">'+esc(interactive?count+" / "+t.capacity:t.capacity+" seats")+'</text></g></g>';
 }).join("");
 const objects=fixtures.map(o=>{
  const color=({"Stage":"#e0e7ff","Buffet table":"#fef3c7","Bar":"#ede9fe","Live counter":"#dcfce7","Dance floor":"#f1f5f9"})[o.type]||"#e5e7eb";
  return '<g transform="translate('+o.x+' '+o.y+')" '+(interactive?'data-floor-object="'+esc(o.id)+'" tabindex="0" role="button" aria-label="'+esc(o.label||o.type)+'" style="cursor:move"':"")+'><g transform="rotate('+o.rotation+')"><rect x="'+(-o.width/2)+'" y="'+(-o.height/2)+'" width="'+o.width+'" height="'+o.height+'" rx="4" fill="'+color+'" stroke="#475569" stroke-width="'+(selected===o.id?4:2)+'"/><text text-anchor="middle" dominant-baseline="middle" font-size="13" fill="#111" pointer-events="none">'+esc(o.label||o.type)+'</text></g></g>';
 }).join("");
 return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1000" width="100%" style="display:block;max-width:760px;'+(interactive?"touch-action:none;":"")+'background:#fff;border:1px solid #aaa" aria-label="Schematic floor plan"><rect x="1" y="1" width="998" height="998" fill="#fff" stroke="#777"/>'+(interactive&&referenceURL?'<image href="'+esc(referenceURL)+'" x="1" y="1" width="998" height="998" preserveAspectRatio="xMidYMid meet" opacity="0.63" pointer-events="none"/>':'')+objects+elements+'</svg>';
}
function floorPrint(tables,fixtures=[]){
 const groups=[...new Map([...tables,...fixtures].map(t=>[JSON.stringify([t.session,t.hall]),[t.session,t.hall]])).values()];
 return groups.map(([s,h],i)=>'<section class="floor-print-page" style="'+(i?"break-before:page;":"")+'"><h2>'+esc(s)+' · '+esc(h)+'</h2><p>Schematic layout — not to scale. Table numbers and capacities only.</p>'+svgFloor(tables.filter(t=>t.session===s&&t.hall===h),false,"",fixtures.filter(t=>t.session===s&&t.hall===h))+'</section>').join("");
}
export function bindFloorEditor(root,remembered={},onScope=()=>{},referenceAssets=[],eventId=""){
 const editor=root.querySelector("[data-seating-editor]"),floor=editor?.querySelector("[data-floor-editor]");if(!floor)return;
 const form=editor.closest("form"),selector=floor.querySelector("[data-floor-scope]"),canvas=floor.querySelector("[data-floor-canvas]"),summary=floor.querySelector("[data-floor-summary]");
 if([...selector.options].some(o=>o.value===remembered.scope))selector.value=remembered.scope;
 const referenceControl=document.createElement("label");referenceControl.textContent="Reference map (optional guide) ";
 const referenceSelect=document.createElement("select");referenceSelect.setAttribute("aria-label","Reference map");referenceControl.append(referenceSelect);floor.insertBefore(referenceControl,summary);
 let referenceId=remembered.reference||"";
 const syncReference=()=>{
  const [session,hall]=JSON.parse(selector.value||"[]");
  const matching=referenceAssets.filter(a=>a.session===session&&a.hall===hall&&isFloorImageName(a.name)&&floorAttachmentURL(eventId,a.id,true));
  referenceSelect.replaceChildren(new Option("No reference map",""),...matching.map(a=>new Option(a.name,a.id)));
  if(!matching.some(a=>a.id===referenceId))referenceId="";
  referenceSelect.value=referenceId;referenceControl.hidden=!matching.length;
  return referenceId?floorAttachmentURL(eventId,referenceId,true):"";
 };

 let selected=remembered.selected||"",drag=null;
 const multi=new Set(remembered.multi||[]),undo=remembered.undo||[],redo=remembered.redo||[];
 const snapshot=()=>({tables:[...editor.querySelectorAll("[data-seat-table]")].map(el=>({id:el.dataset.seatTable,fields:Object.fromEntries(["x","y","rotation","shape"].map(k=>[k,el.querySelector('[data-seat-field="'+k+'"]').value]))})),fixtures:readFloorFixtures(form)});
 const remember=()=>{undo.push(snapshot());if(undo.length>40)undo.shift();redo.length=0;};
 const restore=s=>{for(const t of s.tables){const el=[...editor.querySelectorAll("[data-seat-table]")].find(x=>x.dataset.seatTable===t.id);if(el)for(const [k,v] of Object.entries(t.fields))el.querySelector('[data-seat-field="'+k+'"]').value=v;}fixtureList.innerHTML=s.fixtures.map(fixtureFields).join("");redraw();};
 const selection=()=>multi.size?[...multi]:selected?[selected]:[];
 const publish=()=>onScope({scope:selector.value,selected,multi:[...multi],undo,redo,reference:referenceId});
 const fixtureList=editor.querySelector("[data-floor-fixtures-list]");
 const scopeFixtures=()=>readFloorFixtures(form).filter(o=>JSON.stringify([o.session,o.hall])===selector.value);
 const fixtureField=(id,k)=>[...editor.querySelectorAll("[data-floor-fixture-row]")].find(x=>x.dataset.floorFixtureRow===id)?.querySelector('[data-fixture-field="'+k+'"]');
 const fixture=id=>scopeFixtures().find(o=>o.id===id);
 const writeFixture=(id,p)=>{for(const [k,v] of Object.entries(p)){const field=fixtureField(id,k);if(field)field.value=v;}};
 const objectInput=k=>floor.querySelector("[data-floor-fixture-"+k+"]");
 const syncFixtureTools=()=>{const o=fixture(selected);for(const k of ["label","width","height"]) {const f=objectInput(k);f.disabled=!o;f.value=o?.[k]??"";}for(const k of ["apply","remove"])objectInput(k).disabled=!o;};
 const fields=id=>[...editor.querySelectorAll("[data-seat-table]")].find(el=>el.dataset.seatTable===id);
 const scopeTables=()=>readSeating(form).filter(t=>JSON.stringify([t.session,t.hall])===selector.value);
 const redraw=()=>{
  const all=readSeating(form),list=all.filter(t=>JSON.stringify([t.session,t.hall])===selector.value);
  const objects=scopeFixtures();
  const shapes=[...new Set(list.map(t=>t.layout?.shape||"round"))],shapeControl=floor.querySelector("[data-floor-generate-shape]");
  if(shapes.length)shapeControl.value=shapes.length===1?shapes[0]:"";
  else if(!shapeControl.value)shapeControl.value="round";
  const available=new Set([...list,...objects].map(t=>t.id));for(const id of multi)if(!available.has(id))multi.delete(id);
   if(!available.has(selected))selected=[...multi][0]||"";
  const referenceURL=syncReference();canvas.innerHTML=svgFloor(list,true,selected,objects,referenceURL);syncFixtureTools();
  for(const el of canvas.querySelectorAll("[data-floor-table],[data-floor-object]"))if(multi.has(el.dataset.floorTable||el.dataset.floorObject)){el.setAttribute("aria-selected","true");el.style.filter="drop-shadow(0 0 4px #2563eb)";}
  for(const b of floor.querySelectorAll("[data-floor-history]"))b.disabled=!(b.dataset.floorHistory==="undo"?undo:redo).length;
  summary.textContent=(selection().length?selection().length+" selected · ":"")+list.filter(t=>t.layout?.shape!=="theatre").length+" tables · "+list.filter(t=>t.layout?.shape==="theatre").length+" theatre rows · "+list.reduce((a,t)=>a+(Number.isInteger(t.capacity)?t.capacity:0),0)+" seats · "+list.reduce((a,t)=>a+affectedSeats(t),0)+" dietary seats"+(referenceURL?" · Reference overlay is a visual guide, not a scale layout.":"");
  const byId=new Map([...editor.querySelectorAll("[data-seat-table]")].map(el=>[el.dataset.seatTable,el]));
  for(const t of all){const el=byId.get(t.id);if(el)el.querySelector("[data-seat-count]").textContent=affectedSeats(t);}
  publish();
 };
 const current=id=>layouts(scopeTables()).find(t=>t.id===id)|| (fixture(id)?{layout:fixture(id)}:null);
 const update=(id,p)=>{if(fixture(id)){writeFixture(id,p);return;}const el=fields(id);if(!el)return;const v={...current(id)?.layout,...p};for(const k of ["x","y","rotation","shape"])el.querySelector('[data-seat-field="'+k+'"]').value=v[k];};
 const clamp=n=>Math.max(40,Math.min(960,Math.round(n)));
 const moveGroup=(positions,dx,dy)=>{const values=[...positions.values()];if(!values.length)return;dx=Math.max(40-Math.min(...values.map(p=>p.x)),Math.min(960-Math.max(...values.map(p=>p.x)),dx));dy=Math.max(40-Math.min(...values.map(p=>p.y)),Math.min(960-Math.max(...values.map(p=>p.y)),dy));for(const [id,p] of positions)update(id,{x:clamp(p.x+dx),y:clamp(p.y+dy)});};
 const positions=()=>new Map(selection().map(id=>[id,current(id)?.layout]).filter(([,p])=>p));
 const seatClick=(id,seat)=>{
  const el=fields(id);if(!el)return;
  const details=el.querySelector("[data-seat-dietary]");if(details)details.open=true;
  const existing=[...el.querySelectorAll("[data-seat-requirement]")].find(r=>Number(r.querySelector('[data-seat-field="seat"]').value)===seat);
  if(existing){existing.querySelector('[data-seat-field="diet"]').focus();return;}
  const add=el.querySelector('[data-ops-action="seating-add-requirement"]');if(add){add.dataset.requestedSeat=String(seat);add.click();const fresh=[...root.querySelectorAll("[data-seat-table]")].find(x=>x.dataset.seatTable===id);const expanded=fresh?.querySelector("[data-seat-dietary]");if(expanded)expanded.open=true;[...(fresh?.querySelectorAll("[data-seat-requirement]")||[])].find(r=>Number(r.querySelector('[data-seat-field="seat"]').value)===seat)?.querySelector('[data-seat-field="diet"]').focus();}
 };
 referenceSelect.addEventListener("change",()=>{referenceId=referenceSelect.value;redraw();});
 selector.addEventListener("change",()=>{selected="";multi.clear();floor.querySelector("[data-floor-generate-shape]").value="round";redraw();});
 floor.querySelector("[data-floor-generate-shape]").addEventListener("change",ev=>{
  const shape=ev.target.value,list=scopeTables();if(!shape||!list.length)return;
  remember();
  for(const t of convertScopeSeating(list,selector.value,shape)){
   const el=fields(t.id);
   for(const k of ["x","y","rotation","shape"])el.querySelector('[data-seat-field="'+k+'"]').value=t.layout[k];
  }
  redraw();
 });
 for(const b of floor.querySelectorAll("[data-floor-history]"))b.onclick=()=>{const from=b.dataset.floorHistory==="undo"?undo:redo,to=b.dataset.floorHistory==="undo"?redo:undo;if(from.length){to.push(snapshot());restore(from.pop());}};
 for(const b of floor.querySelectorAll("[data-floor-align]"))b.onclick=()=>{const ids=selection(),key=b.dataset.floorAlign;if(ids.length<2)return;const values=ids.map(id=>current(id)?.layout?.[key]).filter(Number.isFinite);if(!values.length)return;remember();const v=clamp(values.reduce((a,b)=>a+b,0)/values.length);for(const id of ids)if(current(id))update(id,{[key]:v});redraw();};
 floor.querySelector("[data-floor-insert]").onclick=()=>{if(!selector.value)return;const [session,hall]=JSON.parse(selector.value),type=objectInput("type").value;if(readFloorFixtures(form).length>=120)return;remember();multi.clear();const o={id:crypto.randomUUID(),session,hall,type,label:type,x:500,y:100,width:type==="Stage"?300:150,height:70,rotation:0};fixtureList.insertAdjacentHTML("beforeend",fixtureFields(o));selected=o.id;redraw();};
 objectInput("apply").onclick=()=>{const o=fixture(selected);if(!o)return;remember();const num=k=>Math.max(20,Math.min(900,Math.round(Number(objectInput(k).value)||o[k])));writeFixture(o.id,{label:objectInput("label").value.trim().slice(0,80),width:num("width"),height:num("height")});redraw();};
 objectInput("remove").onclick=()=>{if(!fixture(selected))return;remember();fixtureField(selected,"type")?.closest("[data-floor-fixture-row]")?.remove();selected="";redraw();};
 floor.querySelector("[data-floor-snap]").onclick=()=>{if(!selected)return;const p=current(selected)?.layout;if(p){remember();update(selected,{x:clamp(Math.round(p.x/25)*25),y:clamp(Math.round(p.y/25)*25)});redraw();}};
 floor.querySelector("[data-floor-generate]")?.addEventListener("click",ev=>{const b=ev.currentTarget;b.dataset.scope=selector.value;b.dataset.capacity=floor.querySelector("[data-floor-generate-capacity]").value;b.dataset.shape=floor.querySelector("[data-floor-generate-shape]").value;});
 floor.querySelector("[data-floor-add]").addEventListener("click",()=>{const add=editor.querySelector('[data-ops-action="seating-add-table"]');if(add){add.dataset.scope=selector.value;add.dataset.shape=floor.querySelector("[data-floor-generate-shape]").value||"round";add.dataset.capacity=floor.querySelector("[data-floor-generate-capacity]").value;add.click();}});
 floor.querySelector("[data-floor-rotate]").addEventListener("click",()=>{if(selection().length){remember();for(const [id,p] of positions())update(id,{rotation:(p.rotation+45)%360});redraw();}});
 for(const btn of floor.querySelectorAll("[data-floor-move]"))btn.addEventListener("click",()=>{if(selection().length){remember();const [dx,dy]=btn.dataset.floorMove.split(",").map(Number);moveGroup(positions(),dx,dy);redraw();}});
 editor.addEventListener("input",ev=>{if(ev.target.matches("[data-seat-field]")&&!["scope","shape"].includes(ev.target.dataset.seatField))redraw();});
 let shapeBefore=null;
 editor.addEventListener("focusin",ev=>{if(ev.target.dataset.seatField==="shape")shapeBefore=snapshot();});
 editor.addEventListener("change",ev=>{if(ev.target.dataset.seatField==="scope")redraw();if(ev.target.dataset.seatField==="shape"){const el=ev.target.closest("[data-seat-table]"),id=el.dataset.seatTable,shape=ev.target.value;
  if(shapeBefore){undo.push(shapeBefore);if(undo.length>40)undo.shift();redo.length=0;shapeBefore=null;}
  const list=readSeating(form).filter(t=>JSON.stringify([t.session,t.hall])===el.querySelector('[data-seat-field="scope"]').value);
  const t=layouts(list).find(t=>t.id===id);if(t)for(const k of ["x","y","rotation","shape"])el.querySelector('[data-seat-field="'+k+'"]').value=k==="shape"?shape:t.layout[k];
  redraw();}});
 canvas.addEventListener("keydown",ev=>{if(!["Enter"," "].includes(ev.key))return;const el=ev.target.closest("[data-floor-table],[data-floor-object]");if(!el)return;ev.preventDefault();selected=el.dataset.floorTable||el.dataset.floorObject;const seat=ev.target.closest("[data-floor-seat]");if(seat){publish();seatClick(selected,Number(seat.dataset.floorSeat));}else redraw();});
 canvas.addEventListener("pointerdown",ev=>{const el=ev.target.closest("[data-floor-table],[data-floor-object]");if(ev.button!==0)return;if(!el){multi.clear();selected="";redraw();return;}const id=el.dataset.floorTable||el.dataset.floorObject;
  if(ev.shiftKey||ev.ctrlKey||ev.metaKey){if(!multi.size&&selected)multi.add(selected);if(multi.has(id))multi.delete(id);else multi.add(id);selected=multi.has(id)?id:([...multi][0]||"");redraw();return;}
  const seat=ev.target.closest("[data-floor-seat]");if(seat){multi.clear();selected=id;publish();seatClick(id,Number(seat.dataset.floorSeat));return;}
  if(!multi.has(id))multi.clear();selected=id;const p=positions(),rect=canvas.querySelector("svg").getBoundingClientRect();if(!p.size||!rect.width||!rect.height)return;
  drag={pointer:ev.pointerId,px:ev.clientX,py:ev.clientY,positions:p,w:rect.width,h:rect.height,moved:false,before:snapshot()};canvas.setPointerCapture(ev.pointerId);ev.preventDefault();
 });
 canvas.addEventListener("pointermove",ev=>{if(!drag||ev.pointerId!==drag.pointer)return;const dx=ev.clientX-drag.px,dy=ev.clientY-drag.py;if(!drag.moved&&Math.hypot(dx,dy)<3)return;drag.moved=true;
  moveGroup(drag.positions,dx*1000/drag.w,dy*1000/drag.h);
  for(const el of canvas.querySelectorAll("[data-floor-table],[data-floor-object]")){const id=el.dataset.floorTable||el.dataset.floorObject;if(drag.positions.has(id)){const p=current(id).layout;el.setAttribute("transform","translate("+p.x+" "+p.y+")");}}
 });
 const end=ev=>{if(!drag||ev.pointerId!==drag.pointer)return;const d=drag;drag=null;if(ev.type==="pointercancel"){restore(d.before);return;}if(d.moved){undo.push(d.before);if(undo.length>40)undo.shift();redo.length=0;}redraw();};
 canvas.addEventListener("pointerup",end);canvas.addEventListener("pointercancel",end);canvas.addEventListener("lostpointercapture",end);
 redraw();
}

// Explicit, recipient-specific projections of saved Event Sheet data.
// No finance, commercial rates, guest names or raw client approval evidence.
function legacyDrinksPackageName(pack){return ({'Full':'Standard Soft','Soft Drink Package':'Standard Soft','Standard Soft':'Standard Soft','Table drinks':'Table Only','Table Drink Package':'Table Only','TableOnly':'Table Only','Table Only':'Table Only','No drinks':'No Drinks','No':'No Drinks','None':'No Drinks','No Drinks':'No Drinks','Reception':'Alcohol tier review required'}[pack]||'Not recorded');}
export function tableDrinksMarkup(plans,session){
 const rows=tableDrinksForSession(plans,session),groups=new Map();
 for(const row of rows){if(!groups.has(row.kind))groups.set(row.kind,[]);groups.get(row.kind).push(row.label);}
 return groups.size?'<div class="ops-table-drinks"><strong>Table drinks</strong>'+[...groups].map(([kind,labels])=>'<div>'+esc(kind)+': '+labels.map(esc).join(", ")+'</div>').join("")+'</div>':"";
}
export function drinksSessionList(sessions,packages,{itemsOnly=false}={}){
 const rows=Array.isArray(sessions)?sessions:[],plans=Array.isArray(packages)?packages:[];
 return rows.map(s=>{
  const chosen=plans.filter(p=>Array.isArray(p.sessions)&&p.sessions.includes(s.name));
  const groups=new Map();
  for(const p of chosen)for(const i of p.items||[]){if(packageTableDrinkRows(p,[i]).length)continue;if(!groups.has(i.group))groups.set(i.group,new Set());groups.get(i.group).add(i.label);}
  const chargeNotes=chosen.flatMap(p=>p.chargeNotes||[]);const notes=chargeNotes.length?'<div class="ops-charge-notes"><strong>Additional applicable charges</strong>'+chargeNotes.map(n=>'<p>'+esc(n)+'</p>').join('')+'</div>':'';
  const details=[...groups].map(([group,items])=>'<li><strong>'+esc(group)+':</strong> '+[...items].map(esc).join(', ')+'</li>').join('');
  return '<section class="ops-drinks-session">'+(itemsOnly?'':'<h4>'+esc(s.name)+' · '+esc(s.pax??0)+' guests'+(s.hall?' · '+esc(s.hall):'')+'</h4><p><strong>'+esc(chosen.map(p=>p.name).join(' + ')||legacyDrinksPackageName(s.pack))+'</strong></p>')+tableDrinksMarkup(plans,s.name)+(details?'<ul>'+details+'</ul>':chosen.some(p=>p.calculationMode==='None')?'<p>No package drinks selected.</p>':chosen.some(p=>p.calculationMode)?'<p>Existing service formula; review item quantities in Drinks PO.</p>':'<p>No approved item list recorded for this session.</p>')+notes+'</section>';
 }).join('');
}
const EVENT_PRINT_STYLE=`
@page{size:A4 portrait;margin:9mm}
*{box-sizing:border-box}
html{print-color-adjust:exact;-webkit-print-color-adjust:exact}
body{font:10px/1.3 Arial,sans-serif;color:#222;background:#fff;margin:0}
h1{font-size:16px;line-height:1.2;margin:0}
h2{font-size:11px;margin:0;padding:4px 5px;background:var(--section-ink);color:#222;border-bottom:1px solid #555;break-after:avoid}
h4{font-size:10px;margin:0;break-after:avoid}
section{--section-ink:#d5c5a0;--section-tint:#e8dfca;--section-line:#555;border:1px solid #555;border-radius:0;padding:0;margin:0 0 4px;min-width:0;background:#fff}
.event-heading{background:#fff;color:#222;border:1px solid #555;border-radius:0;padding:0;margin:0 0 4px;break-inside:avoid}
.event-heading h1{background:#d5c5a0;color:#222;padding:4px 5px}
.event-heading .brand{background:#d5c5a0;color:#222;font-size:10px;font-weight:bold;letter-spacing:1px;padding:3px 5px;margin:0}
.event-heading p{margin:3px 5px;color:#222}
.event-heading .event-approval{display:block;padding:3px 5px;color:#713f12;font-size:9px;font-weight:bold;border-bottom:1px solid #555}
.event-heading .event-approval.is-final{color:#14532d}
table{width:100%;border-collapse:collapse;margin:0;table-layout:auto}
th,td{border:1px solid #555;padding:3px 4px;vertical-align:top;overflow-wrap:anywhere;text-align:left}
th{background:#e8dfca;color:#222;font-weight:bold}
tbody tr,tbody td{background:#fff;color:#111}
thead{display:table-header-group}tr{break-inside:avoid}
p{white-space:pre-wrap;overflow-wrap:anywhere;margin:3px 5px}
.event-note-box{background:#fff;break-inside:avoid}
.document-reference{font-size:9px;border:1px solid #555;padding:4px 5px;margin:0 0 4px;color:#222}
.reference-overview{display:grid;grid-template-columns:2fr 1fr;gap:0;align-items:start}
.reference-overview.single{grid-template-columns:1fr}
.reference-overview table{table-layout:fixed}
.reference-overview th{width:38%}
.ops-inline-menu-head,.ops-inline-meal-total{display:flex;flex-wrap:wrap;gap:3px 8px;align-items:baseline;padding:3px 5px}
.ops-inline-menu-meal{margin:0;border:1px solid #555;background:#fff}
.ops-inline-menu-meal h4,.ops-drinks-session h4{background:#d5c5a0;color:#222;padding:4px 5px;border-bottom:1px solid #555}
.ops-inline-menu-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0}
.ops-inline-menu-dish{display:flex;flex-direction:column;gap:1px;padding:3px 4px;border:1px solid #777;background:#fff;min-width:0;overflow-wrap:anywhere;break-inside:avoid}
.ops-inline-menu-dish small,.ops-inline-meal-total small,.ops-work-note{font-size:9px}
.ops-inline-meal-total{background:#fff;border-top:1px solid #555;break-inside:avoid}
.ops-inline-meal-total strong{flex-basis:100%;background:#e8dfca;color:#222;padding:3px 4px}
.ops-menu-declared,.ops-menu-may{color:#111}
.ops-drinks-session{margin:0;padding:4px;break-inside:avoid}
.ops-drinks-session ul{margin:3px 0;padding-left:15px;overflow-wrap:anywhere}
.ops-drinks-session li{margin:1px 0}
.two-col{column-count:2;column-gap:4mm}
.bar-service-table{table-layout:fixed;width:100%;border-collapse:collapse}.bar-service-table td,.bar-service-table th{vertical-align:top;overflow-wrap:anywhere}.bar-service-table .bar-hall-heading th{background:#d5c5a0;color:#28241c;text-align:left}.bar-pax{display:inline;font-weight:400;font-size:9px}.bar-package-cell>div{margin-bottom:3px}
@media screen{body{max-width:210mm;margin:10px auto;padding:9mm;border:1px solid #555}button{padding:6px 10px}}
@media print{button{display:none}}
.reference-menu-row{display:grid;grid-template-columns:minmax(0,1fr);align-items:start;gap:3mm}.reference-menu-row[data-menu-columns="2"]{grid-template-columns:repeat(2,minmax(0,1fr))}.reference-menu-stack{display:grid;gap:2mm;align-content:start;min-width:0}.reference-menu-column{border:1px solid #b9aa8b;min-width:0;text-align:left;background:#fff;margin:0}.reference-menu-column h4,.reference-menu-column h5{background:#d5c5a0;color:#222;padding:3px 5px;margin:0;border-bottom:1px solid #b9aa8b;break-after:avoid}.reference-menu-column h5{background:#E9DEC4;color:#513D20;font-size:10px}.reference-menu-dish{padding:2px 5px;break-inside:avoid;overflow-wrap:anywhere;border-bottom:1px solid #eee}.reference-menu-dish :is(small,span){display:block;font-size:9px}.reference-menu-dish .ops-menu-declared{color:#a00000}.reference-meal-note,.reference-menu-empty{padding:4px 5px;margin:0}.reference-meal-note{border-top:1px solid #b9aa8b}.reference-menu-column .ops-inline-meal-total{padding:4px 5px}.reference-menu-column .ops-inline-meal-total span{display:block}
.reference-menu-column[data-meal-kind="breakfast"]>h4{background:#D7E4CE;color:#29462B}
.reference-menu-column[data-meal-kind="lunch"]>h4{background:#D8E4EF;color:#244663}
.reference-menu-column[data-meal-kind="hi-tea"]>h4{background:#EADFCB;color:#594629}
.reference-menu-column[data-meal-kind="reception"]>h4{background:#E3D9ED;color:#58406D}
.reference-menu-column[data-meal-kind="dinner"]>h4{background:#CBB78D;color:#513D20}

/* Compact dish declaration line: keep both labelled values legible and wrap naturally. */
.ops-allergen-line{font-size:11px;line-height:1.3;overflow-wrap:anywhere}
.ops-allergen-line>span{display:inline!important}
.ops-allergen-line .ops-menu-declared{color:#a00000!important;-webkit-text-fill-color:#a00000!important}
.ops-allergen-line .ops-menu-may{color:#805500!important;-webkit-text-fill-color:#805500!important}
.ops-allergen-legend{font-size:11px;margin:3px 0 5px;color:#333}
`;
export function eventSheetPrintDocument(kind,event,sheet,{preview=false,previewOrigin="",previewDrinks=null}={}){
 // Package-picker snapshots are reference-only; never use them in issued documents.
 if(!preview||kind!=="planner")previewDrinks=null;
 if(!['planner','client','venue','operations','staffing'].includes(kind))throw Error("Unknown Event Sheet print version.");
 if(!Number.isSafeInteger(sheet?.revision)||sheet.revision<(preview?0:1))throw Error("Save the Event Sheet first.");
 const d=printRooms(sheet,event),info=d.eventInfo||{},rows=v=>Array.isArray(v)?v:[];
 const final=sheet.status==="Final"&&sheet.plannerApproved===true&&sheet.clientApproved===true;
 if(kind==='staffing'&&!final)throw Error("Final Client and Planner approval is required for staffing handover.");
 const preliminary=kind==='operations'&&!final;
 const planner=kind==='planner',internal=planner||kind==='operations'||kind==='staffing',client=kind==='client',venue=kind==='venue';
 const table=(title,head,data,style="event-overview",spans=null)=>'<section class="'+style+'"><h2>'+esc(title)+'</h2><table><thead><tr>'+head.map(x=>'<th>'+esc(x)+'</th>').join('')+'</tr></thead><tbody>'+data.map((row,i)=>'<tr>'+row.map((x,j)=>spans&&j===0&&!spans[i]?"":'<td'+(j===0&&spans?.[i]>1?' rowspan="'+spans[i]+'"':'')+'>'+esc(x??"")+'</td>').join('')+'</tr>').join('')+'</tbody></table></section>';
 const para=(title,value,rich=null)=>value?(rich?'<div class="event-instruction"><strong>'+esc(title)+':</strong> <div class="ops-rich-print">'+renderRichNote(value,rich)+'</div></div>':'<p><strong>'+esc(title)+':</strong> '+esc(value)+'</p>'):'';
 const boxNotes=(title,style,parts)=>{const body=parts.filter(Boolean).join("");return body?'<section class="'+style+' event-note-box"><h2>'+esc(title)+'</h2>'+body+'</section>':'';};
 const sections=[];
 const sessions=Array.isArray(info.sessions)?info.sessions:rows(event.sessions);
 const label=kind.charAt(0).toUpperCase()+kind.slice(1);
 const status=preview?"LIVE REFERENCE PREVIEW — NOT A SERVICE OR PRINT ISSUE":sheet.archive?"ARCHIVED REVISION — NOT A CURRENT SERVICE ISSUE":final?"FINAL — approved Event Sheet":preliminary?"PRELIMINARY — Event Overview & Run Sheet only":"DRAFT / UNDER REVIEW — NOT APPROVED FOR SERVICE";
 const detailRows=[["Event ref",event.bookingCode||info.eventNo||event.no],...(event.bookingCode?[["Event no.",info.eventNo||event.no]]:[]),["Event title",info.title||event.title],["Venue",info.venueName||event.venue],["Date",info.date||event.date],["Event type",d.eventType],["Arrival",info.arrivalTime],...(client||planner||internal&&!preliminary?[["Bride / Groom",[d.brideName,d.groomName].filter(Boolean).join(" / ")]]:[]),...(internal&&!preliminary?[["Contact on the day",[info.dayName,info.dayPhone].filter(Boolean).join(" · ")]]:[]),...(planner?[["Venue contact",[info.venueContactName,info.venueContactPhone].filter(Boolean).join(" · ")],["Client contact",[info.clientContactName,info.clientContactPhone].filter(Boolean).join(" · ")]]:[])];
 const office=planner?rows(event.officeBookings).filter(x=>x.status!=="Not required"||x.supplier):[];
 const details='<table><tbody>'+detailRows.filter(x=>x[1]).map(([k,v])=>'<tr><th scope="row">'+esc(k)+'</th><td>'+esc(v)+'</td></tr>').join("")+'</tbody></table>';
 const allocations=planner?'<table><thead><tr><th colspan="2">Office to Arrange</th></tr></thead><tbody>'+(office.length?office.map(x=>'<tr><th>'+esc(x.type)+'</th><td>'+esc([x.supplier||"Not assigned",x.status].filter(Boolean).join(" · "))+'</td></tr>').join(""):'<tr><td colspan="2">No linked allocations recorded in this document.</td></tr>')+'</tbody></table>':"";
 sections.push('<header class="event-heading"><p class="brand">RAGASAAN</p><h1>Event Sheet · '+esc(label)+' version</h1><p class="event-approval'+(final?' is-final':'')+'">'+esc(status)+(preview?(sheet.revision?' · Saved revision '+esc(sheet.revision):' · Not yet saved'):' · Revision '+esc(sheet.revision))+'</p><div class="reference-overview'+(planner?'':' single')+'">'+details+allocations+'</div></header>');
 if(sheet.archive)sections.push(boxNotes("Historical copy","event-notes",[para("Capture type",sheet.archive.provenance==="legacy-capture"?"Legacy capture — linked Planning details reflect migration capture, not necessarily original approval.":"Captured at final approval"),para("Captured",sheet.archive.capturedAt?new Date(sheet.archive.capturedAt*1000).toLocaleString("en-GB",{timeZone:"Europe/London"}):""),para("Planning snapshot",sheet.archive.hasPlanningSnapshot?"Captured":"Unavailable; no live data substituted")]));
 const mealTiming=x=>(Array.isArray(d.itinerary)?d.itinerary:[]).find(r=>r.session===x.name&&[x.name,x.name+" service","Formal "+x.name+" service"].some(v=>String(r.activity||"").toLowerCase()===v.toLowerCase()));
 const access=(Array.isArray(d.itinerary)?d.itinerary:[]).find(r=>!r.session&&/^supplier access$/i.test(r.activity||""));
 if(access?.start)sections.push(boxNotes("Supplier access","event-overview",[para("Access",access.start)]));
 const showPackages=!preliminary&&(internal||client),showCounters=sessions.some(s=>counterFields(s)?.counters);
 sections.push(table("Event overview / meal sessions",["Meal","Guests","Hall","Opening","Closing",...(showCounters?["Counters"]:[]),...(showPackages?["Drinks package"]:[])],sessions.map(x=>{const timing=mealTiming(x),packages=rows(d.approvedDrinksPackages).filter(p=>p.sessions?.includes(x.name)),draft=previewDrinks?.find(p=>p.session===x.name);return [x.name,x.pax,x.hall||(info.hall??event.hall??""),timing?.start||"",timing?runSheetFinish(timing):"",...(showCounters?[counterFields(x)?.counters??"—"]:[]),...(showPackages?[draft?[draft.name,draft.shared?.length?"shared "+draft.shared.join(" & "):"",draft.status].filter(Boolean).join(" · "):packages.map(p=>p.name+(p.sessions.length>1?" · shared "+p.sessions.join(" & "):"")).join(" + ")||legacyDrinksPackageName(x.pack)]:[])];})));
 const timeline=combinedRunSheet(event,sheet,{includeCourses:!venue,menuState:eventMenuSummary(sheet.menuReview,sheet.revision).state});
 sections.push(table("Itinerary / run sheet",["Time","Activity",...(internal?["Ownership / Instructions"]:[])],timeline.rows.map(x=>[[x.start,runSheetFinish(x)].filter(Boolean).join(" – "),[x.activity+(x.source!=="Itinerary"?" · "+x.source:"")+(x.review?" · Review":""),[x.session,x.hall].filter(Boolean).join(" / ")].filter(Boolean).join("\n"),...(internal?[[x.team,x.notes].filter(Boolean).join("\n")]:[])]),"event-itinerary",itinerarySpans(timeline.rows)));
 if(timeline.warnings.length)sections.push(boxNotes("Timing review","event-itinerary",timeline.warnings.map(w=>para("Review",w))));
 if(internal)sections.push(boxNotes("Run sheet notes","event-itinerary",[para("Run sheet",d.runSheet,d.runSheetRich)]));
 if(!preliminary){
  sections.push(groupedSetupPrint(sessions,d,event,internal||client,internal,previewDrinks));
  if(rows(d.seating).length)sections.push('<p class="document-reference">Floor Plan — separate document. Use the Floor Plan tab to print the saved schematic for this event.</p>');
  if(internal||venue)sections.push(boxNotes("Venue instructions","event-setup",[para("Setup instructions",d.venueNotes,d.venueNotesRich),para("Seating instructions",d.seatingNotes,d.seatingNotesRich)]));
  if(internal||client){
   const reviewed=sheet.menuReview;
   const current=eventMenuSummary(reviewed,sheet.revision);
   if((current.state==='draft'&&(!final||reviewed.locked===true&&reviewed.approvalStatus==='Final'))||(!final&&current.state==='preview')){
    sections.push('<section class="event-menu-summary"><h2>Menu &amp; Allergen Summary</h2>'+eventMenuSummaryMarkup(reviewed,sheet.revision,"",null,{reference:true,mealInstructions:internal?rows(d.mealInstructions):[],selectedSessions:sessions})+'</section>');
   }else{
    sections.push(table("Menu course information — source draft; verify against Menu Studio",["Meal","Course","Time","Serving","Dishes"],rows(d.menus).map(x=>[x.session,x.course,x.time,x.servingType,rows(x.dishes).join(", ")]),"event-food"));
    sections.push('<section class="event-menu-summary"><h2>Menu &amp; Allergen Summary</h2><p>'+(preview&&sheet.liveDraft?'Live edits have no verified declarations. Open Menu &amp; Allergen Summary for the saved revision.':'Current revision-linked allergen summary unavailable. Verify the approved Menu Studio record before service.')+' Empty declarations are not proof of allergen-free status.</p></section>');
   }
   if(internal){const summaryShown=(current.state==='draft'&&(!final||reviewed.locked===true&&reviewed.approvalStatus==='Final'))||(!final&&current.state==='preview');const included=new Set(summaryShown?[...current.meals.map(m=>m.name),...sessions.filter(s=>Number(s.pax)>0).map(s=>s.name)].map(n=>String(n).trim().toLowerCase()):[]);const remaining=rows(d.mealInstructions).filter(n=>!included.has(String(n.session).trim().toLowerCase()));sections.push(boxNotes("Additional / unallocated special instructions","event-notes",[...remaining.map(n=>para(n.session,n.note,n.rich)),para("Unallocated special instructions",d.specialRequests,d.specialRequestsRich)]));}
   if(client)sections.push(boxNotes("Personalisation","event-overview",[para("Bride / groom",[d.brideName,d.groomName].filter(Boolean).join(" & "))]));
  }
  if(planner||kind==="operations")sections.push(boxNotes("Menu card & Signage Note","event-notes",[para("Menu Card Note",d.welcomeNote,d.welcomeRich),para("Signage Note",d.signageNote,d.signageRich)]),...(!d.plannerArrangeHidden?[boxNotes("Planner to Arrange","event-notes",[para("Instructions",d.plannerArrangeNote,d.plannerArrangeRich)])]:[]));
  if(planner||kind==="operations"){const arrangements=arrangementPrintRows(d.arrangements);if(arrangements.length)sections.push(boxNotes("Event Arrangements","event-notes",arrangements.map(a=>'<div class="event-arrangement-print"><h3>'+esc(a.title)+'</h3>'+a.fields.map(f=>'<div class="event-instruction">'+(f.label?'<strong>'+esc(f.label)+':</strong> ':"")+'<div class="ops-rich-print">'+renderRichNote(f.note,f.rich)+'</div></div>').join("")+'</div>')));}
  // Selected package items are already shown once in the hall-grouped Bar Setup.
  if(internal){sections.push(boxNotes("Packages / service","event-drinks",[para("Service instructions",d.packageNotes,d.packageNotesRich)]),boxNotes("Staffing & briefing","event-staffing",[para("Staff briefing",d.staffingBriefing),para("Staffing / transport",d.staffingNotes)]));}
  if((planner||kind==='operations')&&rows(d.supplierPlan).length)sections.push(table("Supplier coordination",["Type","Supplier","Contact","Status","Arrival","Collection","Instructions"],rows(d.supplierPlan).map(x=>[x.kind,x.supplier,[x.contact,x.phone,x.email].filter(Boolean).join(" · "),x.status,x.arrival,x.collection,x.notes]),"event-supplier"));
  if(venue)sections.push('<p>Use the separate Venue Mis-en-place Sheet for venue-provided CCLG equipment and quantities.</p>');
 }
 const previewStyle=preview?'<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src '+esc(previewOrigin||"'self'")+'; img-src data:; base-uri \'none\'; form-action \'none\'"><link rel="stylesheet" href="/event-sheet-reference.css">':'<style>'+EVENT_PRINT_STYLE+'</style>';
 // Preserve validated rich notes and fixed table widths without blocked inline declarations.
 const body=sections.join("");
 const rendered=preview?body.replace(/(<[a-z][^<>]*?) style="([^"]*)"/gi,'$1 data-preview-style="$2"'):body;
 return '<!doctype html><html lang="en"><meta charset="utf-8"><title>Event Sheet · '+esc(label)+'</title>'+previewStyle+'<body>'+rendered+(preview?'':'<button id="print-event-sheet">Print / Save PDF</button>')+'</body></html>';
}
// Hall grouping and the three-column Bar table are shared by entry and print.
// Render callbacks supply editable controls or saved, escaped text, never copies
// of the event's underlying package/itinerary records.
export function hallSetupGroups(sessions,records,defaultHall=""){
 const groups=new Map(),hallFor=x=>x.hall||sessions.find(m=>m.name===x.session)?.hall||defaultHall||"";
 const entries=(Array.isArray(records)?records:[]).map(x=>({...x,hall:hallFor(x)}));
 for(const meal of sessions){const hall=hallFor({hall:meal.hall,session:meal.name});if(meal.name&&!entries.some(x=>x.session===meal.name&&x.hall===hall))entries.push({session:meal.name,hall,generated:true});}
 for(const [index,x] of entries.entries()){const hall=x.hall||"Unassigned hall";if(!groups.has(hall))groups.set(hall,[]);groups.get(hall).push({...x,index});}
 return groups;
}
export function barServiceTable(sessions,groups,{editable=false,internalStatus=true,packageCell=()=>"",instructionCell=()=>"",editor="",itinerary=[]}={}){
 const seen=new Set(),rank=new Map(orderMealSessions(sessions,itinerary).map((s,i)=>[s.name,i]));
 const order=x=>rank.get(x.session)??Number.MAX_SAFE_INTEGER;
 const sorted=[...groups].map(([hall,entries])=>[hall,[...entries].sort((a,b)=>order(a)-order(b))]).sort((a,b)=>order(a[1][0]||{})-order(b[1][0]||{}));
 const body=sorted.map(([hall,entries])=>'<tr class="bar-hall-heading"><th colspan="3">'+esc(hall==='Unassigned hall'?'Unassigned hall — assign in Event details':hall)+'</th></tr>'+entries.map(x=>{
  const meal=sessions.find(m=>m.name===x.session),primary=!!meal&&!seen.has(meal.name)&&(!meal.hall||meal.hall===hall);
  if(primary)seen.add(meal.name);
  const attrs=editable?' data-bar-row="'+x.index+'"'+(primary?' data-bar-package-session="'+esc(meal.name)+'"':''):"";
  return '<tr'+attrs+'><th scope="row">'+esc(x.session||"General / activity")+(meal?'<span class="bar-pax"> · '+esc(meal.pax??0)+' PAX</span>':"")+'</th><td class="bar-package-cell">'+packageCell(x,meal,primary)+'</td><td class="bar-instructions-cell">'+instructionCell(x,meal,primary)+'</td></tr>';
 }).join("")).join("");
 return '<table class="hall-grouped-print bar-service-table" data-bar-service-table><colgroup><col style="width:18%"><col style="width:35%"><col style="width:47%"></colgroup><thead><tr><th>Meal / PAX</th><th>Selected drinks</th><th>Bar / Service instructions</th></tr></thead><tbody>'+body+(editor?'<tr data-bar-editor-row><td colspan="3">'+editor+'</td></tr>':"")+'</tbody></table>';
}
function previewTableDrinks(draft){
 const groups=new Map();for(const item of draft.tableItems||[]){if(!groups.has(item.kind))groups.set(item.kind,[]);groups.get(item.kind).push(item.label);}
 return groups.size?'<div class="ops-table-drinks"><strong>Table drinks · '+esc(draft.status)+'</strong>'+[...groups].map(([kind,labels])=>'<div>'+esc(kind)+': '+labels.map(esc).join(", ")+'</div>').join("")+'</div>':"";
}
function barServicePrint(sessions,groups,d,internalStatus=true,previewDrinks=null){
 const seen=new Set(),plans=Array.isArray(d.approvedDrinksPackages)?d.approvedDrinksPackages:[];
 const itinerary=Array.isArray(d.itinerary)?d.itinerary:[];
 return barServiceTable(sessions,groups,{internalStatus,itinerary,packageCell:(x,meal,primary)=>{
  if(!primary)return "";
  const draft=previewDrinks?.find(p=>p.session===meal.name);
  if(draft)return '<div><strong>'+esc(draft.name)+'</strong> · '+esc(draft.status)+'</div>'+(draft.labels||[]).map(item=>'<div><strong>'+esc(item.name)+':</strong> '+esc(item.value)+'</div>').join("")+previewTableDrinks(draft);
  const chosen=plans.filter(p=>p.sessions?.includes(meal.name));
  if(!chosen.length)return internalStatus?'<p>No approved item list recorded for this session.</p>':'<p>Item list not available.</p>';
  return chosen.map(p=>{
   const shared=p.sessions.length>1,key=JSON.stringify([p.packageId,p.sessions]);
   const duplicate=shared&&seen.has(key);if(shared)seen.add(key);
   const groupItems=new Map();
   for(const item of p.items||[]){if(packageTableDrinkRows(p,[item]).length)continue;if(!groupItems.has(item.group))groupItems.set(item.group,new Set());groupItems.get(item.group).add(item.label);}
   const chargeNotes=!duplicate&&p.chargeNotes?.length?'<div class="ops-charge-notes"><strong>Additional applicable charges</strong>'+p.chargeNotes.map(n=>'<p>'+esc(n)+'</p>').join('')+'</div>':'';
   return '<div>'+(p.mixersRequired!==undefined?'<div>Mixers: '+(p.mixersRequired?'Yes':'No')+'</div>':"")+(duplicate?'<p>Shared drinks — see selection above.</p>':[...groupItems].map(([g,labels])=>'<div><strong>'+esc(g)+':</strong> '+[...labels].map(esc).join(", ")+'</div>').join(""))+chargeNotes+'</div>';
  }).join("")+tableDrinksMarkup(plans,meal.name);
 },instructionCell:(x,meal,primary)=>{
  const timing=primary&&itinerary.find(r=>r.session===meal?.name&&(!r.hall||r.hall===x.hall)&&/^bar service$/i.test(r.activity||""));
  const last=primary&&itinerary.find(r=>r.session===meal?.name&&(!r.hall||r.hall===x.hall)&&!r.hidden&&/^bar last orders$/i.test(r.activity||""));
  return (timing?timing.hidden?'<div>Continuous bar service — linked hall timing</div>':'<div><strong>Open:</strong> '+esc(timing.start||"Not set")+' · <strong>Close:</strong> '+esc(timing.end||"Not set")+(timing.endDay===1?' (+1 day)':'')+'</div>':"")+(last?'<div><strong>Last orders:</strong> '+esc(last.start||"Not set")+'</div>':"")+'<div class="ops-rich-print">'+renderRichNote(x.stage||"",x.stageRich)+'</div>';
 }});
}
export function groupedSetupPrint(sessions,d,event,includeBar=true,internalStatus=true,previewDrinks=null){
 const groups=hallSetupGroups(sessions,d.hallSetup,d.eventInfo?.hall||event.hall||"");
 const setup='<section class="event-setup"><h2>Setup Instructions</h2><table class="hall-grouped-print"><tbody>'+[...groups].map(([hall,rows])=>'<tr><th colspan="2" style="background:#d5c5a0;color:#222;text-align:left">'+esc(hall)+'</th></tr>'+rows.map(x=>{
  const note=typeof x.setupText==='string'?x.setupText:[x.activity,x.tables!=null&&x.tables!==""?x.tables+' tables':'',x.layout,x.seating,x.equipment,x.notes].filter(Boolean).join(' · ');
  const primary=rows.find(row=>row.session===x.session)===x&&sessions.some(m=>m.name===x.session&&(!m.hall||m.hall===hall));
  const draft=previewDrinks?.find(p=>p.session===x.session);
  return '<tr><th style="width:24%;text-align:center;vertical-align:middle;background:#e8dfca;color:#222">'+esc(x.session||'General / activity')+'</th><td style="white-space:pre-wrap;min-height:30px">'+'<div class="ops-rich-print">'+renderRichNote(note,x.setupRich)+'</div>'+(primary&&includeBar?(draft?previewTableDrinks(draft):tableDrinksMarkup(d.approvedDrinksPackages,x.session)):"")+'</td></tr>';
 }).join("")).join("")+'</tbody></table></section>';
 return setup+(includeBar?'<section class="event-drinks"><h2>Bar Setup &amp; Drinks Instructions</h2>'+barServicePrint(sessions,groups,d,internalStatus,previewDrinks)+'</section>':"");
}
export function eventSectionPrintDocument(kind,event,sheet){
 if(!['hall-setup','drinks-package'].includes(kind)||!Number.isSafeInteger(sheet?.revision)||sheet.revision<1)throw Error("Save the Event Sheet first.");
 const d=printRooms(sheet,event),info=d.eventInfo||{},sessions=Array.isArray(info.sessions)?info.sessions:(event.sessions||[]),final=sheet.status==='Final'&&sheet.plannerApproved===true&&sheet.clientApproved===true;
 const title=kind==='hall-setup'?'Hall setup':'Drinks package';
 const head=kind==='hall-setup'?['Activity','Hall','Tables','Layout / seating','Stage / bar','Equipment / setup']:['Hall','Guests','Package'];
 const group=(name,rows)=>'<section class="event-setup"><h2>'+esc(name)+'</h2><table><thead><tr>'+head.map(x=>'<th>'+esc(x)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(x=>'<td>'+esc(x??'')+'</td>').join('')+'</tr>').join('')+'</tbody></table></section>';
 let body=kind==='hall-setup'?groupedSetupPrint(sessions,d,event):group("Meal package overview",sessions.map(m=>[m.hall||(info.hall??event.hall??""),m.pax,(d.approvedDrinksPackages||[]).filter(p=>p.sessions?.includes(m.name)).map(p=>p.name).join(" + ")||legacyDrinksPackageName(m.pack)]))+barServicePrint(sessions,hallSetupGroups(sessions,d.hallSetup,d.eventInfo?.hall||event.hall||''),d);
 return '<!doctype html><html lang="en"><meta charset="utf-8"><title>'+title+'</title><style>'+EVENT_PRINT_STYLE+'</style><body><header class="event-heading"><p class="brand">RAGASAAN</p><h1>'+title+'</h1><p>'+esc(['Event ref '+(event.bookingCode||event.no||event.id),event.date,event.venue].filter(Boolean).join(' · '))+' · Revision '+sheet.revision+'</p><p class="event-approval'+(final?' is-final':'')+'">'+(final?'FINAL — approved Event Sheet':'DRAFT — not approved for service')+'</p></header><div class="'+''+'">'+body+'</div><p>'+(kind==='drinks-package'?'Package selections only. Use the linked Drinks PO for quantities and procurement.':'Use the separate Venue Mis-en-place Sheet for venue equipment quantities.')+'</p><button id="print-event-sheet">Print / Save PDF</button></body></html>';
}
// Live reference preview, never a print/approval action. Keep the original form
// and the saved-document endpoint separate. No script or top navigation in the frame. Preserve origin only for the CSP-approved local stylesheet.
export function eventSheetPreviewDocument(event,saved,liveData,origin="",previewDrinks=null){
 let previewOrigin="";try{const u=new URL(origin);if(["http:","https:"].includes(u.protocol)&&u.origin===origin)previewOrigin=u.origin;}catch{}
 const sheet={...saved,revision:saved?.revision||0,data:{...(saved?.data||{}),...(liveData||{})}};
 if(liveData){sheet.status="Draft";sheet.plannerApproved=false;sheet.clientApproved=false;sheet.menuReview=null;sheet.liveDraft=true;delete sheet.archive;}
 return eventSheetPrintDocument("planner",event,sheet,{preview:true,previewOrigin,previewDrinks:liveData?previewDrinks:null});
}
export function mountEventDocumentPreview({shell,form,readArrival,readModel,mode,onModeChange,canRemove=false,previewFraction,onPreviewFraction}){
 const doc=shell.ownerDocument,tools=doc.createElement("div"),aside=doc.createElement("aside"),heading=doc.createElement("div"),note=doc.createElement("p"),frameBox=doc.createElement("div"),frame=doc.createElement("iframe"),divider=doc.createElement("div");
 tools.className="ops-event-preview-tools";aside.className="ops-event-live-preview";aside.setAttribute("aria-label","Live Event Sheet preview");
 heading.className="ops-event-preview-heading";heading.textContent="Live Event Sheet preview";
 note.className="ops-work-note";note.textContent="Reference only · linked approvals and orders use saved records.";
 frameBox.className="ops-event-preview-frame";frame.title="Live Event Sheet reference preview";frame.setAttribute("sandbox","allow-same-origin");frame.setAttribute("referrerpolicy","no-referrer");frameBox.append(frame);
 // The parent applies only the fixed layout and validated rich-note properties;
 // the sandboxed child never executes script or loosens its CSP.
 frame.addEventListener("load",()=>{const allowed=new Set(["width","min-height","white-space","vertical-align","background","color","background-color","font-family","font-size","font-weight","font-style","text-decoration","text-align"]);for(const node of frame.contentDocument?.querySelectorAll("[data-preview-style]")||[]){for(const rule of node.dataset.previewStyle.split(";")){const [name,value]=rule.split(":");if(allowed.has(name)&&/^[-#% .,a-z0-9]+$/i.test(value||""))node.style.setProperty(name,value);}}});

 const print=doc.createElement("button");print.type="button";print.dataset.opsAction="print-event-sheet:planner";print.textContent="Print saved Event Sheet";aside.append(heading,note,frameBox,print);
 const brand=doc.createElement('strong');brand.className='live-brand';brand.textContent='RAGASAAN';tools.append(brand);
 const summary=doc.createElement('header');summary.className='live-paper-heading';summary.hidden=true;
 const intro=doc.createElement('div'),label=doc.createElement('small'),title=doc.createElement('h2'),meta=doc.createElement('p'),stats=doc.createElement('div'),peak=doc.createElement('strong'),sessions=doc.createElement('span');
 label.textContent='EVENT SHEET';intro.append(label,title,meta);
 const metric=doc.createElement('small');metric.textContent='PEAK GUESTS';stats.append(metric,peak,sessions);summary.append(intro,stats);
 summary.id='ops-live-paper-heading';form.before(summary);
 const display=(el,v)=>{if(el.textContent!==String(v))el.textContent=String(v);};
 const timings=doc.createElement('section');timings.className='live-service-times';timings.hidden=true;
 const timingTitle=doc.createElement('h3');timingTitle.textContent='03 · Service timings';timings.append(timingTitle);
 const timingCell=(name,key)=>{
  const b=doc.createElement('button'),caption=doc.createElement('small'),v=doc.createElement('strong');
  b.type='button';caption.textContent=name;b.append(caption,v);timings.append(b);
  if(key){b.title='Open '+key;b.onclick=()=>shell.querySelector('[data-ops-pro-tab="'+key+'"]')?.click();}else b.disabled=true;
  return v;
 };
 const firstStaff=timingCell('First floor staff ↗','staffing'),dinnerTime=timingCell('Dinner start ↗','itinerary'),deliveryTime=timingCell('PO delivery default',null);
 form.querySelector('[data-doc-section="sessions"]')?.after(timings);
 const liveHeader=()=>{
  if(summary.hidden)return;
  const field=name=>form.querySelector('[name="'+name+'"]'),value=name=>field(name)?.value?.trim()||'';
  const venue=field('eventVenueId'),date=value('eventDate'),when=date?new Date(date+'T12:00:00'):null;
  const rows=Array.from(form.querySelectorAll('[data-event-session-row]')).filter(row=>row.querySelector('[name="eventSessionName"]')?.value.trim());
  display(label,'EVENT SHEET   /   '+(value('eventNumber')||'DRAFT'));
  display(title,value('eventTitle')||'Untitled event');
  display(meta,[value('eventType'),when&&Number.isFinite(+when)?when.toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long',year:'numeric'}):date,venue?.value?venue.selectedOptions[0]?.textContent?.replace(/ · [0-9]+$/,''):value('eventVenueName')].filter(Boolean).join('  ·  '));
  const arrival=readArrival?.()||'',cutoff=deliveryLimit(date,arrival);
  display(firstStaff,arrival||'Check staffing');
  display(deliveryTime,cutoff?(cutoff.crossesMidnight?'Confirm previous day · ':'')+cutoff.time:'Awaiting staff arrival');
  const dinner=Array.from(form.querySelectorAll('[data-itinerary-row][data-required-timing="meal"]')).find(r=>r.querySelector('[name=itinSession]')?.value.trim().toLowerCase()==='dinner');
  display(dinnerTime,dinner?.querySelector('[name=itinStart]')?.value||'Check itinerary');
  display(peak,Math.max(0,...rows.map(row=>Number(row.querySelector('[name="eventSessionPax"]')?.value)||0)).toLocaleString('en-GB'));
  display(sessions,'across '+rows.length+(rows.length===1?' session':' sessions'));
 };
 const choices=[["live","Live Editor"],["grid","Advanced Editor"],["split","Editor + preview"],["preview","Print Preview"]].map(([key,label])=>{const b=doc.createElement("button");b.type="button";b.textContent=label;b.dataset.eventPreviewMode=key;tools.append(b);b.onclick=()=>{mode=key;onModeChange?.(key);update();};return [key,b];});
 if(canRemove){const b=doc.createElement("button");b.type="button";b.className="ops-event-remove-action";b.dataset.opsAction="event-workspace-task:remove-event";b.textContent="Recycle sheet / PO / event";b.title="Select the sheet and designs, one purchase order, or the entire event";tools.append(b);}
 divider.className="ops-event-preview-divider";divider.tabIndex=0;divider.setAttribute("role","separator");divider.setAttribute("aria-orientation","vertical");divider.setAttribute("aria-label","Resize Event Sheet preview");divider.title="Drag to resize · arrow keys adjust · double-click resets";
 shell.before(tools);shell.append(divider,aside);let section="",timer=0,last="",ratio=Number.isFinite(previewFraction)?previewFraction:.43,available=0,min=340,max=340,width=340;
 const eligible=()=>!["menu","floor","prints","other","finance","client","tasting","client-portal","approval-department-handover"].includes(section);
 const resize=()=>{
  const topbar=doc.querySelector(".ops-topbar");shell.style.setProperty("--event-sticky-top",((topbar?.offsetHeight||0)+6)+"px");
  const w=shell.clientWidth,nav=shell.querySelector(":scope > .ops-event-fixed-nav"),navWidth=nav?.hasAttribute("data-ribbon-pinned")?Math.min(220,Math.max(190,Math.round(w*.15))):38;
  available=w-navWidth-31;max=available-460;
  const wide=eligible()&&mode==="split"&&w>=1025&&max>=min;
  shell.toggleAttribute("data-event-split-wide",wide);divider.hidden=!wide;
  if(!wide)return;
  width=Math.round(Math.max(min,Math.min(max,available*ratio)));
  shell.style.setProperty("--event-nav-width",navWidth+"px");shell.style.setProperty("--event-preview-width",width+"px");
  divider.setAttribute("aria-valuemin",String(min));divider.setAttribute("aria-valuemax",String(Math.floor(max)));divider.setAttribute("aria-valuenow",String(width));divider.setAttribute("aria-valuetext",width+" pixels");
 };
 const setWidth=next=>{if(!available||max<min)return;ratio=Math.max(min,Math.min(max,next))/available;onPreviewFraction?.(ratio);resize();};
 let drag=null;
 divider.addEventListener("pointerdown",e=>{if(e.button!==0||divider.hidden)return;e.preventDefault();drag={id:e.pointerId,x:e.clientX,width};divider.setPointerCapture(e.pointerId);shell.setAttribute("data-event-resizing","");});
 divider.addEventListener("pointermove",e=>{if(drag?.id===e.pointerId)setWidth(drag.width+drag.x-e.clientX);});
 const done=e=>{if(drag?.id!==e.pointerId)return;drag=null;shell.removeAttribute("data-event-resizing");};
 for(const name of ["pointerup","pointercancel","lostpointercapture"])divider.addEventListener(name,done);
 divider.addEventListener("dblclick",()=>{ratio=.43;onPreviewFraction?.(ratio);resize();});
 divider.addEventListener("keydown",e=>{const next={ArrowLeft:width+24,ArrowRight:width-24,Home:min,End:max}[e.key];if(next!==undefined){e.preventDefault();setWidth(next);}});
 if(typeof ResizeObserver==="function"){const observer=new ResizeObserver(()=>{if(!aside.isConnected){observer.disconnect();return;}resize();});observer.observe(shell);const topbar=doc.querySelector(".ops-topbar");if(topbar)observer.observe(topbar);}
 const nav=shell.querySelector(":scope > .ops-event-fixed-nav");
 if(nav&&typeof MutationObserver==="function"){const observer=new MutationObserver(()=>{if(!aside.isConnected){observer.disconnect();return;}resize();});observer.observe(nav,{attributes:true,attributeFilter:["data-ribbon-pinned"]});}
 const refresh=()=>{if(!aside.isConnected||aside.hidden)return;try{const {event,saved,live,previewDrinks}=readModel();if(!event)return;const markup=eventSheetPreviewDocument(event,saved,live,doc.location.origin,previewDrinks);if(markup!==last){last=markup;frame.srcdoc=markup;}print.disabled=!saved?.revision;note.textContent=live?"Live draft · drinks selections are provisional; approvals and linked POs use saved records.":"Saved reference · use Print saved for the issued document.";}catch{note.textContent="Complete the current inputs to refresh the draft preview.";print.disabled=true;}};
 const update=()=>{const active=eligible();tools.hidden=!active&&!canRemove;const inline=active&&mode==='live';shell.toggleAttribute('data-live-editor',inline);tools.toggleAttribute('data-inline-mode',inline);summary.hidden=!inline;timings.hidden=!inline||section!=="details";liveHeader();aside.hidden=!active||mode==="grid"||inline;shell.toggleAttribute("data-live-preview",!aside.hidden);shell.toggleAttribute("data-event-preview-only",active&&mode==="preview");for(const [key,b] of choices){b.hidden=!active;b.setAttribute("aria-pressed",String(key===mode));}resize();if(!aside.hidden)requestAnimationFrame(refresh);};
 const schedule=()=>{clearTimeout(timer);if(!summary.hidden){liveHeader();return;}timer=setTimeout(refresh,250);};
 for(const name of ["input","change","event-package-preview"])form.addEventListener(name,schedule);
 if(typeof MutationObserver==="function"){const observer=new MutationObserver(()=>{if(!form.isConnected){observer.disconnect();return;}schedule();});observer.observe(form,{childList:true,subtree:true});}
 update();return {section:key=>{section=key;update();}};
}
export function openEventSheetPrint(kind,event,sheet,popup){
 const markup=['hall-setup','drinks-package'].includes(kind)?eventSectionPrintDocument(kind,event,sheet):eventSheetPrintDocument(kind,event,sheet);
 installDocumentToolbar(popup,markup);
}

// Load only the authenticated, raster-verified preview endpoint. A temporary
// object URL is revoked on close; no image is copied to public or local storage.
export async function openFloorReference({eventId,attachment,editable,onApply,isActive=()=>true}){
 const url=floorAttachmentURL(eventId,attachment.id,true);
 if(!url||!isFloorImageName(attachment.name))throw Error("Only saved PNG and JPEG floor plans can be previewed and measured.");
 const response=await fetch(url,{credentials:"same-origin",cache:"no-store"});
 if(!response.ok||!["image/png","image/jpeg"].includes(response.headers.get("Content-Type")?.split(";")[0]))throw Error("Unable to preview this image. Download it to verify the file or reattach a valid PNG/JPEG.");
 const blob=await response.blob();if(blob.size>5242880)throw Error("Floor plan image exceeds 5 MB.");
 const src=URL.createObjectURL(blob);
 let dialog;
 try{
  const image=new Image();image.src=src;await image.decode();
  if(!isActive())return;
  const w=image.naturalWidth,h=image.naturalHeight;
  if(!w||!h||w>16000||h>16000||w*h>40000000)throw Error("Floor plan image is too large to preview safely.");
  const saved=attachment.calibration;
  const draft=saved&&saved.imageWidth===w&&saved.imageHeight===h&&floorMeasurements(saved)?structuredClone(saved):{imageWidth:w,imageHeight:h};
  dialog=document.createElement("dialog");dialog.className="ops-floor-studio-dialog";
  dialog.setAttribute("aria-label","Floor plan reference and dimensions");
  dialog.style.cssText="width:min(96vw,1000px);max-height:94vh;overflow:auto;padding:16px";
  dialog.innerHTML='<header><strong>'+esc(attachment.session+" · "+(attachment.hall||"No hall assigned"))+'</strong><button type="button" data-ref-close>Close</button></header><p>'+esc(attachment.name)+' · '+w+' × '+h+' px</p><p class="ops-work-note">Mark a span of confirmed length on the drawing. Then mark the hall width and depth. Estimates are valid only if the drawing uses a consistent scale; confirm them with the venue.</p>'+
   '<div class="ops-work-fields"><label>Mark on drawing<select data-ref-mode><option value="reference">Known distance (scale)</option><option value="width">Hall width</option><option value="depth">Hall depth</option></select></label><label>Known distance (metres)<input type="number" min="0.01" max="1000" step="0.01" data-ref-metres placeholder="e.g. 10"></label><button type="button" data-ref-reset>Clear selected line</button></div><p data-ref-status role="status" aria-live="polite"></p>'+
   '<div data-ref-map style="background:#eee;display:flex;justify-content:center;overflow:auto"></div><div class="ops-work-actions"><button type="button" data-ref-apply class="primary">Keep measurements in draft</button></div>';
  const find=k=>dialog.querySelector("[data-ref-"+k+"]"),mode=find("mode"),metres=find("metres"),status=find("status"),apply=find("apply");
  const svg=document.createElementNS("http://www.w3.org/2000/svg","svg");svg.setAttribute("viewBox","0 0 "+w+" "+h);svg.setAttribute("aria-label","Uploaded hall map: select two points to measure a span");svg.style.cssText="display:block;width:100%;height:auto;max-height:65vh;cursor:crosshair;background:white;touch-action:manipulation";
  const picture=document.createElementNS(svg.namespaceURI,"image");picture.setAttribute("href",src);picture.setAttribute("width",w);picture.setAttribute("height",h);picture.setAttribute("pointer-events","none");svg.append(picture);
  const guide=document.createElementNS(svg.namespaceURI,"g");guide.setAttribute("pointer-events","none");svg.append(guide);find("map").append(svg);
  metres.value=draft.referenceMetres??"";
  let start=null;
  const colors={reference:"#c026d3",width:"#2563eb",depth:"#078049"},size=Math.max(4,Math.min(w,h)*0.006);
  const draw=()=>{
   const element=(tag,attrs)=>{const el=document.createElementNS(svg.namespaceURI,tag);for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v);return el;};
   guide.replaceChildren();
   for(const key of ["reference","width","depth"]){
    const line=draft[key];if(!line)continue;
    const [x1,y1,x2,y2]=[line[0]*w,line[1]*h,line[2]*w,line[3]*h],color=colors[key];
    guide.append(element("line",{x1,y1,x2,y2,stroke:"#fff","stroke-width":size*1.6}),element("line",{x1,y1,x2,y2,stroke:color,"stroke-width":size}));
    for(const [cx,cy] of [[x1,y1],[x2,y2]])guide.append(element("circle",{cx,cy,r:size*1.4,fill:color,stroke:"#fff","stroke-width":size/2}));
   }
   if(start)guide.append(element("circle",{cx:start[0]*w,cy:start[1]*h,r:size*1.6,fill:colors[mode.value],stroke:"#fff","stroke-width":size/2}));
   const result=floorMeasurements(draft),fmt=v=>v===null?"Not marked":v.toFixed(2)+" m";
   status.textContent=(result?"Estimated width: "+fmt(result.widthM)+" · depth: "+fmt(result.depthM):"Set a valid scale from a known distance (at least 10 image pixels apart).")+(editable?" · "+(start?"Select the second point.":"Select the first point of the chosen line."):" · View only.");
   apply.disabled=!editable||!result;
  };
  mode.onchange=()=>{start=null;draw();};
  metres.oninput=()=>{draft.referenceMetres=Number(metres.value);draw();};
  find("reset").onclick=()=>{if(!editable)return;delete draft[mode.value];start=null;draw();};
  svg.onclick=ev=>{
   if(!editable||!isActive())return;
   const matrix=svg.getScreenCTM();if(!matrix)return;
   const p=new DOMPoint(ev.clientX,ev.clientY).matrixTransform(matrix.inverse());
   if(p.x<0||p.x>w||p.y<0||p.y>h)return;
   const point=[Number((p.x/w).toFixed(6)),Number((p.y/h).toFixed(6))];
   if(!start)start=point;else{draft[mode.value]=[...start,...point];start=null;}draw();
  };
  apply.onclick=()=>{if(!editable||!isActive()||!floorMeasurements(draft))return;try{onApply(structuredClone(draft));dialog.close();}catch(error){status.textContent=error.message||"Could not keep the measurements.";}};
  for(const ctrl of [mode,metres,find("reset")])ctrl.disabled=!editable;
  if(!editable)apply.hidden=true;
  find("close").onclick=()=>dialog.close();
  document.body.append(dialog);
  await new Promise(resolve=>{dialog.addEventListener("close",resolve,{once:true});draw();dialog.showModal();});
 }finally{dialog?.remove();URL.revokeObjectURL(src);}
}
