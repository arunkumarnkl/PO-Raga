import {checkReviewedInputs,commitReviewedMixerRelease} from "./drinks-amendment-sync.mjs";
import {amendmentQuoteContext} from "./drinks-amendment-quote.mjs";
import {getPlanningEvent,inputStamp} from "./weekly-planning.mjs";
import {assertProtectedSavedOrder} from "./po-protected-order.mjs";
import {sha256Hex} from "./auth.mjs";
import {mixerReissueHeld} from "./mixer-supplier-reissue.mjs";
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
export async function previewLinkedMixerAmendment(env,context,quote,session,calculateSnapshot,{save=false,prepareRelease=false}={}){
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
 if(plan.planningEventId!==eventId||plan.planningInputStamp!==link.stamp||plan.standalonePackageSelection||await mixerReissueHeld(db,record))conflict();
 assertProtectedSavedOrder(plan,before,link,record.id);
 if(plan.packagePolicy?.alcoholService)conflict();
 const result=await calculateSnapshot(env,plan,session,{previewMixerQuote:quote.next});
 const changes=amendmentProcurementDiff(before,result.snapshot);
 // Recheck the exact basis after asynchronous catalogue/quantity calculation.
 const fresh=await db.prepare("SELECT 1 AS ok FROM ops_drinks_amendment_quote q WHERE q.request_id=? AND q.event_id=? AND q.payload=? AND "+guard+" AND EXISTS(SELECT 1 FROM po_orders WHERE id=? AND revision=? AND plan_json=? AND snapshot_json=?)").bind(input.requestId,eventId,saved.payload,...args,record.id,record.revision,record.plan_json,record.snapshot_json).first();
 if(!fresh)conflict();
 const proposedPlan=JSON.stringify(result.plan),proposedSnapshot=JSON.stringify(result.snapshot),changesJSON=JSON.stringify(changes);
 const reviewDigest=await mixerPOReviewDigest({requestId:input.requestId,eventId,record,quotePayload:saved.payload,proposedPlan,proposedSnapshot,changesJSON});
 if(save||prepareRelease){
  if(input.reviewDigest!==reviewDigest||input.confirm!==true)conflict();
  const write=await db.prepare("INSERT INTO ops_mixer_po_proposal(request_id,event_id,order_id,order_revision,quote_payload,prior_plan,prior_snapshot,proposed_plan,proposed_snapshot,changes_json,review_digest,reviewed_by) SELECT ?,?,?,?,?,?,?,?,?,?,?,? WHERE "+guard+" AND EXISTS(SELECT 1 FROM ops_drinks_amendment_acceptance a WHERE a.request_id=? AND a.quote_payload=?)"+(prepareRelease?"":" ON CONFLICT(request_id) DO NOTHING")).bind(input.requestId,eventId,record.id,record.revision,saved.payload,record.plan_json,record.snapshot_json,proposedPlan,proposedSnapshot,changesJSON,reviewDigest,context.actor.id,...args,input.requestId,saved.payload);
  if(prepareRelease){
   checkReviewedInputs(plan,result.plan);
   return {write,order_id:record.id,order_revision:record.revision,review_digest:reviewDigest,quote_payload:saved.payload};
  }
  const resultWrite=await write.run();
  if(!resultWrite.meta?.changes)conflict();
 }
 return {reference:record.po_number,revision:record.revision,changes,originalTotal:before.totals?.gross??null,proposedTotal:result.snapshot.totals?.gross??null,reviewDigest,proposalSaved:save,readOnly:true,notice:save?"Reviewed proposal saved. Existing order, Finance and supplier notifications remain unchanged.":"Indicative recalculation using current masters. Review supplier routes and warehouse allocations before release; no order or Finance change has been made."};
}

export async function mixerPOReviewDigest({requestId,eventId,record,quotePayload,proposedPlan,proposedSnapshot,changesJSON}){
 return sha256Hex(JSON.stringify([requestId,eventId,record.id,record.revision,record.plan_json,record.snapshot_json,quotePayload,proposedPlan,proposedSnapshot,changesJSON]));
}

export async function releaseLinkedMixerAmendment(env,context,quote,session,calculateSnapshot){
 const db=env.DB,{eventId,event,planning,current,masterRevision,actor,input}=context;
 const {guard,args}=await amendmentQuoteContext(db,context);
 const stored=await db.prepare("SELECT * FROM ops_mixer_po_proposal WHERE request_id=? AND event_id=?").bind(input.requestId,eventId).first();
 const p=stored|| (input.syncReviewedOrder===true?await previewLinkedMixerAmendment(env,context,quote,session,calculateSnapshot,{prepareRelease:true}):null);
 if(!p||p.quote_payload!==JSON.stringify(quote)||input.reviewDigest!==p.review_digest)conflict();
 // Recalculate from current masters and require the complete exact proposal,
 // including rates, purchase units, supplier allocations and saved inputs.
 if(stored){
  const preview=await previewLinkedMixerAmendment(env,context,quote,session,calculateSnapshot);
  if(preview.reviewDigest!==p.review_digest)conflict();
 }
 const approved=event.approvedDrinksPackages,prior=approved.mixerActivation||null;
 if(approved.alcoholService||approved.draftRevision!==current.revision||approved.masterRevision!==masterRevision||!["Canned","Glass Btl"].includes(quote.next.format)||quote.next.grossPence<=0||quote.next.approvalRequired!==true||quote.previous.format!==(prior?.quote.format||"Regular")||quote.next.format===quote.previous.format)conflict();
 const link=await getPlanningEvent(db,eventId);
 if(!link||link.order?.id!==p.order_id||link.order.revision!==p.order_revision||link.order.stale||link.stateRevision!==planning.revision)conflict();
 const raw=JSON.parse(planning.payload).events.find(e=>e.id===eventId);
 // Never guess a new input stamp from enriched Planning display fields.
 if(!raw||await inputStamp(raw,link.venue)!==link.stamp)conflict();
 const activation={revision:(prior?.revision||0)+1,masterRevision,draftRevision:current.revision,quote:quote.next};
 const revised={...raw,approvedDrinksPackages:{...raw.approvedDrinksPackages,mixerActivation:activation}};
 const nextStamp=await inputStamp(revised,link.venue);
 const write=await db.prepare("INSERT INTO ops_mixer_linked_release(request_id,event_id,planning_revision,activation,prior_activation,finance_extra_id,prior_stamp,next_stamp,review_digest,approved_by) SELECT ?,?,?,?,?,?,?,?,?,? WHERE "+guard+" AND EXISTS(SELECT 1 FROM ops_mixer_po_proposal p JOIN ops_drinks_amendment_acceptance a ON a.request_id=p.request_id AND a.quote_payload=p.quote_payload WHERE p.request_id=? AND p.event_id=? AND p.review_digest=?) ON CONFLICT(request_id) DO NOTHING").bind(input.requestId,eventId,planning.revision,JSON.stringify(activation),prior?JSON.stringify(prior):null,prior?null:crypto.randomUUID(),link.stamp,nextStamp,p.review_digest,actor.id,...args,input.requestId,eventId,p.review_digest);
 await commitReviewedMixerRelease(db,stored?null:p.write,write);
 return {status:"Released · linked PO revised; supplier reissue pending",orderRevision:p.order_revision+1,mixerActivated:true};
}
