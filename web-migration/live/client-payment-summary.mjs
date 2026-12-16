import {readMixerReceivables} from "./drinks-mixer-payments.mjs";
import {clientMixerQuote} from "./drinks-mixer-commercial.mjs";
import {readDrinksReceivables} from "./drinks-commercial-payments.mjs";
import {projectCommercialQuoteRow} from "./drinks-commercial-client.mjs";
import {sha256Hex} from "./auth.mjs";
import {eventPortalSettings,normalizePortalPermissions} from "./client-portal-model.mjs";

// Payment disclosure must match a released quote, not merely a charge total.
// A provisional quote can become visible only after its exact immutable
// acceptance and unchanged confirmation. Unquoted mixer charges stay private.
const digestPattern=/^[a-f0-9]{64}$/;
async function provedRows(db,eventId){
 const rows=await readDrinksReceivables(db,[eventId],{scopeProof:true});
 return Promise.all(rows.map(async r=>({...r,scopeDigest:await sha256Hex(r.scopeBasis.payload)})));
}
export function clientPaymentProjection(rows,scope){
 if(!Array.isArray(scope)||!scope.length)return [];
 const money=n=>Number.isSafeInteger(n)&&n>=0;
 return rows.flatMap(r=>{
  const allowed=scope.find(s=>s.id===r.id&&s.name===r.packageName&&s.originalGrossPence===r.grossPence&&digestPattern.test(s.digest||"")&&s.digest===r.scopeDigest);
  if(!allowed||r.kind==="mixer"||r.status!=="Confirmed"||r.syncStatus!=="Current")return [];
  if(allowed.provisional===true?(r.revision!==allowed.revision+1||r.scopeBasis?.acceptedPredecessor!==true):r.revision!==allowed.revision)return [];
  const amounts=[r.grossPence,r.receivedPence,r.refundedPence,r.outstandingPence,r.overpaidPence];
  if(!amounts.every(money))return [];
  return [{name:r.packageName,originalGrossPence:allowed.originalGrossPence,grossPence:r.grossPence,receivedPence:r.receivedPence,refundedPence:r.refundedPence,creditPence:0,outstandingPence:r.outstandingPence,overpaidPence:r.overpaidPence,status:r.paymentStatus}];
 });
}
export function paymentScopeFromQuote(rows,quote){
 if(!Array.isArray(quote?.rows))return [];
 return rows.filter(r=>r.kind!=="mixer"&&r.scopeBasis&&digestPattern.test(r.scopeDigest||"")&&r.syncStatus==="Current"&&r.grossPence>0&&(r.status==="Confirmed"||r.status==="Provisional")&&quote.rows.some(q=>JSON.stringify(q)===JSON.stringify(projectCommercialQuoteRow(r.scopeBasis)))).map(r=>({id:r.id,name:r.packageName,revision:r.revision,originalGrossPence:r.grossPence,provisional:r.status==="Provisional",digest:r.scopeDigest}));
}
// The public quote revision stays stable through acceptance. Bind the invitation
// to the exact expected activation, including the private recipe replacements.
function mixerDigest(eventId,{revision,draftRevision,masterRevision,quote}){
 return sha256Hex(JSON.stringify([eventId,revision,draftRevision,masterRevision,quote]));
}
export async function mixerPaymentScope(db,eventId,drinks){
 const released=drinks.mixerQuote,base=drinks.commercialQuote;
 if(!released)return null;
 const row=await db.prepare("SELECT finance_extra_id,revision,status,payload FROM ops_mixer_upgrade_draft WHERE event_id=?").bind(eventId).first();
 if(!row||!row.finance_extra_id||!base?.rows?.length)throw Error("MIXER_UPGRADE_QUOTE_CHANGED");
 const saved={...JSON.parse(row.payload),revision:row.revision,status:row.status};
 const view=clientMixerQuote(saved,saved.quote,base.draftRevision,base.masterRevision);
 if(!view||JSON.stringify(view)!==JSON.stringify(released))throw Error("MIXER_UPGRADE_QUOTE_CHANGED");
 const revision=view.revision+1;
 return {kind:"mixer",id:"mixer:"+row.finance_extra_id,revision,originalGrossPence:view.grossPence,
  digest:await mixerDigest(eventId,{...saved,revision})};
}
export async function clientMixerPaymentRows(db,eventId,scope,draftRevision){
 const entries=scope.filter(s=>s?.kind==="mixer");
 if(entries.length!==1||!digestPattern.test(entries[0].digest||""))return [];
 const [allowed]=entries,rows=await readMixerReceivables(db,[eventId],{scopeProof:true});
 if(rows.length!==1)return [];
 const [r]=rows;
 if(r.syncStatus!=="Current"||r.status!=="Confirmed"||r.id!==allowed.id||r.revision!==allowed.revision||
  r.activation.revision!==r.revision||r.activation.draftRevision!==draftRevision||
  r.originalGrossPence!==allowed.originalGrossPence||await mixerDigest(eventId,r.activation)!==allowed.digest)return [];
 const {originalGrossPence,grossPence,receivedPence,refundedPence,creditPence,outstandingPence,overpaidPence}=r;
 if(![originalGrossPence,grossPence,receivedPence,refundedPence,creditPence,outstandingPence,overpaidPence].every(n=>Number.isSafeInteger(n)&&n>=0)||
  originalGrossPence!==grossPence+creditPence||receivedPence<refundedPence)return [];
 return [{name:r.packageName,originalGrossPence,grossPence,receivedPence,refundedPence,creditPence,outstandingPence,overpaidPence,status:r.paymentStatus}];
}
export async function buildClientPaymentScope(db,eventId,drinks){
 if(!drinks?.commercialQuote)return [];
 const scope=paymentScopeFromQuote(await provedRows(db,eventId),drinks.commercialQuote);
 const mixer=await mixerPaymentScope(db,eventId,drinks);
 if(mixer)scope.push(mixer);
 return scope;
}
export async function readClientPaymentSummary(db,eventId,label){
 if(label?.sharePortal!==true||!Array.isArray(label.paymentScope)||!label.paymentScope.some(s=>digestPattern.test(s.digest||"")))return null;
 const original=normalizePortalPermissions(label.permissions);
 if(original.drinks==="hidden"||original.extras==="hidden")return null;
 const planning=await db.prepare("SELECT payload FROM weekly_planning_state WHERE singleton=1").first();
 const event=JSON.parse(planning?.payload||"{}").events?.find(e=>e.id===eventId);
 if(!event)return null;
 const current=eventPortalSettings(event).permissions;
 if(current.drinks==="hidden"||current.extras==="hidden")return null;
 const draft=await db.prepare("SELECT payload,revision FROM ops_drinks_package_requests WHERE event_id=?").bind(eventId).first();
 if(!draft||JSON.parse(draft.payload).shareWithClient!==true)return null;
 const rows=clientPaymentProjection(await provedRows(db,eventId),label.paymentScope.filter(s=>!s.kind));
 rows.push(...await clientMixerPaymentRows(db,eventId,label.paymentScope,draft.revision));
 return rows.length?{rows}:null;
}
