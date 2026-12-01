// Link an existing accepted commercial extra to the effective approved package scope.
// A sale is never recreated by package approval; its Finance row remains authoritative.
export function linkDrinksExtra(event,plan,extra,link){
 const history=event.appliedDrinksExtras||[];
 const prior=event.approvedDrinksPackages?.scopes||[];
 const sameScope=(a,b)=>a.packageId===b.packageId&&a.type===b.type&&JSON.stringify([...a.sessions].sort())===JSON.stringify([...b.sessions].sort());
 // Preserve source references on unchanged scopes; block silent removal of a sold scope.
 const scopes=plan.scopes.map(s=>{const old=prior.find(p=>sameScope(p,s));return old?.extraSaleId?{...s,extraSaleId:old.extraSaleId,saleSource:"post-contract"}:s;});
 const removed=prior.filter(p=>p.extraSaleId&&!scopes.some(s=>sameScope(p,s)));
 if(!link){
  if(removed.length)throw Error("LINKED_PACKAGE_CHANGE_REQUIRES_EXTRA_REVIEW");
  return {plan:{...plan,scopes},history,application:null};
 }
 if(!extra||extra.event_id!==event.id||extra.id!==link.extraId||extra.revision!==link.extraRevision||extra.client_status!=="Accepted"||!["Drinks","Package Upgrade"].includes(extra.category)||extra.units!==1)throw Error("ACCEPTED_DRINKS_EXTRA_REQUIRED");
 if(history.some(h=>h.extraId===extra.id))throw Error("DRINKS_EXTRA_ALREADY_APPLIED");
 if(typeof link.packageId!=="string"||!Array.isArray(link.sessions)||!link.sessions.length||link.sessions.length>20||new Set(link.sessions).size!==link.sessions.length)throw Error("INVALID_DRINKS_EXTRA_SCOPE");
 const targets=scopes.filter(s=>s.packageId===link.packageId&&s.sessions.every(n=>link.sessions.includes(n)));
 const actual=[...new Set(targets.flatMap(s=>s.sessions))].sort();
 if(!targets.length||JSON.stringify(actual)!==JSON.stringify([...link.sessions].sort())||targets.some(s=>prior.some(p=>sameScope(p,s))))throw Error("DRINKS_EXTRA_MUST_LINK_CHANGED_PACKAGE");
 // A linked scope can be replaced only through a further accepted upgrade covering its sessions.
 if(removed.some(p=>p.sessions.some(n=>!actual.includes(n)))||removed.length&&extra.category!=="Package Upgrade")throw Error("LINKED_PACKAGE_CHANGE_REQUIRES_EXTRA_REVIEW");
 const application={extraId:extra.id,extraRevision:extra.revision,packageId:link.packageId,packageName:targets[0].name,sessions:actual,category:extra.category};
 return {plan:{...plan,scopes:scopes.map(s=>targets.includes(s)?{...s,extraSaleId:extra.id,saleSource:"post-contract"}:s)},history:[...history,application],application};
}
