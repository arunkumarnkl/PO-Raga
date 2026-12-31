import {BAR_LOGISTICS_SLOT,barLogisticsSessions,dinnerCocktailTiming} from "./public/alcohol-staff-logistics.mjs";
import {sharedSoftCommercialScope,assertSharedSoftTransition} from "./drinks-shared-soft-scope.mjs";

export function projectCommercialQuoteRow(c){
 const p=JSON.parse(c.payload);
 const line=(x,label)=>x?{label,classification:x.classification,pax:x.pax,ratePence:x.ratePence,discountPence:x.discountPence,netPence:x.netPence,vatPence:x.vatPence,grossPence:x.grossPence}:null;
 return {id:c.id,revision:c.revision,status:c.status,...(p.terms.services?.mode==="event-wide"?{eventBar:true}:{}),package:line(p.amounts.package,p.labels.package),wine:line(p.amounts.wine,p.labels.wine),...(p.amounts.services?{services:p.amounts.services.lines.map(({label,scope,quantity,ratePence,netPence,vatPence,grossPence})=>({label,scope,quantity,ratePence,netPence,vatPence,grossPence})),serviceNote:p.amounts.services.settings.sessionNote}:{}),grossPence:p.amounts.grossPence};
}

// Client-facing quote is an allowlisted view: no internal actor, cost, or Finance IDs.
export async function clientCommercialQuote(db,eventId,draft){
 const saved=JSON.parse(draft.payload);
 if(!saved.commercialWrite)return null;
 const planning=await db.prepare("SELECT payload,revision FROM weekly_planning_state WHERE singleton=1").first();
 const event=JSON.parse(planning?.payload||"{}").events?.find(e=>e.id===eventId);
 if(!event)throw Error("DRINKS_COMMERCIAL_STALE_CONTEXT");
 const records=(await db.prepare("SELECT * FROM ops_drinks_commercial WHERE event_id=? ORDER BY scope_type,scope_slot").bind(eventId).all()).results||[];
 const rows=saved.commercialWrite.rows.map(w=>{
  const c=records.find(x=>x.id===w.id);
  if(!c||c.status==="Cancelled"||c.package_id!==w.packageId||JSON.stringify(JSON.parse(c.payload))!==JSON.stringify(w.payload))throw Error("DRINKS_COMMERCIAL_STALE_CONTEXT");
  const p=JSON.parse(c.payload);
  let sessions;
  if(c.scope_slot===BAR_LOGISTICS_SLOT){
   sessions=barLogisticsSessions(saved.selection,event.sessions,saved.alcoholService);
   if(p.terms.services?.mode!=="event-wide"||p.terms.services.cocktailMode==="dinner"&&JSON.stringify(p.terms.services.timing)!==JSON.stringify(dinnerCocktailTiming(event.calc||{})))throw Error("BAR_SERVICE_REVIEW_REQUIRED");
  }else if(c.scope_type==="soft"&&c.scope_slot==="shared"){
   let shared;try{shared=sharedSoftCommercialScope(saved.selection,event.sessions);assertSharedSoftTransition(shared,records);}catch{throw Error("DRINKS_COMMERCIAL_STALE_CONTEXT");}
   if(!shared||shared.packageId!==c.package_id)throw Error("DRINKS_COMMERCIAL_STALE_CONTEXT");
   sessions=shared.sessions;
  }else sessions=event.sessions.filter(s=>c.scope_type==="alcohol"?["Reception","Dinner"].includes(s.name):s.name===c.scope_slot);
  if(p.terms.services&&(p.terms.services.sessions.length!==sessions.length||p.terms.services.sessions.some(s=>!sessions.some(x=>x.name===s.name&&x.pax===s.pax))))throw Error("DRINKS_COMMERCIAL_STALE_CONTEXT");
   const pax=Math.max(...sessions.map(s=>s.pax));
  if(!sessions.length||p.terms.pax!==(p.paxOverride??pax)||p.terms.wine?.classification==="add-on"&&(sessions.find(s=>s.name==="Dinner")?.pax??pax)!==(p.terms.wine.pax??p.terms.pax))throw Error("DRINKS_COMMERCIAL_STALE_CONTEXT");
  return projectCommercialQuoteRow(c);
 });
 if(records.some(c=>c.status!=="Cancelled"&&!rows.some(r=>r.id===c.id)))throw Error("DRINKS_COMMERCIAL_STALE_CONTEXT");
 return {draftRevision:draft.revision,masterRevision:saved.masterRevision,planningRevision:planning.revision,rows,grossPence:rows.reduce((n,r)=>n+r.grossPence,0)};
}
export function commercialReceiptEvidence(model,decision,proposals){
 const q=model.drinks?.commercialQuote;
 if(!q||decision!=="accept"||proposals.drinks||proposals.guestCounts.length)return null;
 return {draftRevision:q.draftRevision,masterRevision:q.masterRevision,planningRevision:q.planningRevision,rows:q.rows.map(r=>({id:r.id,revision:r.revision})),grossPence:q.grossPence};
}

// Shared by the approval preflight and the conditional sheet write.
export const provisionalDrinksSQL="SELECT 1 FROM ops_drinks_commercial WHERE event_id=? AND status='Provisional' LIMIT 1";

export const drinksApprovalWhere=" WHERE NOT EXISTS(SELECT 1 FROM ops_drinks_package_requests WHERE event_id=? AND json_extract(payload,'$.classificationPending')=1) AND NOT EXISTS("+provisionalDrinksSQL+")";

// Only the staff receipt verifier may compare the accepted projection. The public
// portal must continue to reject invitations made stale by a Planner decision.
export async function receiptCommercialQuote(db,eventId,quote,{receiptId,accepted,approved}){
 if(!quote||!accepted||!approved||!quote.rows.some(r=>r.status==="Confirmed"&&accepted.rows.some(a=>a.id===r.id&&a.revision!==r.revision)))return quote;
 const stale=()=>{throw Error("CLIENT_PORTAL_ACCEPTANCE_STALE");};
 if(approved.draftRevision!==quote.draftRevision||approved.masterRevision!==quote.masterRevision||
    accepted.draftRevision!==quote.draftRevision||accepted.masterRevision!==quote.masterRevision||
    accepted.grossPence!==quote.grossPence||accepted.rows.length!==quote.rows.length)stale();
 // Require immutable evidence for this receipt and the single, status-only
 // Provisional -> Confirmed transition. Never disregard a price or scope edit.
 const rows=(await db.prepare(`SELECT c.id,c.revision FROM ops_drinks_commercial c
  JOIN ops_drinks_commercial_history h ON h.commercial_id=c.id AND h.revision=c.revision-1
  JOIN ops_drinks_commercial_acceptance a ON a.commercial_id=h.commercial_id AND a.accepted_revision=h.revision
  WHERE c.event_id=? AND c.status='Confirmed' AND h.status='Provisional'
    AND h.payload=c.payload AND h.package_id=c.package_id AND h.classification=c.classification
    AND a.evidence_ref=? AND a.recorded_by='client-portal'`).bind(eventId,receiptId).all()).results;
 return {...quote,rows:quote.rows.map((r,i)=>{
  const before=accepted.rows[i];
  if(r.id!==before.id||r.status!=="Confirmed")stale();
  if(r.revision===before.revision)return r;
  if(r.revision!==before.revision+1||!rows.some(x=>x.id===r.id&&x.revision===r.revision))stale();
  return {...r,status:"Provisional",revision:before.revision};
 })};
}
