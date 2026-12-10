import {resolveStaffDirectoryRates} from "./staff-profile-rates.mjs";
// Finance-only projection. Existing planning allocations are not actual attendance.
import {staffingMinutes} from "./review22-domain.mjs";
import {financeStaffingProjection,porterShiftProfile} from "./review22-staffing.mjs";
const pence=v=>v==null||v===""||!Number.isFinite(Number(v))||Number(v)<=0?null:Math.round(Number(v)*100);
const canonical=r=>r==="Bartender"?"Bar staff":r;
const qty=n=>Number.isSafeInteger(Number(n))&&Number(n)>0?Number(n):0;
const sum=(rows,key)=>rows.reduce((n,r)=>n+(r[key]??0),0);
export function financeLabourView(event,kitchenPlan,teams=[],staffRecords=[],people=[],financeDemand=[],includeAgencyIdentity=false){
 ({teams,staffRecords}=resolveStaffDirectoryRates(teams,staffRecords,event.date));
 const projected=financeStaffingProjection(event,kitchenPlan,teams,staffRecords,people),ops=projected.operations,s=ops.staffing,rows=[],warnings=[];
 const approved=financeDemand.filter(x=>x.target==="Staffing"&&x.status==="Confirmed"),linkedCounts=new Map();
 const linked=(r,role,quantity)=>{if(!r.financeExtraId)return true;if(r.cancelled){if(approved.some(x=>x.extraId===r.financeExtraId))warnings.push(role+" · cancelled allocation has reopened Finance demand.");return false;}const x=approved.find(x=>x.extraId===r.financeExtraId&&x.key==="staff:"+role&&x.revision===r.financeExtraRevision);if(!x){warnings.push(role+" · Finance extra changed or withdrawn; reconcile allocation before finalising.");return false;}const count=(linkedCounts.get(x.extraId)||0)+quantity;if(count>x.quantity){warnings.push(role+" · Finance allocation exceeds approved quantity.");return false;}linkedCounts.set(x.extraId,count);return true;};
 const tag=(r)=>r.financeExtraId?{financeExtraId:r.financeExtraId,financeExtraRevision:r.financeExtraRevision,source:"Finance extra"}:{};
 const fixed=(department,role,name,shift,ratePence,totalPence,quantity=1,profile=null,link={})=>rows.push({department,role,name,...link,...(includeAgencyIdentity?{agencyId:profile?.agencyId||""}:{}),shiftRates:{Single:pence(profile?.singleShiftRate),Double:pence(profile?.doubleShiftRate)},shift:shift||null,payBasis:"shift",quantity,plannedMinutes:null,actualMinutes:null,ratePence,totalPence,reviewRequired:!shift||totalPence==null});
 if(projected.plannerPay.quantity){const r=projected.plannerPay;fixed("operations","Planner",r.name||r.plannerId,r.shift,r.ratePence,r.totalPence,1,staffRecords.filter(p=>p.role==="Planner"&&!p.agency&&!p.agencyId&&p.plannerContactId===r.plannerId).length===1?staffRecords.find(p=>p.role==="Planner"&&!p.agency&&!p.agencyId&&p.plannerContactId===r.plannerId):null);}
 const managers=[...staffRecords.filter(r=>["Event Manager","Floor manager","Manager","Supervisor"].includes(r.role)),...teams.flatMap(t=>(t.managerProfiles||[]).map(m=>({...m,agencyId:t.id})))];
 const seen=new Set();let standardManagers=0;
 for(const r of [...(s.managerId?[{managerId:s.managerId,managerShift:s.managerShift}]:[]),...(s.managerAssignments||[])]){
  if(!r.managerId||seen.has(r.managerId)){warnings.push("Duplicate or missing Event Manager assignment; review required.");continue;}
  seen.add(r.managerId);
  if(!linked(r,"Event Manager",1))continue;
  if(!r.financeExtraId)standardManagers++;
  const matches=managers.filter(m=>m.id===r.managerId),profile=matches.length===1?matches[0]:null;
  const shift=["Single","Double"].includes(r.managerShift)?r.managerShift:null;
  const rate=shift?pence(profile?.[shift==="Single"?"singleShiftRate":"doubleShiftRate"]):null;
  fixed("operations","Event Manager",profile?.name||r.managerId,shift,rate,rate,1,profile,tag(r));
 }
 if(qty(s.counts?.["Event Manager"])>standardManagers)warnings.push("Event Manager count exceeds named assignments.");
 const hourly=(department,role,r,agencyId,record=null)=>{
  const quantity=qty(r.quantity??r.count),start=r.start||"",finish=r.finish||r.end||"";
  const agency=teams.filter(t=>t.id===agencyId),team=agency.length===1?agency[0]:null;
  // Historic agencies without explicit role mappings need review, not an assumed rate.
  const fits=team?.roles?.some(x=>canonical(x)===role);
  const ratePence=agencyId?(fits?pence(team.hourlyRate):null):record?pence(record.rate):null;
  let plannedMinutes=null;try{plannedMinutes=staffingMinutes({quantity,role,start,finish,breakMinutes:r.breakMinutes??0,finishDayOffset:r.finishDayOffset});}catch{}
  const totalPence=ratePence!=null&&plannedMinutes!=null?Math.round(ratePence*plannedMinutes/60):null;
  rows.push({department,role,...tag(r),...(includeAgencyIdentity?{agencyId:agencyId||""}:{}),name:team?.name||record?.name||agencyId||r.name||"Unassigned",quantity,payBasis:"hourly",start,finish,breakMinutes:r.breakMinutes??0,plannedMinutes,actualMinutes:null,ratePence,totalPence,reviewRequired:totalPence==null});
 };
 const actualCounts=new Map();
 for(const [group,defaultRole] of [[ops.waiterShifts,"Floor waiter"],[ops.barShifts,"Bar staff"],[ops.specialShifts,""]])for(const r of group){
  const role=canonical(r.role||defaultRole);if(!role||["Planner","Chef","Event Manager","Kitchen Porter"].includes(role)||!qty(r.count))continue;
  const record=staffRecords.find(x=>x.id===s.assignments?.[role]&&canonical(x.role)===role);
  const agencyId=r.agencyId||s.roleAgencies?.[role]||record?.agencyId||s.teamId||"";
  hourly("operations",role,r,agencyId,!agencyId?record:null);
  actualCounts.set(role,(actualCounts.get(role)||0)+qty(r.count));
 }
 for(const [key,count] of Object.entries(s.counts||{})){
  const role=canonical(key);if(["Planner","Chef","Event Manager","Kitchen Porter"].includes(role)||!qty(count))continue;
  // Required headcounts may represent reused staff across shifts. Only cost saved
  // shifts, and flag entirely untimed roles; never multiply suggested counts again.
  if(!actualCounts.has(role))warnings.push(role+": "+qty(count)+" required staff without saved shift timings.");
 }
 for(const r of event.financeStaffShifts||[]){const role=canonical(r.role);if(!role||["Planner","Chef","Event Manager","Kitchen Porter"].includes(role)||!qty(r.count)){warnings.push("Finance hourly staff role requires review.");continue;}if(linked(r,role,qty(r.count)))hourly("operations",role,r,r.agencyId||"");}
 for(const r of projected.kitchen?.rows||[]){
  if(!linked(r,r.role,qty(r.quantity)))continue;
  if(r.role==="Chef")fixed("kitchen","Chef",r.chefName||r.name||"Unassigned Chef",r.shift,r.ratePence,r.totalPence,r.quantity,staffRecords.filter(p=>p.id===r.chefId&&p.role==="Chef"&&!p.agency&&!p.agencyId).length===1?staffRecords.find(p=>p.id===r.chefId&&p.role==="Chef"&&!p.agency&&!p.agencyId):null,tag(r));
  else if(r.role==="Kitchen Porter"&&r.payBasis==="shift"){
   const profile=porterShiftProfile(r,teams,staffRecords),shift=["Single","Double"].includes(r.shift)?r.shift:null;
   const rate=shift?pence(profile?.[shift==="Single"?"singleShiftRate":"doubleShiftRate"]):null;
   fixed("kitchen",r.role,[profile?.name,r.agencyId?r.name:""].filter(Boolean).join(" · ")||r.name||"Unassigned Porter",shift,rate,rate===null?null:rate*qty(r.quantity),r.quantity,includeAgencyIdentity?{...profile,agencyId:r.agencyId||""}:profile,tag(r));
  }else if(r.role==="Kitchen Porter")hourly("kitchen",r.role,r,r.agencyId||"");
 }
 for(const x of approved)if((linkedCounts.get(x.extraId)||0)!==x.quantity)warnings.push(x.name+" · approved Finance staff quantity not fully allocated.");
 if(projected.legacyReviewRequired)warnings.push("Legacy Kitchen allocations require reconciliation; excluded from totals.");
 if(!kitchenPlan)warnings.push("Kitchen staffing has no independent saved plan; confirm whether required.");
 else if(!["confirmed","finance_finalised"].includes(kitchenPlan.status))warnings.push("Kitchen staffing is not confirmed.");
 if(!["Confirmed","Not required"].includes(s.status))warnings.push("Operations staffing is not confirmed.");
 const totals=Object.fromEntries(["operations","kitchen"].map(department=>{
  const group=rows.filter(r=>r.department===department);
  return [department,{plannedMinutes:sum(group,"plannedMinutes"),knownCostPence:sum(group,"totalPence"),singleShifts:sum(group.filter(r=>r.shift==="Single"),"quantity"),doubleShifts:sum(group.filter(r=>r.shift==="Double"),"quantity"),unresolvedRows:group.filter(r=>r.reviewRequired).length}];
 }));
 const financeRows=rows.filter(r=>r.financeExtraId),standardRows=rows.filter(r=>!r.financeExtraId);
 const sourceTotal=group=>({plannedMinutes:sum(group,"plannedMinutes"),knownCostPence:sum(group,"totalPence"),singleShifts:sum(group.filter(r=>r.shift==="Single"),"quantity"),doubleShifts:sum(group.filter(r=>r.shift==="Double"),"quantity"),unresolvedRows:group.filter(r=>r.reviewRequired).length});
 const sourceTotals=financeRows.length||approved.length?{standard:sourceTotal(standardRows),financeExtras:sourceTotal(financeRows)}:undefined;
 const incomplete=warnings.length>0||rows.some(r=>r.reviewRequired);
 return {...projected,labour:{rows,totals,...(sourceTotals?{sourceTotals}:{}),knownCostPence:sum(rows,"totalPence"),estimatedTotalPence:incomplete?null:sum(rows,"totalPence"),warnings,incomplete,actualRecorded:false}};
}
