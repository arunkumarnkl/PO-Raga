import {amendmentQuoteContext} from "./drinks-amendment-quote.mjs";
import {prepareCommercialDiscountWrite} from "./drinks-commercial-discounts.mjs";
import {calculateDrinksCharge} from "./drinks-package-commercial.mjs";

const block=()=>{throw Error("DRINKS_SETTLEMENT_REVIEW_REQUIRED");};
export async function pendingDrinkSettlements(db,eventId,canCancelOrder=false){
 const rows=await db.prepare("SELECT a.request_id,a.proposal,q.basis FROM ops_drinks_service_application a JOIN ops_drinks_amendment_request q ON q.id=a.request_id AND q.event_id=a.event_id JOIN ops_drinks_service_response r ON r.request_id=a.request_id AND r.decision='Accepted' AND r.proposal=a.proposal LEFT JOIN ops_drinks_service_settlement s ON s.request_id=a.request_id WHERE a.event_id=? AND s.request_id IS NULL AND json_extract(a.proposal,'$.settlementScope') IN ('discount-only','cancel-all') ORDER BY a.created_at DESC LIMIT 20").bind(eventId).all();
 if(!rows.results?.length)return [];
 const charges=(await db.prepare("SELECT * FROM ops_drinks_reconciliation WHERE event_id=?").bind(eventId).all()).results||[];
 return Promise.all(rows.results.map(async r=>{
  const p=JSON.parse(r.proposal),basis=JSON.parse(r.basis);
  return {id:r.request_id,...p,reconciliation:await reconcile(db,eventId,p,basis,charges,canCancelOrder)};
 }));
}

async function reconcile(db,eventId,p,basis,charges,canCancelOrder){
 const [c]=charges,[order]=basis.orders;
 if(charges.length!==1||basis.commercial.length!==1||c.id!==basis.commercial[0].id||c.revision!==basis.commercial[0].revision||
  c.status!=="Confirmed"||c.gross!==p.originalPence||c.refunded>c.received||basis.approved?.mixerActivation)
  return {hold:"Review the original charge and current package revisions."};
 const net=c.received-c.refunded;
 const review={received:c.received,refunded:c.refunded,orderId:order?.id||null,orderRevision:order?.revision||null};
 let invoice=null,credit=null,dispatches=[];
 let hold=c.other_payments?"Review payments outside this charge.":
  order&&(basis.orders.length!==1||p.settlementScope!=="cancel-all"||order.status!=="Draft"||!canCancelOrder)?"Linked order requires separate review.":"";
 if(!hold&&(c.billing!=="Unbilled"||c.invoice_review)){
  const docs=(await db.prepare("SELECT id,entry_type,reference,entry_date,amount_pence FROM ops_finance_ledger WHERE event_id=? AND entry_type IN ('Invoice','Credit') ORDER BY entry_type LIMIT 3").bind(eventId).all()).results||[];
  const [k,i]=docs;
  if(c.billing!=="Invoiced"||docs.length!==2||i.entry_type!=="Invoice"||k.entry_type!=="Credit"||
   !i.reference.trim()||!k.reference.trim()||i.reference.trim()===k.reference.trim()||k.entry_date<i.entry_date||
   i.amount_pence!==p.originalPence||k.amount_pence!==p.originalPence-p.proposedPence){
   hold="Review invoice and credit references and amounts. One matching invoice and credit are required.";
  }else{
   invoice=i;credit=k;
   review.documents=JSON.stringify([invoice,credit]);
  }
 }
 if(!hold&&order){
  const rows=(await db.prepare("SELECT dispatch_key,state,documented FROM ops_drinks_issued_dispatch WHERE order_id=? ORDER BY dispatch_key").bind(order.id).all()).results||[];
  const manual=await db.prepare("SELECT 1 FROM manual_whatsapp_status m,json_each(m.event_ids) j WHERE m.document_kind='drinks' AND j.value=? LIMIT 1").bind(order.id).first();
  if(manual||rows.length>50||rows.some(r=>r.state!=="submitted"||!r.documented))hold="Pending or undocumented supplier dispatch. Review the order before cancellation.";
  else for(const r of rows){
   const key=JSON.parse(r.dispatch_key);
   if(!Array.isArray(key)||key.length!==4||key[0]!==order.id||!Number.isSafeInteger(key[1])||key[1]<1||key[1]>order.revision||!key[2]||!key[3]){hold="Supplier dispatch cannot be identified.";break;}
   dispatches.push({key:r.dispatch_key,label:key[2]+" · supplier "+key[3]+" · revision "+key[1]});
  }
  if(dispatches.length)review.dispatchKeys=JSON.stringify(dispatches.map(d=>d.key));
 }
 return {review,hold,billing:c.billing,reference:order?.po_number,net,invoice,credit,dispatches,
  reduction:p.originalPence-p.proposedPence,outstanding:Math.max(0,p.proposedPence-net),overpayment:Math.max(0,net-p.proposedPence)};
}

