import {commercialQuoteTerms,commercialScopeMatchesPlan} from "./drinks-commercial-quote.mjs";
import {assertSharedSoftTransition} from "./drinks-shared-soft-scope.mjs";
import {buildCommercialPayload} from "./drinks-commercial-service.mjs";
import {authorizeDrinksDiscountChange} from "./drinks-package-commercial.mjs";

export function prepareCommercialDraft({event,scopes,inputs,records,legacyExtras,actor,planningRevision,draftRevision}){
 if(actor?.role!=="Planner"||!actor.id)throw Error("ROLE_FORBIDDEN");
 if(!Array.isArray(inputs)||inputs.length!==scopes.length)throw Error("DRINKS_CLASSIFICATION_REQUIRED");
 const matches=(x,s)=>x.type===s.type&&x.slot===s.slot;
 const rows=scopes.map(scope=>{
  assertSharedSoftTransition(scope,records);
  const found=inputs.filter(x=>x&&matches(x,scope));
  if(found.length!==1)throw Error("DRINKS_CLASSIFICATION_REQUIRED");
  const input=found[0],old=records.find(x=>x.scope_type===scope.type&&x.scope_slot===scope.slot);
  if(input.expectedCommercialRevision!==(old?.revision||0))throw Error("DRINKS_COMMERCIAL_REVISION_CONFLICT");
  if(old?.status==="Cancelled")throw Error("DRINKS_CANCELLED_SCOPE_REVIEW_REQUIRED");
  const prior=old?{...JSON.parse(old.payload),packageId:old.package_id,status:old.status}:null;
  if(prior&&prior.projectionVersion!==1)throw Error("LEGACY_COMMERCIAL_REVIEW_REQUIRED");
  const historic=event.approvedDrinksPackages?.scopes?.find(x=>commercialScopeMatchesPlan(scope,x));
  if(!old&&historic&&historic.packageId!==scope.packageId&&input.classification==="add-on")throw Error("DRINKS_UPGRADE_BASELINE_REVIEW_REQUIRED");
  const terms=commercialQuoteTerms(scope,input,prior);
  if(!old&&(terms.classification==="add-on"||terms.wine?.classification==="add-on")&&legacyExtras.length)throw Error("DRINKS_EXISTING_FINANCE_EXTRA_REVIEW_REQUIRED");
  authorizeDrinksDiscountChange(actor.role,prior?.terms,terms,{plannerAuthorised:actor.plannerDiscountAuthorised===true});
  const reason=input.overrideReason||"";
  if(typeof reason!=="string"||reason.length>500||/[\x00-\x1f]/.test(reason))throw Error("INVALID_DRINKS_COMMERCIAL_INPUT");
  const discountKey=d=>d==null?"none":JSON.stringify([d.kind,d.value]);
  const changedDiscount=discountKey(prior?.terms?.discount)!==discountKey(terms.discount)||discountKey(prior?.terms?.wine?.discount)!==discountKey(terms.wine?.discount);
  if(changedDiscount&&!reason.trim())throw Error("DRINKS_DISCOUNT_REASON_REQUIRED");
  const payload=buildCommercialPayload(terms,{package:scope.name,wine:"Wine table service · "+scope.name},prior?.financeIds||{package:crypto.randomUUID(),wine:crypto.randomUUID()},reason);
  payload.paxOverride=input.paxOverride??null;
  if(old?.status==="Confirmed"&&JSON.stringify(payload)!==old.payload&&!reason.trim())throw Error("DRINKS_AMENDMENT_REASON_REQUIRED");
  return {id:old?.id||crypto.randomUUID(),type:scope.type,slot:scope.slot,packageId:scope.packageId,expectedRevision:old?.revision||0,status:old?.status==="Confirmed"?"Confirmed":"Provisional",payload};
 });
 if(records.some(c=>c.status!=="Cancelled"&&!rows.some(s=>c.scope_type===s.type&&c.scope_slot===s.slot)))throw Error("DRINKS_COMMERCIAL_REMOVAL_REVIEW_REQUIRED");
 return {version:1,planningRevision,draftRevision,rows};
}
