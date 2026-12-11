const el=(tag,value)=>{const n=document.createElement(tag);if(value!==undefined)n.textContent=String(value);return n;};
const btn=(label,fn,title=label)=>{const b=el("button",label);b.type="button";b.className="secondary";b.title=title;b.setAttribute("aria-label",title);b.onclick=fn;return b;};
const select=(options,value)=>{const s=el("select");for(const [id,label] of options){const o=el("option",label);o.value=id;s.append(o);}s.value=value??"";return s;};
const input=(type,value="",label="")=>{const n=el("input");n.type=type;n.value=value;n.setAttribute("aria-label",label||type);return n;};
const money=p=>p===null||p===undefined?"Unpriced":"£"+(p/100).toFixed(2);
const pennies=v=>{if(!/^\d+(?:\.\d{1,2})?$/.test(v))throw Error("Enter a valid GBP amount.");return Math.round(Number(v)*100);};
const grid=columns=>{const wrap=el("div"),table=el("table"),head=table.createTHead().insertRow();wrap.className="ops-work-grid";table.className="ops-finance-inline-table";for(const c of columns)head.append(el("th",c));wrap.append(table);return {wrap,table,body:table.createTBody()};};
const row=(body,values)=>{const r=body.insertRow();for(const v of values){const td=r.insertCell();if(v instanceof Node)td.append(v);else td.textContent=String(v??"—");}return r;};
const csv=(name,rows)=>{const cell=v=>{let s=String(v??"");if(/^\s*[=+\-@]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"';};const url=URL.createObjectURL(new Blob(["\uFEFF"+rows.map(r=>r.map(cell).join(",")).join("\r\n")],{type:"text/csv;charset=utf-8"}));const a=el("a");a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
const params=scope=>new URLSearchParams(scope).toString();
function preview(host,r){
 const d=el("dialog");d.className="ops-finance-po-dialog";d.setAttribute("aria-label","Saved purchase order");
 const t=grid(["Item","Quantity","Unit","Hall"]);for(const i of r.items)row(t.body,[i.name,i.qty,i.unit,i.hall||"—"]);
 d.append(el("h2","RAGASAAN · "+r.kind+" Purchase Order"),el("p",r.reference||"Saved order reference: "+r.orderId),el("p",r.date+" · "+r.venue+" · "+r.eventNo),el("p","Supplier: "+r.supplier),t.wrap,el("p","Read-only saved order snapshot · Estimated net cost: "+money(r.estimatedCostPence)),btn("Close",()=>d.close()));
 d.style.width="min(850px,92vw)";d.style.maxHeight="88vh";d.style.overflow="auto";host.append(d);d.addEventListener("close",()=>d.remove(),{once:true});d.showModal();
}
export async function mountFinancePOReport({host,call,active,scope,summaryOnly=false,followups=false}){
 const endpoint="/api/ops/finance/po-report",status=el("p","Loading saved PO costs…");host.replaceChildren(status);
 let data=await call(endpoint+"?"+params(scope));if(!active())return;
 const ext=data.rows.filter(r=>!r.internal&&r.supplier!=="Unassigned");
 if(summaryOnly){const missing=ext.filter(r=>r.missingPrices).length;host.replaceChildren(el("strong","Known external PO estimate: "+money(ext.reduce((n,r)=>n+r.knownCostPence,0))),el("p",missing?missing+" supplier orders have missing prices. Total is incomplete.":"All listed external order lines are priced."));return;}
 if(followups){const pending=ext.filter(r=>!r.invoiceReference),t=grid(["Date / event","Supplier","Action"]);for(const r of pending)row(t.body,[r.date+" · "+r.venue,r.supplier,"Invoice reference missing · "+r.kind]);host.replaceChildren(el("h3","PO invoice follow-ups"),el("p",pending.length+" supplier orders without an invoice reference. No due date inferred."),t.wrap);return;}
 const mode=select([["event","Event wise"],["supplier","Supplier wise"]],"event"),kind=select(["All","Drinks","CCLG","Linen","Furniture","Ice"].map(v=>[v,v]),"All"),search=input("search","","Search event or supplier");search.placeholder="Search event / supplier";
 const tools=el("div"),tableHost=el("div");tools.className="ops-work-actions";tools.append(mode,kind,search);
 let busy=false;
 const columns=["Date","Event / Venue","Supplier","Type","Estimated net","Invoice no.","PO"];
 const filtered=()=>data.rows.filter(r=>(kind.value==="All"||r.kind===kind.value)&&[r.venue,r.eventNo,r.supplier].join(" ").toLowerCase().includes(search.value.toLowerCase())).sort((a,b)=>(mode.value==="supplier"?a.supplier.localeCompare(b.supplier):a.date.localeCompare(b.date))||a.venue.localeCompare(b.venue)||a.kind.localeCompare(b.kind));
 const draw=()=>{
  const t=grid(columns),rows=filtered();let group=null;
  for(const r of rows){const current=mode.value==="supplier"?r.supplier:r.date+" · "+r.venue+" · "+r.eventNo;
   if(current!==group){group=current;const tr=t.body.insertRow(),td=tr.insertCell();td.colSpan=columns.length;td.append(el("strong",current));}
   const inv=input("text",r.invoiceReference,"Invoice reference");inv.maxLength=120;inv.disabled=!data.editable||r.internal||r.supplier==="Unassigned";
   const cell=el("div");if(r.internal)cell.textContent="—";else{cell.append(inv);if(!inv.disabled)cell.append(btn("✓",async()=>{if(busy||!active())return;busy=true;try{await call(endpoint,"POST",{...scope,key:r.key,invoiceReference:inv.value,expectedRevision:r.referenceRevision});data=await call(endpoint+"?"+params(scope));if(active()){status.textContent="Invoice reference saved.";draw();}}catch(e){if(active())status.textContent=e.message;}finally{busy=false;}},"Save invoice reference"));}
   row(t.body,[r.date,r.venue+" · "+r.eventNo,r.supplier+(r.internal?" · Internal":""),r.kind,r.missingPrices?money(r.knownCostPence)+" known · "+r.missingPrices+" unpriced":money(r.estimatedCostPence),cell,btn("▤",()=>preview(host,r),"Open saved PO")]);
  }
  if(!rows.length)row(t.body,["No saved orders for this selection."]);
  const sum=rs=>money(rs.reduce((n,r)=>n+r.knownCostPence,0))+(rs.some(r=>r.missingPrices)?" (incomplete)":"");
  tableHost.replaceChildren(t.wrap,el("p","External supplier estimates: "+sum(rows.filter(r=>!r.internal&&r.supplier!=="Unassigned"))+" · Internal dispatch: "+sum(rows.filter(r=>r.internal))));
 };
 mode.onchange=kind.onchange=search.oninput=draw;
 tools.append(btn("Export CSV",()=>csv("PO-estimates-"+data.period.start+".csv",[columns.slice(0,-1),...filtered().map(r=>[r.date,r.venue+" "+r.eventNo,r.supplier,r.kind,r.missingPrices?"Unpriced / known "+money(r.knownCostPence):money(r.estimatedCostPence),r.invoiceReference])])));
 status.textContent="Saved estimates only · VAT excluded · no actual-rate comparisons.";host.replaceChildren(tools,status,tableHost);draw();
}
const TYPES=[["top_up","Cash received / top-up"],["direct_expense","Direct expense"],["advance_issue","Staff advance"],["advance_expense","Settle advance expense"],["advance_return","Return unused advance"]];
export async function mountEventCashbook({host,call,active,planId,eventId}){
 if(!planId||!eventId){host.replaceChildren(el("p","Select an operational period and an event."));return;}
 const endpoint="/api/ops/finance/event-cashbook",scope={planId,eventId},status=el("p","Loading event cashbook…");host.replaceChildren(status);
 let busy=false;
 const load=async()=>{const data=await call(endpoint+"?"+params(scope));if(active())draw(data);};
 const draw=data=>{
  const {book,summary,period}=data;host.replaceChildren(el("h3","Event Petty Cash"),el("p",period.start+" – "+period.end+" · Separate event cash balance"),status);
  const save=async payload=>{if(busy||!active())return;busy=true;try{await call(endpoint,"POST",{...scope,expectedRevision:data.revision,...payload});await load();}catch(e){if(active())status.textContent=e.message;}finally{busy=false;}};
  if(!book){status.textContent="No cashbook for this event and period.";if(data.editable){const open=input("number","","Opening float (£)");open.min="0";open.step=".01";host.append(el("p","Opening float (£)"),open,btn("+",()=>{try{void save({action:"open",openingPence:pennies(open.value)});}catch(e){status.textContent=e.message;}},"Open event cashbook"));}return;}
  status.textContent=book.status==="closed"?"Closed · read-only":"Open · append-only transactions";
  const cards=el("div");cards.className="ops-finance-kpis";for(const [label,v] of [["Opening float",book.openingPence],["Cash received",summary.cashIn],["Cash paid out",summary.cashOut],["Expenses",summary.expensePence],["Cash remaining",summary.closingPence],["Outstanding advances",summary.outstandingAdvancePence]]){const c=el("div");c.append(el("small",label),el("strong",money(v)));cards.append(c);}host.append(cards);
  const headers=["Date","Type","Category","Description","Paid to / by","Amount","Receipt","Advance","Action"],t=grid(headers);
  for(const e of book.entries)row(t.body,[e.entryDate,TYPES.find(x=>x[0]===e.kind)?.[1]||e.kind,e.category,e.description,e.payee,money(e.amountPence),e.receiptRef||(["direct_expense","advance_expense"].includes(e.kind)?"Missing":"—"),e.advanceId||"—",""]);
  if(data.editable&&book.status==="open"){
   const date=input("date",period.start,"Transaction date");date.min=period.start;date.max=period.end;
   const type=select(TYPES,"direct_expense"),category=select([["","Category"],...data.categories.map(c=>[c,c])],""),description=input("text","","Description"),payee=input("text","","Paid to or by"),amount=input("number","","Amount GBP"),receipt=input("text","","Receipt reference"),advances=new Map();
   amount.min=".01";amount.step=".01";
   for(const e of book.entries){if(e.kind==="advance_issue")advances.set(e.id,{label:e.payee,remaining:e.amountPence});else if(["advance_expense","advance_return"].includes(e.kind)&&advances.has(e.advanceId))advances.get(e.advanceId).remaining-=e.amountPence;}
   const advance=select([["","Advance"],...[...advances].filter(([,v])=>v.remaining>0).map(([id,v])=>[id,v.label+" · "+money(v.remaining)])],"");
   const sync=()=>{category.disabled=receipt.disabled=!["direct_expense","advance_expense"].includes(type.value);advance.disabled=!["advance_return","advance_expense"].includes(type.value);};type.onchange=sync;sync();
   row(t.body,[date,type,category,description,payee,amount,receipt,advance,btn("✓",()=>{try{void save({action:"add",entryDate:date.value,kind:type.value,category:category.disabled?"":category.value,description:description.value,payee:payee.value,amountPence:pennies(amount.value),receiptRef:receipt.disabled?"":receipt.value,advanceId:advance.disabled?null:advance.value});}catch(e){status.textContent=e.message;}},"Save cash transaction")]);
  }
  host.append(t.wrap,btn("Export CSV",()=>csv("Event-cash-"+eventId+".csv",[headers.slice(0,-1),...book.entries.map(e=>[e.entryDate,e.kind,e.category,e.description,e.payee,money(e.amountPence),e.receiptRef,e.advanceId])])));
  if(data.editable&&book.status==="open"){const physical=input("number","","Physical cash remaining GBP");physical.min="0";physical.step=".01";const bar=el("div");bar.className="ops-work-actions";bar.append(el("label","Physical cash remaining (£)"),physical,btn("Close & lock",()=>{try{const p=pennies(physical.value);if(p!==summary.closingPence||summary.outstandingAdvancePence)throw Error("Reconcile cash and settle all staff advances first.");if(window.confirm("Close this event cashbook? Remaining cash must be returned to Finance."))void save({action:"close",physicalPence:p});}catch(e){status.textContent=e.message;}}));host.append(bar);}
 };
 await load();
}

export async function mountCashbookSummary({host,call,active,scope,followups=false}){
 const data=await call("/api/ops/finance/cashbook-list?"+params(scope));if(!active())return;
 const rows=data.rows;
 if(followups){
  const t=grid(["Event / venue","Cashbook","Missing receipts","Outstanding advances"]);
  for(const r of rows.filter(r=>r.missingReceipts||r.outstandingAdvancePence||r.status==="open"))row(t.body,[r.date+" · "+r.venue,r.status,r.missingReceipts,money(r.outstandingAdvancePence)]);
  host.replaceChildren(el("h3","Petty cash follow-ups"),t.wrap);
 }else{
  const t=grid(["Event / venue","Opening float","Cash received","Cash out","Expenses","Remaining","Advances","Status"]);
  for(const r of rows)row(t.body,[r.date+" · "+r.venue,money(r.openingPence),money(r.cashIn),money(r.cashOut),money(r.expensePence),money(r.closingPence),money(r.outstandingAdvancePence),r.status]);
  host.replaceChildren(el("h3","Event cashbooks"),el("p","Totals include each selected cashbook's full operational period."),t.wrap);
  if(!rows.length)host.append(el("p","No event cashbooks opened in this period."));
  else host.append(el("p","Total expenses: "+money(rows.reduce((n,r)=>n+r.expensePence,0))));
 }
}
