import {amendmentQuoteContext} from "./drinks-amendment-quote.mjs";
import {eventSheetConflicts} from "./event-sheet-lifecycle.mjs";
import {getPlanningEvent,inputStamp} from "./weekly-planning.mjs";
import {assertProtectedSavedOrder} from "./po-protected-order.mjs";

const block=()=>{throw Error("SERVICE_APPLICATION_REVIEW_REQUIRED");};
export async function serviceApplications(db,eventId,requests){
 if(!requests.some(r=>r.serviceDecision==="Accepted"))return requests;
 const rows=(await db.prepare("SELECT a.request_id,a.next_event IS NOT NULL AS moved,s.kind AS settled FROM ops_drinks_service_application a LEFT JOIN ops_drinks_service_settlement s ON s.request_id=a.request_id WHERE a.event_id=?").bind(eventId).all()).results||[];
 return requests.map(r=>{
  const row=rows.find(v=>v.request_id===r.id);
  return row?{...r,applied:true,status:row.settled?(row.settled==="cancel-all"?"Drinks cancelled · unbilled charge reversed":"Price reduction applied"):row.moved?"Date updated · Finance and Planning review assigned":"Finance and Planning review assigned · changes pending"}:r;
 });
}
export async function applyServiceDecision(db,context){
 const {eventId,planning,event,input,actor}=context;
 const {request,guard,args}=await amendmentQuoteContext(db,context,true);
 const saved=await db.prepare("SELECT p.payload FROM ops_drinks_service_proposal p JOIN ops_drinks_service_response r ON r.request_id=p.request_id AND r.proposal=p.payload WHERE p.event_id=? AND p.request_id=? AND r.decision='Accepted'").bind(eventId,request.id).first();
 if(!saved||saved.payload!==input.proposal||typeof input.moveDate!=="boolean")block();
 const p=JSON.parse(saved.payload),orders=JSON.parse(request.basis).orders;
 let index=null,next=null,orderId=null,priorStamp=null,nextStamp=null;
 if(input.moveDate){
  if(p.kind!=="Rebooking"||p.date!==event.date||!p.proposedDate||p.deltaPence!==0||orders.length>1||!event.venueId)block();
  const data=JSON.parse(planning.payload),engine=globalThis.WeeklyPlanning;
  index=data.events.findIndex(e=>e.id===eventId);
  const plan=engine.planForDate(data.plans||[],p.proposedDate);
  if(index<0||!plan||eventSheetConflicts(data.events,{...event,date:p.proposedDate},{excludeId:eventId}).length)block();
  next={...data.events[index],date:p.proposedDate,planId:plan.id,readyRevision:0,readyStamp:""};
  engine.markChange(next,true);
  if(orders.length){
   if(!actor.editOrders)throw Error("ROLE_FORBIDDEN");
   const [expected]=orders,link=await getPlanningEvent(db,eventId);
   if(!link||link.order?.id!==expected.id||link.order.stale||link.order.status!=="Draft"||link.order.revision!==expected.revision||link.stateRevision!==planning.revision||link.stamp!==expected.input_stamp)block();
   const row=await db.prepare("SELECT plan_json,snapshot_json FROM po_orders WHERE id=? AND revision=?").bind(expected.id,expected.revision).first();
   if(!row)block();
   const fields=JSON.parse(row.plan_json),snapshot=JSON.parse(row.snapshot_json);
   if(fields.planningEventId!==eventId||fields.eventDate!==p.date||fields.deliveryDate&&fields.deliveryDate!==p.date||fields.mixerReissuePending||fields.standalonePackageSelection||!Array.isArray(snapshot.order)||snapshot.order.some(x=>x.supplierOffer))block();
   assertProtectedSavedOrder(fields,snapshot,link,expected.id);
   orderId=expected.id;priorStamp=link.stamp;nextStamp=await inputStamp(next,link.venue);
  }
 }
 const money=n=>"£"+(n/100).toFixed(2);
 const note=[p.kind,request.id,p.proposedDate?p.date+" → "+p.proposedDate+(next?" (date updated)":" (pending)"):"","Drinks gross "+money(p.originalPence)+" → "+money(p.proposedPence),"No ledger posting or supplier notice.",orders.length?"PO "+orders.map(o=>o.po_number+" rev "+o.revision).join(", "):"No linked drinks PO",p.terms].filter(Boolean).join(" · ");
 const result=await db.prepare("INSERT INTO ops_drinks_service_application(request_id,event_id,proposal,actor,planning_revision,task_note,event_index,next_event,order_id,prior_stamp,next_stamp) SELECT ?,?,?,?,?,?,?,?,?,?,? WHERE "+guard+" AND NOT EXISTS(SELECT 1 FROM ops_drinks_service_application WHERE request_id=?)").bind(request.id,eventId,saved.payload,actor.id,planning.revision,note.length>500?note.slice(0,464)+"… See full amendment in Drinks.":note,index,next?JSON.stringify(next):null,orderId,priorStamp,nextStamp,...args,request.id).run();
 if(!result.meta?.changes)throw Error("DRINKS_AMENDMENT_REVISION_CONFLICT");
 return {ok:true,moved:!!next,orderUpdated:!!orderId};
}
