// Shared display calculations for Staffing Planner and read-only Event Sheet.
// Suggested fixed-shift pay for new allocations; saved overrides are not changed.
export function defaultPayShift(e){
 const has=n=>(e?.sessions||[]).some(s=>s.name===n&&Number(s.pax)>0);
 return has("Lunch")&&has("Dinner")?"Double":"Single";
}
export function breakMinuteChoices(saved=0){
 const values=Array.from({length:48},(_,i)=>i*30);
 if(Number.isInteger(saved)&&saved>=0&&saved<1440&&!values.includes(saved))values.push(saved);
 return values.sort((a,b)=>a-b).map(n=>[String(n),String(n)]);
}
export function staffingRoleLabel(role){return role==="Floor waiter"?"Floor Staff":role==="Bar staff"?"Bar Staff":role;}
export function staffingShiftSuggestion(M,e,role,count,matrix={}){
 const configured=M.configuredStaffShift?.(e,role,matrix);if(configured)return {label:staffingRoleLabel(role)+" shift",count:Number(count)>0?count:"",start:configured.start,end:configured.end,breakMinutes:0};
 if(role==="Crew meal staff")return {label:role+" shift",count:Number(count)>0?count:"",start:"",end:"",breakMinutes:0};
 const times=M.staffingTimingConfig(e.calc||{});
 const valid=x=>typeof x==="string"&&/^([01]\d|2[0-3]):[0-5]\d$/.test(x);
 const clock=(x,offset)=>{if(!valid(x))return "";const [h,m]=x.split(":").map(Number),n=(h*60+m+offset+1440)%1440;return [Math.floor(n/60),n%60].map(v=>String(v).padStart(2,"0")).join(":");};
 const bar=["Bar staff","Mixologist","Flairtender"].includes(role),special=M.specialistRoles.includes(role)&&!["Kitchen Porter","Flairtender"].includes(role);
 const first=[e.arrivalTime,times.breakfastStart,times.lunchStart,times.receptionStart,times.dinnerStart].find(valid)||"";
 const finish=[times.eventFinish,times.barClose,times.dinnerFinish,times.lunchEnd,times.breakfastEnd].find(valid)||"";
 const existing=M.suggestedShift(e,bar?"bar":"floor",count);
 const specialist=special?M.specialistShift(e,role):null;
 const start=specialist?specialist.start:(bar?(e.operationalTimingVersion===1?clock(times.barOpen,-15):"")||existing.start||clock(times.receptionStart,-15)||clock(first,-15):clock(first,-30));
 const end=specialist?specialist.end:(bar?[times.barClose,times.eventFinish].find(valid)||"":finish);
 return {label:staffingRoleLabel(role)+" shift",count:Number(count)>0?count:"",start:roundShiftClock(start),end:roundShiftClock(end,true),breakMinutes:0};
}
export function staffingSessionSuggestions(M,e,preview){
 const floor=preview.floor?.rows||[],byName=n=>floor.find(r=>r.name===n)?.staff??"—";
 const table=byName("Table service"),has=n=>e.sessions.some(s=>s.name===n&&s.pax>0);
 const b=byName("Breakfast"),l=byName("Lunch buffet"),d=has("Dinner")?table:"—";
 const floorValues=M.usesSessionStaffBasis(e)?["Breakfast","Lunch","Dinner"].map(n=>floor.find(r=>r.session===n)?.staff??"—"):[table!=="—"&&!has("Lunch")&&!has("Dinner")?Math.max(Number(b)||0,Number(table)||0):b,table!=="—"&&!has("Dinner")&&has("Lunch")?Math.max(Number(l)||0,Number(table)||0):l,d];
 return {floor:floorValues,bar:["—","—",preview.bar?.count??"—"]};
}
export function staffingSheetSummary(E,M,state,e){
 const staff=e.staffing||{},suggestions=staffingSessionSuggestions(M,e,M.staffingSuggestions(state,e));
 const shifts=[...(e.waiterShifts||[]).map(x=>({...x,role:"Floor waiter"})),...(e.barShifts||[]).map(x=>({...x,role:E.canonicalStaffRole(x.role||"Bar staff")})),...(e.specialShifts||[]).map(x=>({...x,role:E.canonicalStaffRole(x.role)}))];
 const roles=["Floor waiter","Bar staff","Mixologist",...M.specialistRoles.filter(r=>r!=="Kitchen Porter")];
 const rows=[];
 for(const role of roles){
  const required=E.staffCount(staff,role),saved=shifts.filter(x=>x.role===role),kind=Object.keys(M.staffingRoles).find(k=>M.staffingRoles[k]===role);
  // Show only recorded requirements or positive saved allocations, not unused default roles.
  if(!required&&!saved.some(x=>Number(x.count)>0))continue;
  const selected=saved.length?saved:[staffingShiftSuggestion(M,e,role,required,state.staffMatrix)];
  for(const [index,shift] of selected.entries())rows.push({role:staffingRoleLabel(role),suggested:index===0&&kind?suggestions[kind]:null,required:index===0?required:null,count:saved.length?Number(shift.count)||0:null,start:shift.start||"",end:shift.end||"",breakMinutes:saved.length?M.actualShift(shift).breakMinutes:null,suggestedTiming:!saved.length});
 }
 const people=state.people||[],managers=state.managers||[],plannerId=staff.plannerPay&&!staff.plannerPay.useAssigned?staff.plannerPay.plannerId:e.plannerId;
 const planner=people.find(p=>p.id===plannerId)?.name||"";
 const managerIds=[...new Set([staff.managerId,...(staff.managerAssignments||[]).map(m=>m.managerId)].filter(Boolean))];
 return {planner,managers:managerIds.map(id=>managers.find(m=>m.id===id)?.name||"Assigned manager"),rows,status:staff.status||""};
}

// Shared half-hour selection for staffing and supplier logistics only.
export function halfHourChoices(saved=""){
 const rows=[["","Not set"]];
 for(let n=0;n<1440;n+=30){const h=Math.floor(n/60),m=n%60,v=String(h).padStart(2,"0")+":"+String(m).padStart(2,"0");rows.push([v,(h%12||12)+":"+String(m).padStart(2,"0")+(h<12?" AM":" PM")]);}
 if(/^([01]\d|2[0-3]):[0-5]\d$/.test(saved)&&!rows.some(([v])=>v===saved))rows.push([saved,saved+" (existing — review)"]);
 return rows;
}
export function roundShiftClock(value,closing=false){
 if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(value||""))return "";
 const [h,m]=value.split(":").map(Number),n=(Math[closing?"ceil":"floor"]((h*60+m)/30)*30)%1440;
 return String(Math.floor(n/60)).padStart(2,"0")+":"+String(n%60).padStart(2,"0");
}
