import {staffingMinutes} from "./review22-domain.mjs";
export const KITCHEN_ROLES=Object.freeze(["Chef","Kitchen Porter"]);
const str=(x,n)=>typeof x==="string"&&x.length<=n&&!/[\x00-\x1f]/.test(x)?x.trim():null;
export function kitchenAgencyOptions(teams=[],previousRows=[]){
 const used=new Set(previousRows.filter(r=>r.role==="Kitchen Porter").map(r=>r.agencyId));
 return teams.filter(t=>Array.isArray(t.roles)&&t.roles.includes("Kitchen Porter")&&(t.active!==false||used.has(t.id))).map(t=>({id:t.id,name:t.name,roles:["Kitchen Porter"],...(t.active===false?{active:false}:{})}));
}
function independentKitchenProfiles(staffRecords,role,previousRows,key){
 const used=new Set(previousRows.filter(r=>r.role===role).map(r=>r[key]));
 return staffRecords.filter(r=>r.role===role&&!r.agencyId&&!r.agency&&typeof r.id==="string"&&r.id&&typeof r.name==="string"&&r.name.trim()&&(r.active!==false||used.has(r.id))).map(r=>({id:r.id,name:r.name,...(role==="Chef"&&r.canDrive===true?{canDrive:true}:{}),...(r.active===false?{active:false}:{})}));
}
export function chefProfiles(staffRecords=[],previousRows=[]){
 return independentKitchenProfiles(staffRecords,"Chef",previousRows,"chefId");
}
export function porterProfiles(staffRecords=[],previousRows=[]){
 return independentKitchenProfiles(staffRecords,"Kitchen Porter",previousRows,"porterId");
}
export function cleanKitchenStaffing(input,teams=[],staffRecords=[],previousRows=[]){
 if(!input||!Array.isArray(input.rows)||input.rows.length>100||!["draft","confirmed"].includes(input.status))throw Error("INVALID_KITCHEN_STAFFING");
 const ids=new Set(),assignedChefs=new Set(),assignedPorters=new Set(),profiles=chefProfiles(staffRecords,previousRows),porters=porterProfiles(staffRecords,previousRows);
 if(input.rows.filter(r=>r?.travelAgreed===true).length>1)throw Error("MULTIPLE_AGREED_DRIVERS");
 const rows=input.rows.map(r=>{
  if(r.travelAgreed===true&&r.role!=="Chef")throw Error("DRIVER_NOT_ELIGIBLE");
  const id=str(r.id,64),role=r.role,agencyId=str(r.agencyId??"",64),name=str(r.name??"",90);
  if(!id||ids.has(id)||!KITCHEN_ROLES.includes(role)||agencyId===null||name===null||agencyId&&!teams.some(t=>t.id===agencyId&&Array.isArray(t.roles)&&t.roles.includes(role))||!Number.isSafeInteger(r.quantity)||r.quantity<1||r.quantity>1000)throw Error("INVALID_KITCHEN_STAFFING_ROW");
  ids.add(id);
  const previous=previousRows.find(x=>x.id===id&&x.role===role);
  if(agencyId&&teams.some(t=>t.id===agencyId&&t.active===false)&&previous?.agencyId!==agencyId)throw Error("INACTIVE_PORTER_AGENCY");
  const link=r.financeExtraId?{financeExtraId:str(r.financeExtraId,64),financeExtraRevision:r.financeExtraRevision}:{};
  if(r.financeExtraId&&(!link.financeExtraId||!Number.isSafeInteger(link.financeExtraRevision)||link.financeExtraRevision<1))throw Error("INVALID_FINANCE_STAFF_LINK");
  const start=r.start??"",finish=r.finish??"";
  if(![start,finish].every(t=>typeof t==="string"&&(!t||/^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(t))))throw Error("INVALID_TIME");
  // Chef payment follows the existing Event Manager Single/Double shift model.
  // Timings, if retained from an older draft, are not used for pay or labour hours.
  if(role==="Chef"){
   const shift=r.shift??"";
   if(!["","Single","Double"].includes(shift)||input.status==="confirmed"&&!shift)throw Error("CHEF_PAY_SHIFT_REQUIRED");
   const chefId=str(r.chefId??"",64),matches=profiles.filter(p=>p.id===chefId);
   if(agencyId||r.quantity!==1||chefId===null||chefId&&matches.length!==1||input.status==="confirmed"&&!chefId)throw Error("NAMED_CHEF_REQUIRED");
   if(matches[0]?.active===false&&previous?.chefId!==chefId)throw Error("INACTIVE_CHEF_PROFILE");
   if(chefId&&assignedChefs.has(chefId))throw Error("DUPLICATE_CHEF_ASSIGNMENT");
   if(r.travelAgreed===true&&(!matches[0]?.canDrive||matches[0].active===false))throw Error("DRIVER_NOT_ELIGIBLE");
   if(chefId)assignedChefs.add(chefId);
   return {id,...link,department:"kitchen",role,quantity:1,agencyId:"",chefId,...(r.travelAgreed===true?{travelAgreed:true}:{}),name:matches[0]?.name||"",shift,payBasis:"shift",start,finish,plannedMinutes:null};
  }
  const old=previousRows.find(x=>x.id===id&&x.role==="Kitchen Porter"&&x.payBasis==="hourly");
  if(r.payBasis==="hourly"){
   if(!old||JSON.stringify(r)!==JSON.stringify(old))throw Error("PORTER_LEGACY_CONVERSION_REQUIRED");
   return old;
  }
  const shift=r.shift??"",porterId=str(r.porterId??"",64),matches=porters.filter(p=>p.id===porterId);
  if(porterId===null||agencyId&&porterId||porterId&&(r.quantity!==1||matches.length!==1))throw Error("INVALID_NAMED_PORTER");
  if(matches[0]?.active===false&&previous?.porterId!==porterId)throw Error("INACTIVE_PORTER_PROFILE");
  if(porterId&&assignedPorters.has(porterId))throw Error("DUPLICATE_PORTER_ASSIGNMENT");
  if(porterId)assignedPorters.add(porterId);
  if(!["","Single","Double"].includes(shift)||input.status==="confirmed"&&(!shift||!agencyId&&!porterId))throw Error("PORTER_AGENCY_OR_PROFILE_SHIFT_REQUIRED");
  // Named independent Porters use one profile; agency workers remain anonymous grouped quantities.
  return {id,...link,department:"kitchen",role,quantity:r.quantity,agencyId,...(porterId?{porterId}:{}),name:matches[0]?.name||"",shift,payBasis:"shift",start:"",finish:"",plannedMinutes:null};
 });
 return {rows,status:input.status};
}
export function legacyKitchenStaffing(event){
 const s=event.staffing||{},counts=s.counts||{},agencies=s.roleAgencies||{},assignments=s.assignments||{};
 return {counts:Object.fromEntries(KITCHEN_ROLES.map(k=>[k,Number(counts[k]||0)])),
  roleAgencies:Object.fromEntries(KITCHEN_ROLES.map(k=>[k,agencies[k]||""])),
  assignments:Object.fromEntries(KITCHEN_ROLES.map(k=>[k,assignments[k]||""])),
  chefAssignments:(s.chefAssignments||[]).map(r=>({name:r.name||"",agencyId:r.agencyId||"",count:r.count||0,shift:r.shift||""})),
  porterShifts:(event.specialShifts||[]).filter(r=>r.role==="Kitchen Porter").map(r=>({count:r.count||0,start:r.start||"",end:r.end||"",breakMinutes:r.breakMinutes||0,agencyId:r.agencyId||""}))};
}
export function hasLegacyKitchenStaffing(legacy){
 return Object.values(legacy.counts).some(n=>n>0)||legacy.chefAssignments.length>0||legacy.porterShifts.length>0;
}
// Finance sees the original operations record without kitchen rows. Legacy kitchen
// stays a separate review source until reconciled; never add the two kitchen sources.
// Chef rates belong exclusively to an independent named profile.
export function chefShiftCost(row,teams=[],staffRecords=[]){
 const shift=["Single","Double"].includes(row.shift)?row.shift:null;
 const named=staffRecords.filter(r=>r.role==="Chef"&&!r.agencyId&&!r.agency&&row.chefId&&r.id===row.chefId);
 const raw=!shift||row.agencyId||row.quantity!==1||named.length!==1?null:named[0][shift==="Single"?"singleShiftRate":"doubleShiftRate"];
 // Missing legacy rates may be stored as zero. Flag for review, never substitute agency rates.
 const value=Number(raw),ratePence=raw==null||raw===""||!Number.isFinite(value)||value<=0?null:Math.round(value*100);
 return {payBasis:"shift",shift,plannedMinutes:null,ratePence,totalPence:Number.isSafeInteger(ratePence)?ratePence:null,chefName:named.length===1?named[0].name:row.name||"",profileReviewRequired:!!row.agencyId||row.quantity!==1||named.length!==1};
}
export function porterShiftProfile(row,teams=[],staffRecords=[]){
 if(row.agencyId){const matches=teams.filter(t=>t.id===row.agencyId&&t.roles?.includes("Kitchen Porter"));return matches.length===1?{name:matches[0].name,singleShiftRate:matches[0].porterSingleShiftRate,doubleShiftRate:matches[0].porterDoubleShiftRate}:null;}
 const matches=staffRecords.filter(p=>p.id===row.porterId&&p.role==="Kitchen Porter"&&!p.agency&&!p.agencyId);
 return matches.length===1?matches[0]:null;
}
export function financeStaffingProjection(event,kitchenPlan,teams=[],staffRecords=[],people=[]){
 const s=event.staffing||{},withoutKitchen=obj=>Object.fromEntries(Object.entries(obj||{}).filter(([k])=>!KITCHEN_ROLES.includes(k)));
 const legacy=legacyKitchenStaffing(event);
 return {plannerPay:plannerShiftPay(event,staffRecords,people),operations:{staffing:{...s,counts:withoutKitchen(s.counts),assignments:withoutKitchen(s.assignments),roleAgencies:withoutKitchen(s.roleAgencies),chefAssignments:[]},
  waiterShifts:event.waiterShifts||[],barShifts:event.barShifts||[],specialShifts:(event.specialShifts||[]).filter(r=>!KITCHEN_ROLES.includes(r.role))},
  kitchen:kitchenPlan?{...kitchenPlan,rows:(kitchenPlan.rows||[]).map(r=>r.role==="Chef"?{...r,...chefShiftCost(r,teams,staffRecords)}:r)}:null,legacyKitchen:legacy,legacyReviewRequired:hasLegacyKitchenStaffing(legacy)&&!kitchenPlan?.legacyAcknowledged};
}

