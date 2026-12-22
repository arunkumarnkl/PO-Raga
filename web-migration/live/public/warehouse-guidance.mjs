// These are routing instructions only. Editing descriptions never changes
// a PO source, SKU, supplier order, stock quantity or calculation formula.
export const ZONE_GUIDES=Object.freeze({
 BLUE:{title:"Drinks & Bar · Warehouse Dispatch",description:"Saved Drinks PO warehouse lines, bar garnishes and remaining warehouse-routed stock. Quantity and source routing follow the saved PO.",
  route:"Drinks PO → source selection → Weekly Planning warehouse allocation → Blue dispatch → prepare, review and print.",
  caution:"Warehouse-ALC is a separate alcohol store. Supplier items stay on supplier POs. Unentered stock is unknown, not zero."},
 PURPLE:{title:"Kitchen Equipment · Packing",description:"Kitchen equipment, disposables, fuels and preparation supplies by department and session.",
  route:"Kitchen enters session quantity → combined weekly packing → Operations review → A3 preparation sheet.",
  caution:"Purple pack overrides require a reason. Reuse must be explicit and cannot silently reduce demand."},
 GREEN:{title:"Food Preparation · Packing",description:"Kitchen departments enter food-preparation packing quantities event by event.",
  route:"Confirmed Event Sheet/menu → Kitchen department session quantities → combined packing → A3 handover.",
  caution:"Blank means not entered; 0 means explicitly none. Never assume a menu is client-approved."},
 YELLOW:{title:"CCLG & Service Equipment · Kitchen Handover",description:"Warehouse CCLG, tea/coffee/creams, canapé accessories and glassware. Kitchen has a dedicated input page.",
  route:"Saved PO requirements and Kitchen quantities shown separately → reconcile overlapping items → Kitchen handover → Operations A3 review.",
  caution:"Do not automatically sum overlapping PO and Kitchen entries. Preserve Product/CCLG IDs and supplier routing."}
});
export const maxVenueLetters=4;
export function venueShortCode(name){
 const words=String(name||"Venue").match(/[A-Za-z0-9]+/g)||[];
 return (words.length>1?words.map(w=>w[0]).join(""):(words[0]||"VEN").slice(0,4)).slice(0,maxVenueLetters).toUpperCase();
}
export function compactDispatchEventHeader(event){
 const no=String(event?.no||event?.id||"—").trim().slice(0,12);
 const code=venueShortCode(event?.venue||event?.venueName||"");
 const date=/^\d{4}-\d{2}-\d{2}$/.test(event?.date||"")?
  event.date.slice(8,10)+"/"+event.date.slice(5,7):"—";
 return [no,code,date].join(" · ");
}
// A blank allocation is unknown, while a confirmed zero is a valid quantity.
export function dispatchTotal(values){
 const entered=values.filter(v=>typeof v==="number"&&Number.isFinite(v)||typeof v==="string"&&v.trim()!==""&&Number.isFinite(Number(v)));
 return entered.length?entered.reduce((sum,v)=>sum+Number(v),0):null;
}
export const PRINT_FIELDS=Object.freeze(["Product name","Unit","Event No · venue code · date","Quantity"]);

// Group display rows without changing item identity, quantity, or within-category order.
export function dispatchGroups(rows,key="category",preferred=[]){
 const groups=new Map();
 for(const row of rows){
  const label=String(row[key]||"Other");
  if(!groups.has(label))groups.set(label,[]);
  groups.get(label).push(row);
 }
 return [...new Set([...preferred,...groups.keys()])].filter(label=>groups.has(label)).map(label=>[label,groups.get(label)]);
}
export function dispatchCategoryAdd(label){
 const safe=String(label).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
 return '<button type="button" class="secondary" data-dispatch-category-add="'+safe+'" aria-label="Add item · '+safe+'">+</button>';
}
export function dispatchHeading(label,columns,extra=""){
 const safe=String(label).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
 return '<tr class="ops-dispatch-category"><td colspan="'+columns+'"><div class="ops-dispatch-category-content"><strong>'+safe+'</strong>'+extra+'</div></td></tr>';
}

