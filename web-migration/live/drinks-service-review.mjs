import {amendmentQuoteContext} from "./drinks-amendment-quote.mjs";

const conflict=()=>{throw Error("DRINKS_AMENDMENT_REVISION_CONFLICT");};
const clean=(value,max)=>{
 if(typeof value!=="string"||!value.trim()||value.length>max||/[\x00-\x1f]/.test(value))throw Error("SERVICE_AMENDMENT_DETAIL_REQUIRED");
 return value.trim();
};
export function serviceProposal(kind,date,originalPence,input){
 if(!["Service","Cancellation","Rebooking"].includes(kind)||!Number.isSafeInteger(originalPence)||originalPence<0)conflict();
 const terms=clean(input.terms,1500),proposedPence=input.proposedPence;
 if(!Number.isSafeInteger(proposedPence)||proposedPence<0||proposedPence>1000000000)throw Error("INVALID_SERVICE_AMENDMENT_AMOUNT");
 const proposedDate=input.proposedDate||null;
 if(kind==="Rebooking"){
  if(typeof proposedDate!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(proposedDate)||!Number.isFinite(Date.parse(proposedDate))||new Date(proposedDate).toISOString().slice(0,10)!==proposedDate||proposedDate===date)throw Error("INVALID_SERVICE_REBOOKING_DATE");
 }else if(proposedDate!==null)throw Error("INVALID_SERVICE_REBOOKING_DATE");
 const scope=input.settlementScope;
 if(scope!==undefined&&!(scope==="cancel-all"&&kind==="Cancellation"&&proposedPence===0||scope==="discount-only"&&kind==="Service"&&proposedPence>0&&proposedPence<originalPence))throw Error("SERVICE_AMENDMENT_SCOPE_INVALID");
 return {version:1,...(scope?{settlementScope:scope}:{}),kind,date:date||null,proposedDate,terms,originalPence,proposedPence,deltaPence:proposedPence-originalPence};
}

export async function reviewServiceAmendment(db,context){
 const {input,eventId,event,actor}=context;
 const {request,guard,args}=await amendmentQuoteContext(db,context,true);
 let result;
 if(input.action==="service-proposal"){
  const rows=(await db.prepare("SELECT status,payload FROM ops_drinks_commercial WHERE event_id=? AND status<>'Cancelled'").bind(eventId).all()).results||[];
  const mixer=event.approvedDrinksPackages.mixerActivation;
  const charges=rows.map(r=>r.status==="Confirmed"?JSON.parse(r.payload).amounts?.grossPence:null);
  if(mixer)charges.push(mixer.quote?.grossPence);
  if(charges.some(n=>!Number.isSafeInteger(n)||n<0))conflict();
  const proposal=serviceProposal(request.kind,event.date,charges.reduce((a,b)=>a+b,0),input);
  result=await db.prepare("INSERT INTO ops_drinks_service_proposal(request_id,event_id,payload,proposed_by) SELECT ?,?,?,? WHERE "+guard+" ON CONFLICT(request_id) DO NOTHING").bind(request.id,eventId,JSON.stringify(proposal),actor.id,...args).run();
 }else if(input.action==="service-response"){
  if(!["Accepted","Declined"].includes(input.decision)||typeof input.proposal!=="string"||input.proposal.length>15000)conflict();
  const evidence=clean(input.evidence,500);
  result=await db.prepare("INSERT INTO ops_drinks_service_response(request_id,proposal,decision,evidence,recorded_by) SELECT p.request_id,p.payload,?,?,? FROM ops_drinks_service_proposal p WHERE p.request_id=? AND p.event_id=? AND p.payload=? AND "+guard+" ON CONFLICT(request_id) DO NOTHING").bind(input.decision,evidence,actor.id,request.id,eventId,input.proposal,...args).run();
 }else conflict();
 if(!result.meta?.changes)conflict();
 return {ok:true,released:false};
}
