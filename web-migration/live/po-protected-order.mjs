// A protected drinks order is tied to its approved service or premium format.
export const protectedPO=plan=>!!(plan?.packagePolicy?.alcoholService||plan?.packagePolicy?.premiumMixerUpgrade);
export const protectedEvent=event=>!!(event?.approvedDrinksPackages?.alcoholService||event?.approvedDrinksPackages?.mixerActivation);
const conflict=code=>{throw Object.assign(Error(code),{status:409});};
export function assertProtectedPOEdit(previous,input,next){
 if(!protectedPO(previous))return;
 if(!previous.planningEventId||input.planningEventId!==previous.planningEventId||!input.planningInputStamp||input.standalonePackageSelection)conflict("PROTECTED_PO_PLANNING_LINK_REQUIRED");
 if(next&&!protectedPO(next))conflict("PROTECTED_PO_AMENDMENT_REQUIRED");
 if(next&&(JSON.stringify(previous.packagePolicy.alcoholService||null)!==JSON.stringify(next.packagePolicy.alcoholService||null)||JSON.stringify(previous.packagePolicy.premiumMixerUpgrade||null)!==JSON.stringify(next.packagePolicy.premiumMixerUpgrade||null)))conflict("PROTECTED_PO_AMENDMENT_REQUIRED");
}
export function assertProtectedPlanningQuantities(plan,event){
 if(!protectedEvent(event))return;
 for(const name of ["Breakfast","Lunch","Dinner"]){
  const pax=Number(event.sessions?.find(s=>s.name===name)?.pax||0);
  if(Number(plan.guests?.[name]||0)!==pax)conflict("PROTECTED_PO_PAX_CHANGED");
 }
}
export function assertProtectedProcurementSnapshot(plan,snapshot){
 if(!protectedPO(plan))return;
 if(plan.packagePolicy.alcoholService){
  if(!Array.isArray(snapshot.excludedSupplyProductIds)||!Array.isArray(snapshot.externalAlcoholRequirements))conflict("PROTECTED_PO_SNAPSHOT_REVIEW_REQUIRED");
  const excluded=new Set([...snapshot.excludedSupplyProductIds,...snapshot.externalAlcoholRequirements.map(r=>r.productId)].map(String));
  if(snapshot.order.some(row=>excluded.has(String(row.id)))||snapshot.unassignedAlcoholRequirements?.length)conflict("PROTECTED_PO_SUPPLY_REVIEW_REQUIRED");
 }
}
export function assertProtectedSavedOrder(plan,snapshot,link,orderId){
 if(!protectedPO(plan)&&!protectedEvent(link?.event))return;
 if(!protectedPO(plan)||!plan.planningEventId||!plan.planningInputStamp||link?.event?.id!==plan.planningEventId||link.order?.id!==orderId||link.order.stale||link.stamp!==plan.planningInputStamp)conflict("PROTECTED_PO_PLANNING_REVIEW_REQUIRED");
 const approved=link.event.approvedDrinksPackages;
 if(!approved||JSON.stringify(plan.packagePolicy.alcoholService||null)!==JSON.stringify(approved.alcoholService||null)||JSON.stringify(plan.packagePolicy.premiumMixerUpgrade||null)!==JSON.stringify(approved.mixerActivation?.quote||null))conflict("PROTECTED_PO_AMENDMENT_REQUIRED");
 assertProtectedPlanningQuantities(plan,link.event);
 assertProtectedProcurementSnapshot(plan,snapshot);
}

// Explicit amendment approval authorises an operational revision only.
// Commercial configuration changes still require a separate accepted quote.
export function protectedPOAmendment(previous,input,{revision,actor,kind="order",at=0}={}){
 if(!protectedPO(previous))return null;
 const reason=typeof input?.amendmentReason==="string"?input.amendmentReason.trim():"";
 if(input?.confirmAmendment!==true||!reason||reason.length>500||/[\x00-\x1f]/.test(reason))conflict("PROTECTED_PO_AMENDMENT_REASON_REQUIRED");
 if(!Number.isSafeInteger(revision)||revision<1||!actor||!["order","routing"].includes(kind))conflict("PROTECTED_PO_AMENDMENT_REVIEW_REQUIRED");
 return {version:1,previousRevision:revision,reason,actor,kind,recordedAt:at};
}
export function assertProtectedArchive(plan){
 if(protectedPO(plan))conflict("PROTECTED_PO_CANCELLATION_REVIEW_REQUIRED");
}