// The legacy planning workbook is no longer an editable Kitchen staffing source.
export function preserveLegacyKitchenStaffing(input,old){
 const prior=old?.staffing||{},next=input.staffing||{},staffing={...next};
 for(const key of ["counts","assignments","roleAgencies"]){
  const value={...next[key]};
  for(const role of KITCHEN_ROLES){
   delete value[role];
   if(Object.hasOwn(prior[key]||{},role))value[role]=prior[key][role];
  }
  staffing[key]=value;
 }
 staffing.chefAssignments=prior.chefAssignments||[];
 const specialShifts=[...(input.specialShifts||[]).filter(r=>!KITCHEN_ROLES.includes(r.role)),...(old?.specialShifts||[]).filter(r=>KITCHEN_ROLES.includes(r.role))];
 return {...input,staffing,specialShifts};
}

// Staffing attendance is separate from assigned event ownership and access.
export function cleanPlannerPay(input,old,assignedId,people=[],canEdit=false){
 const prior=old?.staffing?.plannerPay;
 const previous=prior&&(!prior.useAssigned||prior.plannerId===assignedId)?prior:null;
 if(!canEdit||input===undefined)return previous;
 if(input===null)return null;
 if(!input||typeof input!=="object"||typeof input.useAssigned!=="boolean")throw Error("INVALID_PLANNER_PAY");
 const id=input.useAssigned?assignedId:input.plannerId;
 if(!id){if(input.shift)throw Error("PLANNER_REQUIRED");return null;}
 if(typeof id!=="string"||!people.some(p=>String(p.id)===id))throw Error("INVALID_STAFFING_PLANNER");
 if(!["","Single","Double"].includes(input.shift))throw Error("INVALID_PLANNER_PAY_SHIFT");
 return {plannerId:id,useAssigned:input.useAssigned,shift:input.shift};
}
export function plannerShiftPay(event,staffRecords=[],people=[]){
 const pay=event.staffing?.plannerPay;
 const id=pay&&!pay.useAssigned?pay.plannerId:event.plannerId||"";
 const shift=pay?.plannerId===id&&["Single","Double"].includes(pay.shift)?pay.shift:null;
 const profiles=staffRecords.filter(r=>r.role==="Planner"&&!r.agency&&!r.agencyId&&id&&r.plannerContactId===id);
 const profile=profiles.length===1?profiles[0]:null;
 const raw=shift&&profile?profile[shift==="Single"?"singleShiftRate":"doubleShiftRate"]:null;
 const rate=raw==null||raw===""||!Number.isFinite(Number(raw))||Number(raw)<=0?null:Math.round(Number(raw)*100);
 return {role:"Planner",plannerId:id,assignedPlannerId:event.plannerId||"",name:people.find(p=>String(p.id)===id)?.name||profile?.name||"",quantity:id?1:0,shift,payBasis:"shift",plannedMinutes:null,ratePence:rate,totalPence:rate,reviewRequired:!!id&&(!shift||rate===null)};
}