export function zonePage(events,page=0,blue=false){
 const pages=Math.max(1,Math.ceil(events.length/8)),index=Math.min(pages-1,Math.max(0,Math.trunc(page)||0));
 const shown=events.slice(index*8,index*8+8),empty=Array(8-shown.length).fill("");
 const button=(dir,label)=>'<button type="button" data-ops-action="'+dir+(blue?'-blue':'')+'-page">'+label+'</button>';
 const nav=pages===1?'':'<div class="ops-work-actions">'+(index?button("prev","Previous"):"")+'<span>Page '+(index+1)+' of '+pages+'</span>'+(index+1<pages?button("next","Next"):"")+'</div>';
 return {shown,empty,nav,blankCells:'<td aria-hidden="true"></td>'.repeat(empty.length)};
}

// Shared screen-only dispatch geometry. All event/meal slots are the same width,
// including unused weekly slots. Printed A3 layouts retain their own sizing.
const dispatchEsc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const dispatchColumnKind=label=>{
 if(["ID","Kitchen ID","ID / SKU"].includes(label))return "id";
 if(["Product name","Item / Product","Item name","Kitchen item","Item"].includes(label))return "item";
 if(label==="Unit")return "unit";
 if(label==="Source")return "source";
 if(["Review","Details","Action"].includes(label))return "review";
 if(["Hall","Hall allocation","Pack Override"].includes(label))return "detail";
 if(["Page Qty","Page qty","Week Qty","Event Qty","Combined Qty","Combined","Stock picked","Still due in"].includes(label))return "total";
 return "event";
};
export function dispatchColumns(headers){
 return '<colgroup>'+headers.map(label=>'<col class="ops-dispatch-col-'+dispatchColumnKind(label)+'">').join("")+'</colgroup>';
}
export function dispatchName(name){
 const safe=dispatchEsc(name);
 return '<span class="ops-dispatch-name" title="'+safe+'">'+safe+'</span>';
}
// Warning remains descriptive for assistive technology and hover; no lengthy
// stock/status text is placed in quantity cells or allowed to affect widths.
export function dispatchWarning(message,level="warning"){
 const safe=dispatchEsc(message);
 return '<span class="ops-dispatch-icon ops-dispatch-icon-'+(level==="danger"?"danger":"warning")+'" role="img" tabindex="0" aria-label="'+safe+'" title="'+safe+'">⚠</span>';
}
// Blocking workflows keep their original checks. Compact notices can be opened
// to read all affected event/item details, including on touch screens.
export function dispatchAlerts(label,messages,level="warning"){
 if(!messages.length)return "";
 return '<details class="ops-dispatch-alert ops-dispatch-alert-'+(level==="danger"?"danger":"warning")+'" role="alert"><summary>⚠ '+dispatchEsc(label)+' · '+messages.length+'</summary><ul>'+messages.map(m=>'<li>'+dispatchEsc(m)+'</li>').join("")+'</ul></details>';
}

// Visible event column header: preserve full names and show the existing
// day/month format. Keep compactDispatchEventHeader for textual status messages.
export function dispatchEventHeader(event){
 const date=String(event?.date||"");
 return {kind:"dispatch-event",no:String(event?.no||event?.id||"—"),
  venue:String(event?.venue||event?.venueName||"—"),
  date:/^\d{4}-\d{2}-\d{2}$/.test(date)?date.slice(8,10)+"/"+date.slice(5,7):"—",
  fullDate:date};
}
export function dispatchHeaderContent(header){
 if(header?.kind!=="dispatch-event")return dispatchEsc(header);
 const no=dispatchEsc(header.no),venue=dispatchEsc(header.venue),date=dispatchEsc(header.date);
 return '<span class="ops-dispatch-event-header"><span class="ops-dispatch-event-no" title="'+no+'">'+no+'</span><span class="ops-dispatch-event-venue" title="'+venue+'">'+venue+'</span><span class="ops-dispatch-event-date" title="'+dispatchEsc(header.fullDate||header.date)+'">'+date+'</span></span>';
}
