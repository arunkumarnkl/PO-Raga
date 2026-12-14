// Commercial calculation primitives only. Not connected to API, database, or UI.
// All monetary inputs are integer pence; percentage inputs are basis points.
export function calculateDrinksCharge(input){
 const invalid=()=>{throw Error("INVALID_DRINKS_COMMERCIAL_INPUT")};
 const integer=(v,max)=>{if(!Number.isSafeInteger(v)||v<0||v>max)invalid();return v};
 const status=v=>{if(!["contract","add-on","complimentary"].includes(v))invalid();return v};
 const pax=integer(input.pax,100000),rate=integer(input.ratePence,1000000);
 const basis=input.vatBasis;if(!["inclusive","exclusive"].includes(basis))invalid();
 const vat=integer(input.vatBasisPoints,10000);
 const packageStatus=status(input.classification);
 const baseline=integer(input.upgradeBaselinePence??0,1000000);
 if(baseline>rate||baseline&&packageStatus!=="add-on")invalid();
 const discount=(subtotal,d)=>{
  if(d==null)return 0;
  if(d.kind==="percent")return Math.round(subtotal*integer(d.value,10000)/10000);
  if(d.kind==="fixed"){const p=integer(d.value,100000000000);if(p>subtotal)invalid();return p;}
  return invalid();
 };
 const line=(classification,unitRate,d,linePax=pax)=>{
  const subtotal=classification==="add-on"?linePax*unitRate:0;
  const discountPence=discount(subtotal,d);
  if(classification!=="add-on"&&discountPence)invalid();
  const amount=subtotal-discountPence;
  const vatPence=basis==="inclusive"?Math.round(amount*vat/(10000+vat)):Math.round(amount*vat/10000);
  const netPence=basis==="inclusive"?amount-vatPence:amount;
  return {classification,pax:linePax,ratePence:unitRate,subtotalPence:subtotal,discountPence,netPence,vatPence,grossPence:netPence+vatPence};
 };
 const pkg=line(packageStatus,rate-baseline,input.discount);
 const wine=input.wine==null?null:line(status(input.wine.classification),integer(input.wine.ratePence,1000000),input.wine.discount,integer(input.wine.pax??pax,100000));
 const total=key=>pkg[key]+(wine?.[key]??0);
 return {package:pkg,wine,netPence:total("netPence"),vatPence:total("vatPence"),grossPence:total("grossPence")};
}

export function authorizeDrinksDiscountChange(role,previous,next,{plannerAuthorised=false}={}){
 // The caller must supply the authenticated role and persisted previous values, never client claims.
 const key=d=>d==null?"none":JSON.stringify([d.kind,d.value]);
 if(key(previous?.discount)!==key(next?.discount)||key(previous?.wine?.discount)!==key(next?.wine?.discount)){
  if(!["Finance","OPM"].includes(role)&&!(role==="Planner"&&plannerAuthorised===true))throw Error("DRINKS_DISCOUNT_ROLE_FORBIDDEN");
 }
 return true;
}

export function drinksChargeScopeKey(eventId,type,sessions){
 if(typeof eventId!=="string"||!/^[a-z0-9-]{1,64}$/i.test(eventId)||!["alcohol","soft"].includes(type)||!Array.isArray(sessions)||!sessions.length||sessions.some(x=>typeof x!=="string"||!x.trim())||new Set(sessions).size!==sessions.length)throw Error("INVALID_DRINKS_CHARGE_SCOPE");
 return JSON.stringify([eventId,type,[...sessions].sort()]);
}