export function kitchenExtraDemand(demand){
 return demand.filter(x=>x.target==="Staffing"&&KITCHEN_ROLES.includes(x.key.slice(6)));
}
export function validateKitchenExtraAllocations(rows,prior,demand,status){
 const source=kitchenExtraDemand(demand),previous=prior||[],totals=new Map();
 for(const row of rows.filter(r=>r.financeExtraId)){
  const x=source.find(d=>d.extraId===row.financeExtraId);
  if(!x||x.key!=="staff:"+row.role||x.revision!==row.financeExtraRevision||x.status!=="Confirmed")throw Error("KITCHEN_FINANCE_EXTRA_REVIEW_REQUIRED");
  totals.set(x.extraId,(totals.get(x.extraId)||0)+row.quantity);
 }
 for(const x of source){
  const qty=totals.get(x.extraId)||0;
  if(qty>x.quantity||status==="confirmed"&&x.status==="Confirmed"&&qty!==x.quantity)throw Error("KITCHEN_FINANCE_EXTRA_QUANTITY_MISMATCH");
 }
 if(previous.some(p=>p.financeExtraId&&!rows.some(r=>r.id===p.id)))throw Error("KITCHEN_FINANCE_EXTRA_CANCELLATION_REVIEW_REQUIRED");
}
