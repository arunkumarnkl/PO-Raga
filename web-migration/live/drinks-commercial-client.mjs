import {sharedSoftCommercialScope,assertSharedSoftTransition} from "./drinks-shared-soft-scope.mjs";

export function projectCommercialQuoteRow(c){
 const p=JSON.parse(c.payload);
 const line=(x,label)=>x?{label,classification:x.classification,pax:x.pax,ratePence:x.ratePence,discountPence:x.discountPence,netPence:x.netPence,vatPence:x.vatPence,grossPence:x.grossPence}:null;
 return {id:c.id,revision:c.revision,status:c.status,package:line(p.amounts.package,p.labels.package),wine:line(p.amounts.wine,p.labels.wine),grossPence:p.amounts.grossPence};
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
  if(c.scope_type==="soft"&&c.scope_slot==="shared"){
   let shared;try{shared=sharedSoftCommercialScope(saved.selection,event.sessions);assertSharedSoftTransition(shared,records);}catch{throw Error("DRINKS_COMMERCIAL_STALE_CONTEXT");}
   if(!shared||shared.packageId!==c.package_id)throw Error("DRINKS_COMMERCIAL_STALE_CONTEXT");
   sessions=shared.sessions;
  }else sessions=event.sessions.filter(s=>c.scope_type==="alcohol"?["Reception","Dinner"].includes(s.name):s.name===c.scope_slot);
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