// Find an exact fixed discount in the saved VAT basis. Some gross totals
// cannot be represented by an integer pre-tax amount and need manual review.
export function exactDiscount(terms,target){
 let low=0,high=terms.pax*terms.ratePence;
 if(!Number.isSafeInteger(high)||!Number.isSafeInteger(target)||target<=0)block();
 while(low<=high){
  const value=Math.floor((low+high)/2),discount={kind:"fixed",value};
  const gross=calculateDrinksCharge({...terms,discount}).grossPence;
  if(gross===target)return discount;
  if(gross>target)low=value+1;else high=value-1;
 }
 block();
}

export async function settleDrinks(db,eventId,input,actor){
 if(!actor?.id||!["Finance","OPM"].includes(actor.role)||input.confirm!==true||typeof input.requestId!=="string")block();
 const saved=await db.prepare("SELECT proposal FROM ops_drinks_service_application WHERE request_id=? AND event_id=?").bind(input.requestId,eventId).first();
 const p=JSON.parse(saved?.proposal||"null"),kind=p?.settlementScope;
 if(!p||input.scope!==kind||input.expectedPence!==p.proposedPence||input.originalPence!==p.originalPence||!(p.originalPence>0))block();
 const planning=await db.prepare("SELECT payload,revision FROM weekly_planning_state WHERE singleton=1").first();
 const state=JSON.parse(planning.payload),event=state.events.find(e=>e.id===eventId);
 const draft=await db.prepare("SELECT payload,revision FROM ops_drinks_package_requests WHERE event_id=?").bind(eventId).first();
 const old=JSON.parse(draft?.payload||"null"),approved=event?.approvedDrinksPackages;
 if(!approved||!old||approved.mixerActivation||approved.alcoholService||old.alcoholService||event.appliedDrinksExtras?.length||approved.draftRevision!==draft.revision||approved.masterRevision!==old.masterRevision||old.commercialWrite?.rows?.length!==1||approved.scopes?.length!==1)block();
 const {guard,args,request}=await amendmentQuoteContext(db,{eventId,event,planning,current:draft,masterRevision:old.masterRevision,actor:{...actor,authorised:true},input},true);
 if(request.kind!==p.kind)block();
 const basis=JSON.parse(request.basis);
 const charges=(await db.prepare("SELECT * FROM ops_drinks_reconciliation WHERE event_id=?").bind(eventId).all()).results||[];
 const {hold,review,invoice,credit,dispatches}=await reconcile(db,eventId,p,basis,charges,actor.canCancelOrder===true);
 if(hold?.startsWith("Pending or undocumented")||hold?.startsWith("Supplier dispatch"))throw Error("DRINKS_SETTLEMENT_ORDER_REVIEW");
 if(hold||!review)block();
 if(invoice&&(input.confirmCredit!==true||input.invoiceReference!==invoice.reference||input.creditReference!==credit.reference))block();
 const supplied=input.acknowledgements??[];
 if(!Array.isArray(supplied)||supplied.length!==dispatches.length)block();
 const acks=dispatches.map(({key},index)=>{
  const evidence=supplied[index];
  if(typeof evidence!=="string"||!evidence.trim()||evidence.length>250||/[\x00-\x1f]/.test(evidence))block();
  return {key,evidence:evidence.trim()};
 });
 if(input.review!==undefined||invoice||review.received||review.orderId){
  if(!input.review||Object.keys(input.review).length!==Object.keys(review).length||Object.keys(review).some(key=>input.review[key]!==review[key]))block();
 }
 if(review.orderId){
  const {getPlanningEvent}=await import("./weekly-planning.mjs");
  const link=await getPlanningEvent(db,eventId);
  if((acks.length?input.confirmSupplierCancellation!==true:input.confirmUnsent!==true)||!link||link.order?.id!==review.orderId||link.order.status!=="Draft"||
   link.order.stale||link.stateRevision!==planning.revision||link.order.revision!==review.orderRevision||link.stamp!==basis.orders[0].input_stamp)block();
  const po=await db.prepare("SELECT plan_json FROM po_orders WHERE id=? AND revision=?").bind(review.orderId,review.orderRevision).first();
  const plan=JSON.parse(po?.plan_json||"null");
  if(!plan||plan.planningEventId!==eventId||plan.planningInputStamp!==link.stamp||plan.mixerReissuePending||
   plan.packagePolicy?.alcoholService||plan.packagePolicy?.premiumMixerUpgrade||plan.standalonePackageSelection)block();
 }
 const records=(await db.prepare("SELECT * FROM ops_drinks_commercial WHERE event_id=?").bind(eventId).all()).results||[];
 const [row]=records,w=old.commercialWrite.rows[0];
 if(records.length!==1||row.id!==w.id||row.status!=="Confirmed"||row.classification!=="add-on"||row.package_id!==w.packageId||approved.scopes[0].packageId!==row.package_id||JSON.stringify(JSON.parse(row.payload))!==JSON.stringify(w.payload))block();
 const {terms,amounts}=w.payload;
 if(terms.wine||terms.upgradeBaselinePence||terms.classification!=="add-on"||amounts.grossPence!==p.originalPence||calculateDrinksCharge(terms).grossPence!==p.originalPence)block();
 let next;
 if(kind==="cancel-all"&&p.kind==="Cancellation"&&p.proposedPence===0){
  next={selection:{alcohol:null,soft:[],special:[]},customRecipes:[],priceOverrides:[],masterRevision:old.masterRevision,status:"Draft",shareWithClient:false,showPrices:false,cancelledRequest:request.id};
  delete event.approvedDrinksPackages;
  event.drinkPackages=Object.fromEntries(event.sessions.map(s=>[s.name,{base:"No drinks",alcohol:false}]));
  event.readyStamp="";event.readyRevision=0;
  if(event.dispatch==="Printed")event.dispatch="Needs reprint";
  if(event.dispatch==="Prepared")event.dispatch="Needs review";
  if(["Ready","Issued"].includes(event.po?.status))event.po.status="Needs review";
 }else if(kind==="discount-only"&&p.kind==="Service"&&p.proposedPence<p.originalPence){
  const discount=exactDiscount(terms,p.proposedPence);
  next=prepareCommercialDiscountWrite({draft,records,commercialId:row.id,expectedRevision:row.revision,discount,wineDiscount:null,reason:"Accepted amendment "+request.id,actor,planningRevision:planning.revision});
  next.shareWithClient=false;
  event.approvedDrinksPackages.draftRevision=draft.revision+1;
 }else block();
 next.settlementReview={received:review.received,refunded:review.refunded,orderId:review.orderId,orderRevision:review.orderRevision,requestId:request.id};
 next.settlementProof={invoice,credit,acks};
 const result=await db.prepare("INSERT INTO ops_drinks_service_settlement(request_id,event_id,kind,actor,commercial_id,draft_revision,planning_revision,next_draft,next_event) SELECT ?,?,?,?,?,?,?,?,? WHERE "+guard+" AND NOT EXISTS(SELECT 1 FROM ops_drinks_service_settlement WHERE request_id=?)").bind(request.id,eventId,kind,actor.id,row.id,draft.revision,planning.revision,JSON.stringify(next),JSON.stringify(event),...args,request.id).run();
 if(!result.meta?.changes)block();
}
