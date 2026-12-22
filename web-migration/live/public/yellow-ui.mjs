// Yellow Zone quantity authority: editable Kitchen inputs or read-only saved PO.
// These are separate columns/sources; never silently sum matching PO items.
import {zonePage,dispatchEventHeader,dispatchHeaderContent,dispatchTotal,dispatchGroups,dispatchHeading,dispatchCategoryAdd,dispatchColumns,dispatchName,dispatchWarning} from "./warehouse-guidance.mjs";
import {YELLOW_CATEGORIES} from "./yellow-zone.mjs";
const esc=x=>String(x??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const tr=(cells,cls="")=>'<tr'+(cls?' class="'+cls+'"':'')+'>'+cells.map(x=>'<td>'+x+'</td>').join("")+'</tr>';
const table=(heads,rows,cls="ops-yellow-table")=>'<div class="ops-work-grid"><table class="'+cls+(cls==="ops-yellow-table"?' ops-dispatch-fixed':'')+'">'+(cls==="ops-yellow-table"?dispatchColumns(heads):"")+'<thead><tr>'+heads.map(x=>'<th>'+dispatchHeaderContent(x)+'</th>').join("")+'</tr></thead><tbody>'+
 (rows.join("")||'<tr><td colspan="'+heads.length+'">No items match this filter.</td></tr>')+'</tbody></table></div>';
const categoryChoices=(list,selected,field)=>'<select '+field+'>'+[["","All Yellow categories"],...list.map(x=>[x,x])].map(([id,label])=>'<option value="'+esc(id)+'"'+(id===selected?' selected':'')+'>'+esc(label)+'</option>').join("")+'</select>';
const num=x=>x===null||x===undefined?"—":String(x);
const sum=(row,events)=>dispatchTotal(events.map(e=>row.events?.[e.id]?.qty));
const quantityInput=(item,session,value,editable)=>'<input type="number" min="0" max="1000000" step="1" class="ops-qty-input" data-yellow-qty="'+esc(item.id)+'" data-yellow-session="'+esc(session)+'" value="'+esc(value??"")+'" placeholder="—" aria-label="'+esc(item.name+" "+session+" quantity")+'"'+(editable?"":" disabled")+'>';
export function renderYellowDispatch({data,view="weekly",category="",filter="all",page=0,eventId="",eventDetail=null,mealSessions=[]}){
 if(!data?.ok)return '<section class="ops-work-panel"><p>Loading Yellow Zone dispatch…</p></section>';
 const events=data.events||[],catalog=data.rows||[],cats=data.categories||[];
 let rows=catalog.slice();
 if(filter==="with")rows=rows.filter(x=>sum(x,events)!==null&&sum(x,events)>0);
 if(filter==="without")rows=rows.filter(x=>sum(x,events)===null||sum(x,events)===0);
 const nonempty=rows.filter(x=>sum(x,events)>0).length;
 let out='<section class="ops-work-panel ops-yellow-dispatch"><h3>Yellow Zone · CCLG, Tea/Coffee, Canapé Accessories &amp; Glassware</h3>'+
  '<p class="ops-work-note">Operations dispatch review. Kitchen quantities and saved PO allocations are displayed separately. Exact Product/CCLG identifiers and order routing remain unchanged.</p>'+
  '<div class="ops-work-tools"><span>'+rows.length+' items · '+nonempty+' with positive quantities · '+(rows.length-nonempty)+' blank/zero</span></div>'+
  '<p class="ops-work-note"><strong>Kitchen handover:</strong> '+(events.length?events.map(e=>esc((e.no||e.id)+": "+(e.kitchenHandover||"Draft")+" / "+(e.yellowDispatch||"To prepare"))).join(" · "):"No events this week")+'</p>'+
  '<div class="ops-work-actions"><button type="button" data-ops-action="yellow-filter:all" class="'+(filter==="all"?"primary":"secondary")+'">All items</button>'+
  '<button type="button" data-ops-action="yellow-filter:with" class="'+(filter==="with"?"primary":"secondary")+'">With qty</button>'+
  '<button type="button" data-ops-action="yellow-filter:without" class="'+(filter==="without"?"primary":"secondary")+'">Without qty</button></div>';
 if(view==="weekly"){
  const {shown,empty,nav}=zonePage(events,page);
  const headers=["ID / SKU","Item / Product","Source","Unit",...shown.map(dispatchEventHeader),...empty,"Week Qty","Review"];
  const body=[];
  for(const [cat,subset] of dispatchGroups(rows,"category",cats)){
   body.push(dispatchHeading(cat,headers.length,data.canEdit&&shown.length?dispatchCategoryAdd(cat):""));
   for(const item of subset){
    const total=sum(item,events);
    body.push(tr([esc(item.id),dispatchName(item.name),esc(item.source),esc(item.unit),
      ...shown.map(e=>esc(num(item.events?.[e.id]?.qty??null))),...empty,'<strong>'+esc(num(total))+'</strong>',
      item.possibleDuplicate?dispatchWarning("Possible PO/Kitchen overlap — review"):""]));
   }
  }
  out+=table(headers,body);
  out+=nav;
 }else{
  const event=events.find(x=>x.id===eventId)||events[0];
  const detail=eventDetail?.ok&&eventDetail.eventId===event?.id?eventDetail:null;
  const sessions=detail?[...new Set((detail.sessions||mealSessions).map(s=>s.name).filter(Boolean))]:[];
  const headers=["ID / SKU","Item / Product","Source","Unit",...sessions,"Event Qty","Review"];
  const body=dispatchGroups(rows,"category",cats).flatMap(([cat,matching])=>[dispatchHeading(cat,headers.length,data.canEdit&&event?dispatchCategoryAdd(cat):""),...matching.map(item=>{
   const kitchen=item.source==="Kitchen",known=kitchen&&detail?.items?.some(x=>x.id===item.id);
   const quantities=(detail?.quantities||[]).filter(q=>q.itemId===item.id);
   const cells=sessions.map(name=>known?quantityInput(item,name,quantities.find(q=>q.session===name)?.quantity,detail.editable===true):"—");
   return tr([esc(item.id),dispatchName(item.name),esc(item.source),esc(item.unit),...cells,
    '<strong>'+esc(num(item.events?.[event?.id]?.qty??null))+'</strong>',
    item.possibleDuplicate?dispatchWarning("Review overlapping sources"):""]);
  })]);
  out+='<p><strong>Event:</strong> '+esc(event?(event.no||event.id)+" · "+event.venue:"No event this week")+'</p>';
  if(detail&&sessions.length)out+='<p class="ops-work-note">'+(detail.editable===true?'Edit Kitchen quantities by meal, then select Save quantities. Saved PO allocations remain separate.':'Read-only access: Kitchen packing edit permission is required.')+'</p>';
  if(detail?.editable&&sessions.length)out+='<div class="ops-work-actions"><button type="button" class="primary" data-ops-action="yellow-save-quantities">Save quantities</button><span data-yellow-save-status role="status">No unsaved changes</span></div>';
  out+=table(headers,body);
 }
 return out+'<p class="ops-work-note">Blank = no confirmed quantity. 0 = explicit none. Existing CCLG/Drinks PO calculations are read-only here. Edit Kitchen quantities in Event-wise view or the Kitchen Yellow Input page; review matching sources before dispatch or printing.</p></section>';
}
export function renderYellowKitchen({data,event}){
 if(!event)return '<section class="ops-work-panel"><p>Select an event to edit Yellow Zone Kitchen requirements.</p></section>';
 if(!data?.ok)return '<section class="ops-work-panel"><p>Loading Kitchen Yellow items…</p></section>';
 const categories=data.items.reduce((o,x)=>(o[x.category]??=[],o[x.category].push(x),o),{});
 const sessions=data.sessions||event.sessions||[],quantities=data.quantities||[],grouped=[];
 const heads=["ID / SKU","Item / Product","Unit",...sessions.map(x=>x.name),"Combined","Action"];
 const cats=YELLOW_CATEGORIES;
 const itemInput=(field,value,label,max)=>'<input type="text" data-yellow-item-'+field+' maxlength="'+max+'" value="'+esc(value)+'" aria-label="'+esc(label)+'" required>';
 for(const [cat,items] of Object.entries(categories)){
  grouped.push(dispatchHeading(cat,heads.length));
  for(const item of items){
   const values=sessions.map(s=>quantities.find(q=>q.itemId===item.id&&q.session===s.name));
   const total=values.some(x=>x?.quantity!==null&&x?.quantity!==undefined)?
    values.reduce((n,x)=>n+(x?.quantity||0),0):null;
   const custom=item.id.startsWith("YEL-")&&data.editable===true;
   grouped.push('<tr data-yellow-search-row="'+esc((item.name+" "+item.id+" "+cat).toLowerCase())+'">'+
    [esc(item.productSku||item.id),custom?itemInput("name",item.name,"Custom item name",160):dispatchName(item.name),custom?itemInput("unit",item.unit,"Custom unit",32):esc(item.unit),
      ...sessions.map((ss,i)=>quantityInput(item,ss.name,values[i]?.quantity,data.editable===true)),
      esc(num(total)),(custom?'<button type="button" data-ops-action="yellow-edit:'+esc(item.id)+'" title="Save item details" aria-label="Save item details">✓</button>':'')+(custom&&data.canArchive===true?'<button type="button" data-ops-action="yellow-archive:'+esc(item.id)+'" title="Archive unused item">−</button>':'')
    ].map(x=>'<td>'+x+'</td>').join("")+'</tr>');
  }
 }
 if(data.editable===true){
  grouped.push(dispatchHeading("Add custom item",heads.length));
  grouped.push(tr([categoryChoices(cats,"",'data-yellow-item-category aria-label="New item category" required'),itemInput("name","","New item name",160),itemInput("unit","Each","New item unit",32),...sessions.map(()=>"—"),"—",'<button type="button" data-ops-action="yellow-add-inline" aria-label="Add Yellow item" title="Add Yellow item">+</button>']));
 }
 return '<section class="ops-work-panel ops-yellow-kitchen"><h3>Kitchen Input · Yellow Zone</h3>'+
  '<p class="ops-work-note">Enter quantities per meal and save. Add or rename custom items in the table. PO items remain unchanged. Blank = not entered; 0 = none.</p>'+
  '<p><strong>'+esc(event.no||event.id)+' · '+esc(event.venue)+'</strong> · '+esc(event.date)+
   ' · Handover: '+esc(data.handover?.status||"Draft")+'</p>'+
  '<div class="ops-work-tools"><label>Search item <input type="search" data-ops-yellow-search placeholder="Name, SKU or category"></label></div>'+
  (data.editable?'<div class="ops-work-actions"><button type="button" class="primary" data-ops-action="yellow-save-quantities">Save quantities</button><span data-yellow-save-status role="status">No unsaved changes</span></div>':"")+table(heads,grouped)+
  (data.editable?'<form data-ops-form="yellow-handover" class="ops-work-fields"><label>Kitchen handover<select name="status">'+
  ["Draft","Ready for Operations","Changes Requested"].map(x=>'<option'+(x===data.handover?.status?' selected':'')+'>'+esc(x)+'</option>').join("")+'</select></label>'+
  '<label>Handover note<input name="note" maxlength="500" value="'+esc(data.handover?.note||"")+'"></label>'+
  '<button type="submit">Save handover</button></form>':"")+
  '<p class="ops-work-note">Only added items (YEL IDs) can have their names edited here. Existing Products and CCLG names are edited in the master product editor.</p></section>';
}
export function yellowPrintMarkup(data,category=""){
 const events=data?.events||[],rows=data?.rows||[];
 const groups=Array.from({length:Math.max(1,Math.ceil(events.length/6))},(_,i)=>events.slice(i*6,(i+1)*6));
 return groups.map((selected,i)=>{
  const heads=["Product name / Source","Unit",...selected.map(dispatchEventHeader),"Page qty","Checked"];
  const body=[];
  for(const [cat,matching] of dispatchGroups(rows.filter(row=>selected.some(e=>Number(row.events?.[e.id]?.qty)>0)),"category",data?.categories||[])){
   body.push(dispatchHeading(cat,heads.length));
   for(const x of matching){
    body.push(tr([esc(x.name)+" <small>"+esc(x.source)+"</small>",esc(x.unit||"Each"),
     ...selected.map(e=>esc(num(x.events?.[e.id]?.qty??null))),esc(num(sum(x,selected))),"□"]));
   }
  }
  if(!body.length)return "";
  return '<section class="ops-a3-page ops-yellow-print"><header><strong>Ragasaan · Yellow Zone — Warehouse CCLG &amp; Kitchen Accessories</strong>'+
   '<span>Week '+esc(data?.week||"")+' to '+esc(data?.weekEnd||"")+' · Page '+(i+1)+'/'+groups.length+' · '+(selected.length&&selected.every(e=>["Prepared","Printed"].includes(e.yellowDispatch)&&!e.yellowBlocked)?"REVIEWED PACKING SHEET":"REVIEW DRAFT")+'</span></header>'+
   table(heads,body,"ops-a3-table")+
   '<footer>Kitchen source quantities and saved PO allocations shown separately. Resolve matching sources before loading. Checked by: ____________________</footer></section>';
 }).join("");
}
