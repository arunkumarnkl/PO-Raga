import {pettyCashSummary,reconciliation} from "./review22-domain.mjs";
import {CATEGORIES} from "./review22-petty-cash.mjs";
import {sha256Hex} from "./auth.mjs";
const reply=(v,status=200)=>new Response(JSON.stringify(v),{status,headers:{"Content-Type":"application/json","Cache-Control":"private, no-store"}});
const fail=(error,status=422)=>reply({ok:false,error},status);
const date=s=>typeof s==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+"T00:00:00Z"))&&new Date(s+"T00:00:00Z").toISOString().slice(0,10)===s;
const text=(v,max)=>typeof v==="string"&&v.trim().length<=max&&!/[\x00-\x1f]/.test(v)?v.trim():null;
const money=(n,zero=false)=>Number.isSafeInteger(n)&&n>=(zero?0:1)&&n<=1e9;
const json=s=>JSON.parse(s||"{}");
const internal=s=>/^(warehouse(?:[ /-]*unit|[- ]alc)?|unit|raga(?:saan)?[ -]*unit|venue provided)$/i.test(String(s||""));
const supplier=s=>String(s||"Unassigned");
const key=(...parts)=>JSON.stringify(parts);
export function financePeriod(plans,{planId="",month=""}={}){
 if(month){if(!/^\d{4}-\d{2}$/.test(month)||!date(month+"-01"))throw Error("INVALID_FINANCE_PERIOD");const d=new Date(month+"-01T12:00:00Z");d.setUTCMonth(d.getUTCMonth()+1,0);return {id:"",start:month+"-01",end:d.toISOString().slice(0,10),mode:"month"};}
 const p=plans.find(p=>p.id===planId);if(!p||!date(p.start)||!date(p.end)||p.start>p.end)throw Error("INVALID_FINANCE_PERIOD");return {id:p.id,start:p.start,end:p.end,mode:"plan"};
}
export function groupedFinanceOrders({events,drinks=[],quotes=[],offerHistory=[]}){
 const quoteMap=new Map(quotes.map(q=>[q.eventId,q])),rows=[];
 const prices=new Map(offerHistory.map(o=>[key(o.supplier_id,o.offer_id,o.revision),o.snapshot]));
 for(const e of events){
  for(const d of drinks.filter(d=>d.eventId===e.id)){
   const groups=new Map();for(const i of d.order||[]){if(!(Number(i.quantity)>0))continue;const s=supplier(i.source);if(!groups.has(s))groups.set(s,[]);groups.get(s).push({name:i.ingredient,qty:i.quantity,unit:i.unit,netPence:i.priceMissing||i.net==null||!Number.isFinite(Number(i.net))?null:Math.round(Number(i.net)*100)});}
   for(const [s,items] of groups)rows.push(make(e,"Drinks",s,d.id,d.reference,d.revision,items));
  }
  for(const [prop,kind] of [["cclg","CCLG"],["linen","Linen"],["furniture","Furniture"],["ice","Ice"]]){
   const order=e[prop];if(!order?.finalised||!Array.isArray(order.deliveries))continue;
   const quote=prop==="cclg"?quoteMap.get(e.id):null,groups=new Map();
   for(const d of order.deliveries){if(!(Number(d.qty)>0)||d.source==="Venue provided")continue;const s=supplier(d.source);if(!groups.has(s))groups.set(s,[]);
    const q=quote?.rows?.find(r=>JSON.stringify([r.delivery?.id,r.delivery?.lineKey||"",r.delivery?.hall,r.delivery?.source,r.delivery?.variety||""])===JSON.stringify([d.id,d.lineKey||"",d.hall,d.source,d.variety||""]));
    const offer=d.supplierOffer,h=offer&&prices.get(key(offer.supplierId,offer.offerId,offer.revision));
    const priced=h&&h.available===true&&h.masterSku===offer.masterSku&&h.priceBasis==="hire"&&h.packSize===d.pack&&Number.isSafeInteger(h.packPricePence)&&h.packPricePence>=0&&Number.isSafeInteger(d.order)&&Number.isSafeInteger(d.order*h.packPricePence)?d.order*h.packPricePence:null;
    groups.get(s).push({name:d.name||d.id,variety:d.variety||"",required:d.qty,qty:d.order??d.qty,unit:d.unit||(d.pack>1?"Pack × "+d.pack:"Each"),hall:d.hall||"",netPence:Number.isSafeInteger(q?.totalPence)&&q.totalPence>=0?q.totalPence:priced});
   }
   for(const [s,items] of groups)rows.push(make(e,kind,s,e.id,order.poNumber||order.reference||"",order.revision??null,items));
  }
 }
 return rows;
}
function make(e,kind,s,orderId,reference,revision,items){
 const missing=items.filter(i=>i.netPence===null).length,known=items.reduce((n,i)=>n+(i.netPence||0),0);
 return {key:key(e.id,kind,orderId,s),eventId:e.id,date:e.date,venue:e.venue||"",eventNo:e.no||"",kind,supplier:s,internal:internal(s),reference:reference||"",orderId,orderRevision:revision,items,knownCostPence:known,estimatedCostPence:missing?null:known,missingPrices:missing};
}
export async function operationalFinanceReport(request,db,session,{data,events,revision,editable}){
 const url=new URL(request.url),plans=data.plans||[];
 try{
  const input=request.method==="POST"?await request.json():null;
  const period=financePeriod(plans,input||Object.fromEntries(url.searchParams));
  const selected=events.filter(e=>period.mode==="plan"?e.planId===period.id:e.date>=period.start&&e.date<=period.end);
  const ids=new Set(selected.map(e=>e.id));
  const [rawOrders,rawQuotes,rawRefs,rawOffers]=await Promise.all([
   db.prepare("SELECT l.event_id,p.id,p.po_number,p.revision,p.snapshot_json FROM weekly_planning_po_links l JOIN po_orders p ON p.id=l.order_id WHERE p.status NOT IN ('Deleted','Archived')").all(),
   db.prepare("SELECT q.event_id,q.basis,q.payload FROM r22_cclg_cost_quotes q WHERE q.revision=(SELECT MAX(x.revision) FROM r22_cclg_cost_quotes x WHERE x.event_id=q.event_id)").all(),
   db.prepare("SELECT report_key,event_id,invoice_reference,revision FROM ops_finance_po_references").all(),
   db.prepare("SELECT supplier_id,offer_id,revision,snapshot FROM r22_supplier_offer_history").all()
  ]);
  const drinks=(rawOrders.results||[]).filter(r=>ids.has(r.event_id)).map(r=>({eventId:r.event_id,id:r.id,reference:r.po_number,revision:r.revision,order:json(r.snapshot_json).order||[]}));
  const quotes=[];for(const r of rawQuotes.results||[]){const e=selected.find(e=>e.id===r.event_id);if(e&&r.basis===await sha256Hex(JSON.stringify([e.id,e.date,e.cclg||null])))quotes.push({eventId:e.id,...json(r.payload)});}
  const references=new Map((rawRefs.results||[]).filter(r=>ids.has(r.event_id)).map(r=>[r.report_key,r]));
  const rows=groupedFinanceOrders({events:selected,drinks,quotes,offerHistory:(rawOffers.results||[]).map(o=>({...o,snapshot:json(o.snapshot)}))}).map(r=>({...r,invoiceReference:references.get(r.key)?.invoice_reference||"",referenceRevision:references.get(r.key)?.revision||0}));
  if(request.method==="GET")return reply({ok:true,period,rows,editable});
  if(request.method!=="POST")return fail("METHOD_NOT_ALLOWED",405);
  if(!editable)return fail("ROLE_FORBIDDEN",403);
  const row=rows.find(r=>r.key===input.key),invoice=text(input.invoiceReference,120);
  if(!row||row.internal||row.supplier==="Unassigned"||invoice===null||input.expectedRevision!==row.referenceRevision)return fail("INVALID_OR_STALE_PO_REFERENCE",409);
  const write=db.prepare("INSERT INTO ops_finance_po_references(report_key,event_id,invoice_reference,updated_by) SELECT ?,?,?,? WHERE EXISTS(SELECT 1 FROM weekly_planning_state WHERE singleton=1 AND revision=?) ON CONFLICT(report_key) DO UPDATE SET invoice_reference=excluded.invoice_reference,updated_by=excluded.updated_by,revision=revision+1,updated_at=unixepoch() WHERE revision=?").bind(row.key,row.eventId,invoice,session.id,revision,input.expectedRevision);
  const result=await db.batch([write,db.prepare("INSERT INTO r22_audit(id,actor_id,record_type,record_id,action,details_json) SELECT ?,?,?,?,?,? WHERE changes()=1").bind(crypto.randomUUID(),session.id,"finance_po_reference",row.eventId,"reference_saved",JSON.stringify({key:row.key,before:row.invoiceReference,after:invoice}))]);
  if(!result[0]?.meta?.changes)return fail("FINANCE_REFERENCE_CONFLICT",409);
  return reply({ok:true});
 }catch(e){return fail(e.message||"FINANCE_REPORT_FAILED");}
}
export function appendEventCashEntry(book,input,period,entryId,actor){
 const kind=input.kind,entryDate=input.entryDate,description=text(input.description,240),payee=text(input.payee||"",100),receiptRef=text(input.receiptRef||"",160),category=text(input.category||"",40);
 if(!date(entryDate)||entryDate<period.start||entryDate>period.end||!money(input.amountPence)||!description||payee===null||receiptRef===null||category===null)throw Error("INVALID_CASH_ENTRY");
 if(!["top_up","direct_expense","advance_issue","advance_return","advance_expense"].includes(kind))throw Error("INVALID_CASH_KIND");
 if(["direct_expense","advance_expense"].includes(kind)&&!CATEGORIES.includes(category))throw Error("CASH_CATEGORY_REQUIRED");
 if(kind==="advance_issue"&&!payee)throw Error("ADVANCE_RECIPIENT_REQUIRED");
 const entry={id:entryId,kind,entryDate,description,payee,category,receiptRef,amountPence:input.amountPence,advanceId:kind==="advance_issue"?entryId:["advance_return","advance_expense"].includes(kind)?input.advanceId:null,actor};
 const entries=[...book.entries,entry];pettyCashSummary(book.openingPence,entries);
 return {...book,entries};
}
export async function eventCashbookList(request,db,{data,events}){
 try{
  const period=financePeriod(data.plans||[],Object.fromEntries(new URL(request.url).searchParams)),byEvent=new Map(events.map(e=>[e.id,e]));
  const raw=(await db.prepare("SELECT event_id,plan_id,period_start,period_end,payload,revision FROM ops_finance_event_cashbooks").all()).results||[];
  const rows=raw.filter(r=>byEvent.has(r.event_id)&&(period.mode==="plan"?r.plan_id===period.id:r.period_start<=period.end&&r.period_end>=period.start)).map(r=>{
   const e=byEvent.get(r.event_id),book=json(r.payload),summary=pettyCashSummary(book.openingPence,book.entries);
   return {eventId:e.id,planId:r.plan_id,date:e.date,venue:e.venue,no:e.no,status:book.status,openingPence:book.openingPence,...summary,missingReceipts:book.entries.filter(x=>["direct_expense","advance_expense"].includes(x.kind)&&!x.receiptRef).length};
  });
  return reply({ok:true,period,rows});
 }catch(e){return fail(e.message||"CASHBOOK_LIST_FAILED");}
}
export async function eventCashbookRoute(request,db,session,{data,events,revision,editable}){
 const url=new URL(request.url),input=request.method==="POST"?await request.json():Object.fromEntries(url.searchParams);
 try{
  const period=financePeriod(data.plans||[],{planId:input.planId}),event=events.find(e=>e.id===input.eventId);
  if(!event)return fail("EVENT_NOT_FOUND",404);
  const old=await db.prepare("SELECT * FROM ops_finance_event_cashbooks WHERE event_id=? AND plan_id=?").bind(event.id,period.id).first();
  const book=old?json(old.payload):null,storedPeriod=old?{...period,start:old.period_start,end:old.period_end}:period;
  const summary=book?pettyCashSummary(book.openingPence,book.entries):null;
  const eligible=event.planId===period.id||!!old;
  if(request.method==="GET")return reply({ok:true,period:storedPeriod,eventId:event.id,book,summary,revision:old?.revision||0,categories:CATEGORIES,editable:editable&&eligible});
  if(request.method!=="POST"||!editable||!eligible)return fail("ROLE_FORBIDDEN",403);
  if(input.expectedRevision!==(old?.revision||0))return fail("CASHBOOK_REVISION_CONFLICT",409);
  let next;
  if(input.action==="open"&&!old&&money(input.openingPence,true)){
   const other=await db.prepare("SELECT 1 FROM ops_finance_event_cashbooks WHERE event_id=? AND json_extract(payload,'$.status')='open'").bind(event.id).first();
   if(other)return fail("EVENT_CASHBOOK_ALREADY_OPEN",409);
   next={status:"open",openingPence:input.openingPence,entries:[]};
  }else if(book?.status==="open"&&input.action==="add"){
   next=appendEventCashEntry(book,input,storedPeriod,crypto.randomUUID(),session.id);
  }else if(book?.status==="open"&&input.action==="close"){
   if(!money(input.physicalPence,true)||!reconciliation(summary,input.physicalPence).balanced||summary.outstandingAdvancePence!==0)return fail("RECONCILE_CASH_AND_ADVANCES_FIRST",409);
   next={...book,status:"closed",physicalPence:input.physicalPence,closedBy:session.id};
  }else return fail("INVALID_CASHBOOK_ACTION",409);
  const payload=JSON.stringify(next);
  const write=old?db.prepare("UPDATE ops_finance_event_cashbooks SET revision=revision+1,payload=?,updated_by=?,updated_at=unixepoch() WHERE event_id=? AND plan_id=? AND revision=? AND EXISTS(SELECT 1 FROM weekly_planning_state WHERE singleton=1 AND revision=?)").bind(payload,session.id,event.id,period.id,old.revision,revision):db.prepare("INSERT OR IGNORE INTO ops_finance_event_cashbooks(event_id,plan_id,period_start,period_end,payload,updated_by) SELECT ?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM weekly_planning_state WHERE singleton=1 AND revision=?) AND NOT EXISTS(SELECT 1 FROM ops_finance_event_cashbooks WHERE event_id=? AND json_extract(payload,'$.status')='open')").bind(event.id,period.id,period.start,period.end,payload,session.id,revision,event.id);
  const result=await db.batch([write,db.prepare("INSERT INTO r22_audit(id,actor_id,record_type,record_id,action,details_json) SELECT ?,?,?,?,?,? WHERE changes()=1").bind(crypto.randomUUID(),session.id,"event_cashbook",event.id,input.action,JSON.stringify({planId:period.id,revision:(old?.revision||0)+1,entryId:next.entries.at(-1)?.id||null}))]);
  if(!result[0]?.meta?.changes)return fail("CASHBOOK_REVISION_CONFLICT",409);
  return reply({ok:true});
 }catch(e){return fail(e.message||"CASHBOOK_FAILED");}
}
