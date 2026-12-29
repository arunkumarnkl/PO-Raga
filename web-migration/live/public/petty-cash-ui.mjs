import {mountEventSelector} from './event-search.mjs';
// Finance-only weekly cashbook; server is authoritative for amounts and balances.
const el=(tag,text="")=>{const n=document.createElement(tag);n.textContent=text;return n;};
const button=text=>{const n=el("button",text);n.type="button";return n;};
const field=(label,node)=>{const n=el("label",label);n.append(node);return n;};
const input=(type,value="")=>{const n=el("input");n.type=type;n.value=value;return n;};
const select=(entries,value="")=>{const n=el("select");for(const [k,v] of entries){const opt=el("option",v);opt.value=k;n.append(opt);}n.value=value;return n;};
const money=p=>"£"+((p??0)/100).toFixed(2);
const pence=v=>{if(!/^\d+(?:\.\d{1,2})?$/.test(v))throw Error("Enter a valid GBP amount, with up to two decimal places.");return Math.round(Number(v)*100);};
const kinds=[["top_up","Cash top-up"],["direct_expense","Direct expense"],["advance_issue","Staff advance"],["advance_expense","Settle advance expense"],["advance_return","Return unused advance"]];
const kindName=k=>kinds.find(x=>x[0]===k)?.[1]||k;
const monday=()=>{const s=new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/London",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date()),d=new Date(s+"T00:00:00Z");d.setUTCDate(d.getUTCDate()-((d.getUTCDay()+6)%7));return d.toISOString().slice(0,10);};
const sunday=s=>new Date(Date.parse(s+"T00:00:00Z")+6*86400000).toISOString().slice(0,10);
const grid=headings=>{const wrap=el("div");wrap.className="ops-work-grid";const t=el("table"),h=t.createTHead().insertRow();for(const x of headings)h.append(el("th",x));wrap.append(t);return {wrap,body:t.createTBody()};};
const addRow=(body,values)=>{const r=body.insertRow();for(const v of values)r.insertCell().textContent=String(v??"");};
const flow=e=>({in:["top_up","advance_return"].includes(e.kind)?e.amount_pence:0,out:["advance_issue","direct_expense"].includes(e.kind)?e.amount_pence:0,expense:["direct_expense","advance_expense"].includes(e.kind)?e.amount_pence:0});
const csvCell=v=>{let s=String(v??"");if(/^[\s]*[=+\-@]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"';};
function exportWeek(w,events){
 const names=new Map(events.map(e=>[e.id,e.title]));
 const rows=[["Week starting",w.week_start],["Status",w.status],["Opening balance GBP",(w.opening_pence/100).toFixed(2)],["Cash in GBP",(w.cashIn/100).toFixed(2)],["Cash out GBP",(w.cashOut/100).toFixed(2)],["Closing balance GBP",(w.closingPence/100).toFixed(2)],["Expenses GBP",(w.expensePence/100).toFixed(2)],["Outstanding advances GBP",(w.outstandingAdvancePence/100).toFixed(2)],[],["Date","Type","Event","Category","Description","Payee","Cash in GBP","Cash out GBP","Expense GBP","Receipt reference","Advance reference"]];
 for(const e of w.entries){const f=flow(e);rows.push([e.entry_date,kindName(e.kind),names.get(e.event_id)||e.event_id||"General",e.category,e.description,e.payee,(f.in/100).toFixed(2),(f.out/100).toFixed(2),(f.expense/100).toFixed(2),e.receipt_ref||"",e.advance_id||""]);}
 const url=URL.createObjectURL(new Blob(["\uFEFF"+rows.map(r=>r.map(csvCell).join(",")).join("\r\n")],{type:"text/csv;charset=utf-8"}));const a=el("a");a.href=url;a.download="Petty-Cash-"+w.week_start+".csv";document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
export function mountPettyCash({host,call,active}){
 const title=el("h3","Weekly Petty Cash"),toggle=button("Open cashbook"),panel=el("div");panel.hidden=true;host.replaceChildren(title,toggle,panel);
 let ticket=0,busy=false;
 async function load(week=""){
  const current=++ticket;panel.replaceChildren(el("p","Loading cashbook…"));
  try{const data=await call("/api/ops/petty-cash"+(week?"?week="+encodeURIComponent(week):""));if(active()&&current===ticket&&!panel.hidden)render(data);}catch(e){if(active()&&current===ticket)panel.replaceChildren(el("p",e.message));}
 }
 function render(data){
  const w=data.week,last=data.weeks.at(-1),note=el("p");note.setAttribute("role","status");
  const save=async payload=>{
   if(busy||!active())return;
   busy=true;const controls=[...panel.querySelectorAll("button,input,select")].filter(n=>!n.disabled);controls.forEach(n=>n.disabled=true);
   note.textContent="Saving…";
   try{const result=await call("/api/ops/petty-cash","POST",payload);if(active())await load(result.weekStart);}
   catch(e){if(active()){note.textContent=e.message;controls.forEach(n=>n.disabled=false);}}
   finally{busy=false;}
  };
  const nav=el("div");nav.className="ops-work-actions";
  if(data.weeks.length){const week=select(data.weeks.map(x=>[x.weekStart,x.weekStart+" – "+sunday(x.weekStart)+" · "+x.status]),w?.week_start||last.weekStart);week.setAttribute("aria-label","Cashbook week");week.onchange=()=>{if(!busy)void load(week.value);};nav.append(week);}
  const refresh=button("Refresh");refresh.onclick=()=>{if(!busy)void load(w?.week_start||"");};nav.append(refresh);
  panel.replaceChildren(nav,note);
  if(data.editable&&(!last||data.nextWeek)){
   const open=el("div");open.className="ops-work-fields";const date=input("date",data.nextWeek||monday()),balance=input("number","");balance.min="0";balance.step=".01";date.disabled=!!data.nextWeek;
   const start=button(last?"Open next week":"Open first cashbook week");open.append(field("Week starting (Monday)",date));if(!last)open.append(field("Opening cash (£)",balance));else open.append(el("p","Opening balance carries forward automatically."));
   start.onclick=()=>{try{void save({action:"open",weekStart:date.value,expectedRevision:last?.revision||0,...(!last?{openingPence:pence(balance.value)}:{})});}catch(e){note.textContent=e.message;}};
   open.append(start);panel.append(open);
  }
  if(!w)return;
  const kpis=el("div");kpis.className="ops-finance-kpis";for(const [label,value] of [["Opening balance",w.opening_pence],["Cash in",w.cashIn],["Cash out",w.cashOut],["Closing balance",w.closingPence],["Actual expenses",w.expensePence],["Outstanding advances at week end",w.outstandingAdvancePence]]){const item=el("div");item.append(el("small",label),el("strong",money(value)));kpis.append(item);}
  panel.append(kpis);
  const names=new Map(data.events.map(e=>[e.id,e.title]));
  const table=grid(["Date","Type","Event","Category","Description","Paid to / by","Cash in","Cash out","Expense","Receipt"]);
  for(const e of w.entries){const f=flow(e);addRow(table.body,[e.entry_date,kindName(e.kind),names.get(e.event_id)||e.event_id||"General",e.category,e.description,e.payee,f.in?money(f.in):"—",f.out?money(f.out):"—",f.expense?money(f.expense):"—",e.receipt_ref||(f.expense?"Missing":"—")]);}
  panel.append(table.wrap);
  const exportBtn=button("Export weekly CSV");exportBtn.onclick=()=>exportWeek(w,data.events);panel.append(exportBtn);
  const advances=grid(["Advance ID","Recipient","Event","Issued","Outstanding"]);
  for(const a of data.advances)addRow(advances.body,[a.id,a.payee,names.get(a.eventId)||a.eventId||"General",a.issuedDate,money(a.outstandingPence)]);
  panel.append(el("h4","Current outstanding staff advances (all weeks)"),advances.wrap);
  if(!data.editable||w.status!=="open"){panel.append(el("p",w.status==="closed"?"Week closed · physical cash "+money(w.physical_pence):"Read-only cashbook."));return;}
  const entry=el("div");entry.className="ops-work-fields";
  const date=input("date",w.week_start);date.min=w.week_start;date.max=sunday(w.week_start);
  const kind=select(kinds,"direct_expense"),event=select([["","General expense / not event-linked"],...data.events.map(e=>[e.id,e.date+" · "+e.title])]),category=select([["","Select category"],...data.categories.map(c=>[c,c])]),description=input("text"),payee=input("text"),amount=input("number"),receipt=input("text"),advance=select([["","Select outstanding advance"],...data.advances.map(a=>[a.id,a.payee+" · "+money(a.outstandingPence)])]);
  amount.min=".01";amount.step=".01";description.maxLength=240;payee.maxLength=100;receipt.maxLength=160;
  const advanceField=field("Staff advance",advance),categoryField=field("Expense category",category),receiptField=field("Receipt reference (optional)",receipt);
  const sync=()=>{const k=kind.value;advanceField.hidden=!["advance_return","advance_expense"].includes(k);categoryField.hidden=receiptField.hidden=!["direct_expense","advance_expense"].includes(k);};
  kind.onchange=sync;sync();
  const add=button("Add transaction");add.onclick=()=>{try{void save({action:"add",weekStart:w.week_start,expectedRevision:w.revision,entryDate:date.value,kind:kind.value,eventId:event.value,category:categoryField.hidden?"":category.value,description:description.value,payee:payee.value,amountPence:pence(amount.value),receiptRef:receiptField.hidden?"":receipt.value,advanceId:advanceField.hidden?"":advance.value});}catch(e){note.textContent=e.message;}};
  entry.append(field("Date",date),field("Transaction type",kind),field("Event",event),categoryField,field("Description",description),field("Paid to / by",payee),field("Amount (£)",amount),advanceField,receiptField,add);
  panel.append(el("h4","Add transaction"),entry);mountEventSelector(event,data.events);
  const reconcile=el("div");reconcile.className="ops-work-fields";const physical=input("number"),difference=el("p","Enter physical cash to reconcile."),close=button("Close & lock week");physical.min="0";physical.step=".01";close.disabled=true;
  physical.oninput=()=>{try{const d=pence(physical.value)-w.closingPence;difference.textContent="Difference: "+money(d);close.disabled=d!==0;}catch{difference.textContent="Enter valid physical cash.";close.disabled=true;}};
  close.onclick=()=>{if(window.confirm("Close this week? Existing cash entries will be locked."))void save({action:"close",weekStart:w.week_start,expectedRevision:w.revision,physicalPence:pence(physical.value)});};
  reconcile.append(field("Physical cash counted (£)",physical),difference,close);panel.append(el("h4","Weekly reconciliation"),reconcile);
  panel.append(el("p","Transactions are append-only. Cashbook expenses are not automatically posted to the event ledger."));
 }
 toggle.onclick=()=>{if(!active()||busy)return;panel.hidden=!panel.hidden;toggle.textContent=panel.hidden?"Open cashbook":"Hide cashbook";if(!panel.hidden)void load();else ticket++;};
}
