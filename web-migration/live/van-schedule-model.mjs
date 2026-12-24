import {projectSharedTimings,clockMinutes} from "./event-timing-model.mjs";
import {planVanDeparture,eligibleVanDrivers} from "./van-schedule-rules.mjs";
const fmt=new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/London",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"});
const validDate=v=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+"T12:00:00Z"))&&new Date(v+"T12:00:00Z").toISOString().slice(0,10)===v;
// Explicitly reject nonexistent or ambiguous London local times on clock-change days.
export function londonEpoch(date,clock,day=0){
 if(!validDate(date)||clockMinutes(clock)===null||!Number.isInteger(day)||day< -1||day>1)return null;
 const d=new Date(date+"T00:00:00Z");d.setUTCDate(d.getUTCDate()+day);
 const expected=d.toISOString().slice(0,10)+" "+clock,utc=Date.parse(d.toISOString().slice(0,10)+"T"+clock+":00Z");
 const matches=[utc-3600000,utc].filter(t=>fmt.format(t)===expected);
 return matches.length===1?matches[0]:null;
}
export function vanEventBasis(event,sheet,plan,venue,profiles,teams){
 const shared=projectSharedTimings(event,sheet||{}),access=clockMinutes(shared.accessTime),active=(event.sessions||[]).filter(s=>Number(s.pax)>0);
 const meals=shared.sessions.filter(s=>active.some(m=>m.name===s.session));
 const starts=meals.map(m=>({session:m.session,clock:m.candidate?.start||"",at:access===null?null:londonEpoch(event.date,m.candidate?.start||"",clockMinutes(m.candidate?.start)<access?1:0)}));
 // Require every active meal's opening to be known before calling any one the first.
 const first=starts.length===active.length&&starts.length&&starts.every(x=>x.at!==null)?starts.slice().sort((a,b)=>a.at-b.at)[0]:null;
 const rows=plan?.rows||[],chefRows=rows.filter(r=>r.role==="Chef"&&r.quantity>0),porterRows=rows.filter(r=>r.role==="Kitchen Porter"&&r.quantity>0),chefIds=chefRows.map(r=>r.chefId).filter(Boolean);
 const chefs=chefRows.map(r=>profiles.find(p=>p.id===r.chefId)?.name||r.name||"Unassigned Chef");
 const porters=porterRows.map(r=>({name:profiles.find(p=>p.id===r.porterId)?.name||teams.find(t=>t.id===r.agencyId)?.name||r.name||"Unassigned Porter",quantity:r.quantity,shift:r.shift||""}));
 const drivers=eligibleVanDrivers(profiles,chefIds).map(p=>({id:p.id,name:p.name,role:p.role,assignedChef:chefIds.includes(p.id)}));
 const address=String(venue?.address||"");
 const agreed=chefRows.find(r=>r.travelAgreed===true)?.chefId;
 const basis={...(agreed?{agreedDriverId:agreed}:{}),date:event.date,venueId:event.venueId,address,accessTime:shared.accessTime,accessAt:londonEpoch(event.date,shared.accessTime),firstMeal:first?.session||"",firstMealAt:first?.at??null,chefIds,chefs,porters};
 return {...basis,drivers,fingerprint:JSON.stringify(basis)};
}
export function cleanVanInput(input,basis,previous=null){
 if(!input||typeof input!=="object")throw Error("INVALID_VAN_SCHEDULE");
 const clean=(v,max)=>{if(typeof v!=="string"||v.length>max||/[\x00-\x1f]/.test(v))throw Error("INVALID_VAN_INPUT");return v.trim();};
 const driverId=clean(input.driverId??"",64);
 if(basis.agreedDriverId&&driverId!==basis.agreedDriverId)throw Error("CHECK_KITCHEN_TRAVEL_AGREEMENT");
 if(driverId&&!basis.drivers.some(d=>d.id===driverId)&&(basis.agreedDriverId||driverId!==previous?.driverId))throw Error("DRIVER_NOT_ELIGIBLE");
 const travelMinutes=input.travelMinutes??null;
 if(travelMinutes!==null&&(!Number.isInteger(travelMinutes)||travelMinutes<0||travelMinutes>1440))throw Error("INVALID_TRAVEL_MINUTES");
 const departureDate=clean(input.departureDate??"",10),departureTime=clean(input.departureTime??"",5);
 let overrideAt=null;
 if(departureDate||departureTime){
  if(!validDate(departureDate)||!departureTime)throw Error("INVALID_MANUAL_DEPARTURE");
  const distance=(Date.parse(departureDate+"T00:00:00Z")-Date.parse(basis.date+"T00:00:00Z"))/86400000;
  if(!Number.isInteger(distance)||Math.abs(distance)>1||(overrideAt=londonEpoch(departureDate,departureTime))===null)throw Error("INVALID_MANUAL_DEPARTURE");
 }
 return {driverId,...(basis.agreedDriverId?{fromKitchen:true}:{}),travelMinutes,departureDate,departureTime,chefOverride:clean(input.chefOverride??"",300),porterOverride:clean(input.porterOverride??"",300),basisFingerprint:basis.fingerprint};
}
export function vanScheduleProjection(basis,record){
 const overrideAt=record?.departureDate&&record?.departureTime?londonEpoch(record.departureDate,record.departureTime):null;
 const calculation=planVanDeparture({accessAt:basis.accessAt,firstMealAt:basis.firstMealAt,travelSeconds:record?.travelMinutes==null?null:record.travelMinutes*60,overrideAt});
 const effectiveDriverId=basis.agreedDriverId||(record?.fromKitchen?"":record?.driverId||"");
 return {effectiveDriverId,calculation,stale:!!record&&record.basisFingerprint!==basis.fingerprint,driverReview:!!effectiveDriverId&&!basis.drivers.some(d=>d.id===effectiveDriverId)};
}
