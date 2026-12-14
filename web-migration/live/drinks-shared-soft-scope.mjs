// Canonical commercial identity for the shared soft drinks + mixers service.
// The service can cover both evening sessions, but its selling charge is once.
// This helper is isolated until the commercial quote, client projection and
// persisted PAX synchronisation can be integrated on the consolidated branch.
export const SHARED_SOFT_PACKAGE="soft-drinks-mixers";
export const SHARED_SOFT_SLOT="shared";
const evening=name=>name==="Reception"||name==="Dinner";
export function sharedSoftCommercialScope(selection,sessions){
 const choices=(selection?.soft||[]).filter(s=>evening(s.session)&&s.packageId===SHARED_SOFT_PACKAGE);
 if(!choices.length)return null;
 if(selection.alcohol)throw Error("SHARED_SOFT_ALCOHOL_SCOPE_CONFLICT");
 const active=sessions.filter(s=>evening(s.name)&&s.pax>0);
 if(!active.length||active.some(s=>!Number.isSafeInteger(s.pax)||s.pax>100000)||new Set(active.map(s=>s.name)).size!==active.length)throw Error("INVALID_DRINKS_COMMERCIAL_PAX");
 if(choices.length!==active.length||active.some(s=>choices.filter(x=>x.session===s.name&&x.mixersRequired===true).length!==1)||choices.some(x=>!active.some(s=>s.name===x.session)))throw Error("SHARED_SOFT_SCOPE_INCOMPLETE");
 return {type:"soft",slot:SHARED_SOFT_SLOT,packageId:SHARED_SOFT_PACKAGE,sessions:active.map(({name,pax})=>({name,pax})),pax:Math.max(...active.map(s=>s.pax)),paxReview:new Set(active.map(s=>s.pax)).size>1};
}
// Existing confirmed/split scopes require an explicit finance amendment.
// Never overwrite the historic Reception or Dinner commercial record.
export function assertSharedSoftTransition(scope,records=[]){
 if(!scope)return;
 if(records.some(r=>r.scope_type==="soft"&&evening(r.scope_slot)&&r.status!=="Cancelled"))throw Error("DRINKS_SHARED_SOFT_EXISTING_SCOPE_REVIEW_REQUIRED");
}
