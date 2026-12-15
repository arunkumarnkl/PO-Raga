import {readDrinksReceivables} from "./drinks-commercial-payments.mjs";
import {readMixerReceivables} from "./drinks-mixer-payments.mjs";
import {eventPortalSettings,normalizePortalPermissions} from "./client-portal-model.mjs";

// A payment view is not acceptance evidence. Share only the explicitly released
// charges, and do not disclose IDs, bank references, Finance actors or costs.
export function clientPaymentProjection(rows,scope){
 if(!Array.isArray(scope)||!scope.length)return [];
 const money=n=>Number.isSafeInteger(n)&&n>=0;
 return rows.flatMap(r=>{
  const allowed=scope.find(s=>s.id===r.id&&s.name===r.packageName&&s.originalGrossPence===(r.originalGrossPence??r.grossPence));
  if(!allowed||r.status!=="Confirmed"||r.syncStatus!=="Current"||r.revision!==allowed.revision&&!(allowed.provisional===true&&r.revision===allowed.revision+1))return [];
  const amounts=[r.grossPence,r.receivedPence,r.refundedPence,r.outstandingPence,r.overpaidPence,r.creditPence??0];
  if(!amounts.every(money))return [];
  return [{name:r.packageName,originalGrossPence:allowed.originalGrossPence,grossPence:r.grossPence,receivedPence:r.receivedPence,refundedPence:r.refundedPence,creditPence:r.creditPence??0,outstandingPence:r.outstandingPence,overpaidPence:r.overpaidPence,status:r.paymentStatus}];
 });
}
export async function buildClientPaymentScope(db,eventId,drinks){
 if(!drinks?.commercialQuote)return [];
 const allowed=drinks.commercialQuote.rows;
 const rows=[...await readDrinksReceivables(db,[eventId]),...await readMixerReceivables(db,[eventId])];
 return rows.filter(r=>r.syncStatus==="Current"&&r.grossPence>0&&(r.status==="Confirmed"||r.status==="Provisional")&&(r.kind==="mixer"||allowed.some(q=>q.id===r.id&&q.revision===r.revision&&q.grossPence===r.grossPence))).map(r=>({id:r.id,name:r.packageName,revision:r.revision,originalGrossPence:r.originalGrossPence??r.grossPence,provisional:r.status==="Provisional"}));
}
export async function readClientPaymentSummary(db,eventId,label){
 if(label?.sharePortal!==true||!Array.isArray(label.paymentScope)||!label.paymentScope.length)return null;
 const original=normalizePortalPermissions(label.permissions);
 if(original.drinks==="hidden"||original.extras==="hidden")return null;
 const planning=await db.prepare("SELECT payload FROM weekly_planning_state WHERE singleton=1").first();
 const event=JSON.parse(planning?.payload||"{}").events?.find(e=>e.id===eventId);
 if(!event)return null;
 const current=eventPortalSettings(event).permissions;
 if(current.drinks==="hidden"||current.extras==="hidden")return null;
 const draft=await db.prepare("SELECT payload FROM ops_drinks_package_requests WHERE event_id=?").bind(eventId).first();
 if(!draft||JSON.parse(draft.payload).shareWithClient!==true)return null;
 const rows=clientPaymentProjection([...await readDrinksReceivables(db,[eventId]),...await readMixerReceivables(db,[eventId])],label.paymentScope);
 return rows.length?{rows}:null;
}
