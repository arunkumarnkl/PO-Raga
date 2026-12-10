// Van Schedule domain rules. UTC epoch milliseconds are required; the caller resolves Europe/London event dates and DST explicitly.
// No route estimates or rates are invented. This module does not mutate staffing or finance snapshots.
export function targetVanArrival({accessAt,firstMealAt,prepMinutes=180}){
  if(!Number.isInteger(prepMinutes)||prepMinutes<0||prepMinutes>1440)throw Error("INVALID_PREPARATION_ALLOWANCE");
  const valid=v=>Number.isSafeInteger(v)&&v>=0;
  if(!valid(accessAt))return {status:"missing_access",arrivalAt:null,preparationShortfallMinutes:null};
  if(!valid(firstMealAt))return {status:"missing_meal",arrivalAt:null,preparationShortfallMinutes:null};
  const arrivalAt=Math.max(accessAt,firstMealAt-prepMinutes*60000);
  return {status:arrivalAt>firstMealAt?"access_after_meal":"ready",arrivalAt,preparationShortfallMinutes:Math.max(0,Math.ceil((arrivalAt-(firstMealAt-prepMinutes*60000))/60000))};
}

export function planVanDeparture({accessAt,firstMealAt,travelSeconds,prepMinutes=180,trafficMinutes=15,roundMinutes=5,overrideAt=null}){
  if(!Number.isInteger(trafficMinutes)||trafficMinutes<0||trafficMinutes>1440||!Number.isInteger(roundMinutes)||roundMinutes<1||roundMinutes>60)throw Error("INVALID_TRANSPORT_SETTINGS");
  const target=targetVanArrival({accessAt,firstMealAt,prepMinutes});
  const validOverride=overrideAt===null||(Number.isSafeInteger(overrideAt)&&overrideAt>=0);
  if(!validOverride)throw Error("INVALID_DEPARTURE_OVERRIDE");
  const hasRoute=Number.isSafeInteger(travelSeconds)&&travelSeconds>=0&&travelSeconds<=86400;
  const suggestedAt=target.status==="ready"&&hasRoute?Math.floor((target.arrivalAt-travelSeconds*1000-trafficMinutes*60000)/(roundMinutes*60000))*roundMinutes*60000:null;
  const departureAt=overrideAt??suggestedAt;
  const expectedArrivalAt=departureAt!==null&&hasRoute?departureAt+travelSeconds*1000:null;
  return {...target,status:target.status==="ready"&&!hasRoute?"missing_route":target.status,suggestedAt,departureAt,expectedArrivalAt,override:overrideAt!==null,waitBeforeAccessMinutes:expectedArrivalAt!==null&&Number.isSafeInteger(accessAt)?Math.max(0,Math.ceil((accessAt-expectedArrivalAt)/60000)):null,lateForTarget:expectedArrivalAt!==null&&target.arrivalAt!==null&&expectedArrivalAt>target.arrivalAt};
}

export function eligibleVanDrivers(profiles,chefIds=[]){
 const ids=new Set(chefIds);
 return (profiles||[]).filter(p=>p&&typeof p.id==="string"&&p.id&&p.active!==false&&!p.agency&&!p.agencyId&&(p.role==="Driver"||p.role==="Chef"&&p.canDrive===true)).slice().sort((a,b)=>Number(ids.has(b.id))-Number(ids.has(a.id))||String(a.name||"").localeCompare(String(b.name||""))||a.id.localeCompare(b.id));
}

export function vanDriverCost({profile,chefIds=[],driverPayPence=null}){
 if(!profile||!eligibleVanDrivers([profile]).length)return {status:"invalid_driver",additionalPence:null,additionalHeadcount:0};
 if(profile.role==="Chef"){
  if(!chefIds.includes(profile.id))return {status:"chef_allocation_required",additionalPence:null,additionalHeadcount:0};
  const rate=profile.drivingAllowancePence;
  return {status:Number.isSafeInteger(rate)&&rate>=0?"ready":"allowance_review",additionalPence:Number.isSafeInteger(rate)&&rate>=0?rate:null,additionalHeadcount:0,kind:"chef_driving_allowance"};
 }
 return {status:Number.isSafeInteger(driverPayPence)&&driverPayPence>=0?"ready":"driver_rate_review",additionalPence:Number.isSafeInteger(driverPayPence)&&driverPayPence>=0?driverPayPence:null,additionalHeadcount:1,kind:"dedicated_driver"};
}
