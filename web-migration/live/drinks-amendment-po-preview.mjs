import {amendmentQuoteContext} from "./drinks-amendment-quote.mjs";
import {getPlanningEvent} from "./weekly-planning.mjs";
import {assertProtectedSavedOrder} from "./po-protected-order.mjs";
const conflict=()=>{throw Object.assign(Error("MIXER_AMENDMENT_PO_REVIEW_REQUIRED"),{status:409});};
export function amendmentProcurementDiff(before,after){
 const collect=snapshot=>{
  if(!Array.isArray(snapshot?.order))conflict();
  const rows=new Map();
  for(const r of snapshot.order){
   const quantity=Number(r.quantity);
   if(!Number.isFinite(quantity)||quantity<0||!r.id||!r.unit||!r.source)conflict();
   if(!quantity)continue;
   const key=JSON.stringify([String(r.id),r.source,r.unit,r.supplierOffer?.vendorId??null,r.supplierOffer?.id??null]);
   const value=rows.get(key)||{product:String(r.id),name:String(r.ingredient),source:r.source,unit:r.unit,quantity:0};
   value.quantity+=quantity;rows.set(key,value);
  }
  return rows;
 };
 const old=collect(before),next=collect(after),changes=[];
 for(const key of new Set([...old.keys(),...next.keys()])){
  const a=old.get(key),b=next.get(key),previous=a?.quantity||0,proposed=b?.quantity||0;
  if(previous!==proposed){const {quantity,...line}=b||a;changes.push({...line,previous,proposed,delta:proposed-previous});}
 }
 return changes.sort((a,b)=>a.source.localeCompare(b.source)||a.name.localeCompare(b.name)||a.product.localeCompare(b.product));
}
export async function previewLinkedMixerAmendment(env,context,quote,session,calculateSnapshot){
 const db=env.DB,{eventId,input}=context,{request,guard,args}=await amendmentQuoteContext(db,context);
 const saved=await db.prepare("SELECT q.payload FROM ops_drinks_amendment_quote q WHERE q.request_id=? AND q.event_id=? AND q.payload=? AND "+guard).bind(input.requestId,eventId,JSON.stringify(quote),...args).first();
 if(!saved||!quote.next.approvalRequired)conflict();
 const basis=JSON.parse(request.basis);
 if(basis.orders.length!==1)conflict();
 const expected=basis.orders[0],link=await getPlanningEvent(db,eventId);
 if(!link||link.order?.id!==expected.id||link.order.revision!==expected.revision||link.order.stale||link.stamp!==expected.input_stamp)conflict();
 const record=await db.prepare("SELECT id,po_number,revision,status,plan_json,snapshot_json FROM po_orders WHERE id=?").bind(expected.id).first();
 if(!record||record.status!=="Draft"||record.revision!==expected.revision)conflict();
 const plan=JSON.parse(record.plan_json),before=JSON.parse(record.snapshot_json);
 if(plan.planningEventId!==eventId||plan.planningInputStamp!==link.stamp||plan.standalonePackageSelection)conflict();
 assertProtectedSavedOrder(plan,before,link,record.id);
 if(plan.packagePolicy?.alcoholService)conflict();
 const result=await calculateSnapshot(env,plan,session,{previewMixerQuote:quote.next});
 const changes=amendmentProcurementDiff(before,result.snapshot);
 // Recheck the exact basis after asynchronous catalogue/quantity calculation.
 const fresh=await db.prepare("SELECT 1 AS ok FROM ops_drinks_amendment_quote q WHERE q.request_id=? AND q.event_id=? AND q.payload=? AND "+guard+" AND EXISTS(SELECT 1 FROM po_orders WHERE id=? AND revision=? AND plan_json=? AND snapshot_json=?)").bind(input.requestId,eventId,saved.payload,...args,record.id,record.revision,record.plan_json,record.snapshot_json).first();
 if(!fresh)conflict();
 return {reference:record.po_number,revision:record.revision,changes,originalTotal:before.totals?.gross??null,proposedTotal:result.snapshot.totals?.gross??null,readOnly:true,notice:"Indicative recalculation using current masters. Review supplier routes and warehouse allocations before release; no order or Finance change has been made."};
}
