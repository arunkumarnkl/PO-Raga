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
 const base={label:staffingRoleLabel(role)+" shift",count:Number(count)>0?count:"",breakMinutes:0};
 if(["Hostess","Mixologist","Butler","Wine waiter"].includes(role)){
  const x=M.specialistShift(e,role);
  return {...base,start:x?.start||"",end:x?.end||""};
 }
 if(role==="Bar staff"&&M.barMeals){
  const {lunch,evening}=M.barMeals(e),t=M.staffingTimingConfig(e.calc||{});
  if(lunch){
   const [h,m]=String(t.lunchStart||"").split(":").map(Number),n=(h*60+m+1350)%1440;
   const start=Number.isInteger(n)?[Math.floor(n/60),n%60].map(v=>String(v).padStart(2,"0")).join(":"):"";
   return {...base,start,end:(evening?t.barClose||t.eventFinish||t.dinnerFinish:t.lunchEnd)||"",breakMinutes:evening?30:0};
  }
  if(evening&&(e.approvedDrinksPackages||e.drinkPackages)&&!matrix?.timingRules?.[role]){
   const anchor=t.barOpen||t.receptionStart||t.dinnerStart;
   if(anchor){const [h,m]=anchor.split(":").map(Number),n=(h*60+m+1425)%1440;
    return {...base,start:roundShiftClock([Math.floor(n/60),n%60].map(v=>String(v).padStart(2,"0")).join(":")),end:t.barClose||t.eventFinish||t.dinnerFinish||""};}
  }
  if(!evening&&!base.count)return {...base,start:"",end:""};
 }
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
 return {floor:floorValues,bar:["—",preview.bar?.lunchCount??"—",("eveningCount" in (preview.bar||{})?preview.bar.eveningCount:preview.bar?.count)??"—"]};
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
  for(const [index,shift] of selected.entries())rows.push({role:staffingRoleLabel(role),suggested:index===0&&kind?suggestions[kind]:null,required:index===0?required:null,count:saved.length?Number(shift.count)||0:null,start:shift.start||"",end:shift.end||"",breakMinutes:saved.length?M.actualShift(shift).breakMinutes:shift.breakMinutes||null,suggestedTiming:!saved.length});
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

export function teamPeak(rows){
 const events=[];
 for(const {start,end,count} of rows){
  if(!start||!end||start===end||!(count>0))continue;
  const min=s=>Number(s.slice(0,2))*60+Number(s.slice(3));
  const a=min(start),b=min(end);
  for(const offset of [0,1440])events.push([a+offset,+count],[b+offset+(b<a?1440:0),-count]);
 }
 let n=0,peak=0;
 for(const [,d] of events.sort((a,b)=>a[0]-b[0]||a[1]-b[1]))peak=Math.max(peak,n+=d);
 return peak;
}
export function dayTeams(peak,opening,start,finish,second,dessert,relay=false){
 if(!(peak>0))return [];
 const core=Math.min(peak,Math.max(1,opening||peak)),extra=peak-core;
 const closing=relay&&dessert&&finish&&dessert!==finish;
 return [["Opening"+(closing?"":" + closing"),core,start,closing?dessert:finish],
 ...(extra?[["Second",extra,second,dessert]]:[]),
 ...(closing?[["Closing",core,dessert,finish]]:[])];
}
// Compute the weakest point of each service from shift boundaries, including overnight closes.
export function barCoverage(rec,t,shift,rows){
 const minutes=v=>{if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(v||""))return null;const [h,m]=v.split(":").map(Number);return h*60+m;};
 const coverage=(start,end,need)=>{
  let a=minutes(start),b=minutes(end);
  if(!need||a==null||b==null||b===a)return null;
  if(b<a)b+=1440;
  const arr=[];
  for(const r of rows){
   let x=minutes(r.start),y=minutes(r.end);
   if(r.finance||!r.count||x==null||y==null||x===y)continue;
   if(y<x)y+=1440;
   for(const d of [-1440,0,1440])if(x+d<b&&y+d>a)arr.push({x:x+d,y:y+d,n:r.count});
  }
  const times=[a,...arr.map(r=>r.y).filter(x=>x>a&&x<b)].sort((x,y)=>x-y);
  let min=Infinity,when=a;
  for(const time of times){
   const n=arr.reduce((n,r)=>n+(r.x<=time&&time<r.y?r.n:0),0);
   if(n<min){min=n;when=time;}
  }
  return {min,missing:Math.max(0,need-min),time:[Math.floor(when/60)%24,when%60].map(n=>String(n).padStart(2,"0")).join(":")};
 };
 return {lunch:coverage(shift.start,t.lunchEnd,rec.lunchCount),evening:coverage(t.receptionStart||t.dinnerStart||t.barOpen||t.lunchEnd,shift.end,rec.eveningCount)};
}
export function dayAdvice(frm,e,M,state,actual){
 const totals=frm.querySelector("#staff-live-totals");if(!totals)return;
 let box=frm.querySelector("[data-day-plan]");
 if(!box){
  box=document.createElement("section");box.dataset.dayPlan="";
  box.innerHTML='<h4>Whole-day shift suggestions</h4><label><input type="checkbox"> Separate floor closing team after dessert</label><div></div><strong role="status"></strong><small class="sub">Suggested only · Edit shift rows below. Peak counts include staff on unpaid breaks. Confirm travel and rest times.</small>';
  totals.closest("table").before(box);
  box.querySelector("input").onchange=()=>frm.refreshStaffAdvice();
 }
 frm.barNext=null;
 const preview=M.staffingSuggestions(state,e),t=M.staffingTimingConfig(e.calc||{}),alerts=[],lines=[];
 for(const [key,role] of Object.entries(M.staffingRoles)){
  const rec=preview[key],peak=rec?.count,label=staffingRoleLabel(role);
  if(peak==null){lines.push(label+" · Check service inputs");continue;}
  const list=actual.filter(row=>row.querySelector('[name="allocationRole"]').value===role);
  const rows=list.map(row=>{
   const read=k=>row.querySelector('[name="allocation'+k+'"]')?.value;
   if(!["saved","active"].includes(read("Draft"))||read("Cancelled")==="1")return null;
   return {finance:!!read("FinanceId"),start:read("Start"),end:read("End"),count:+read("Count")};
  }).filter(Boolean);
  const onDuty=teamPeak(rows),target=Number(list.find(r=>r.hasAttribute("data-staff-primary"))?.querySelector("[data-required-index]")?.value||0);
  for(const [name,n] of [["scheduled",onDuty],["target",target]])if(n>peak&&(name==="scheduled"||n!==onDuty))alerts.push(label+" "+name+" "+n+" exceeds calculated "+peak+" (+"+(n-peak)+")");
  if(rows.some(r=>r.count>peak&&(!r.start||!r.end||r.start===r.end)))alerts.push(label+" count exceeds "+peak+" · Check shift times");
  const shift=staffingShiftSuggestion(M,e,role,peak,state.staffMatrix);
  const floor=key==="floor",opening=floor?(state.staffMatrix?.batchSettings?.openingStaff||state.staffMatrix?.minimumFloorStaff||5):peak;
  const sessions=staffingSessionSuggestions(M,e,preview).floor;
  const second=[t.breakfastStart,t.lunchStart,t.dinnerStart].find((v,i)=>v&&Number(sessions[i])>opening);
  const dessert=roundShiftClock(t.dessertStart||t.dessertEnd||"",true),relay=floor&&box.querySelector("input").checked;
  if(!floor&&rec.lunchCount){
   const primary=list.find(r=>r.hasAttribute("data-staff-primary"));
   const pending=primary?.querySelector('[name="allocationDraft"]')?.value==="pending";
   if(primary){
    primary.dataset.peak=String(peak);
    if(pending&&!target)primary.querySelector('[name="allocationCount"]').value=rec.lunchCount;
   }
   const standard=rows.filter(x=>!x.finance);
   if(pending)standard.push({...shift,count:target||rec.lunchCount});
   const cover=barCoverage(rec,t,shift,standard);
   const extra=(e.financeExtraDemand||[]).filter(x=>x.key==="staff:Bar staff"&&x.target==="Staffing"&&x.status==="Confirmed").reduce((a,x)=>a+Number(x.quantity||0),0);
   lines.push("Bar · Lunch "+rec.lunchCount+" ("+(shift.start||"set lunch time")+"–"+(shift.end||"set finish")+")"+(rec.eveningCount?" · 30 min unpaid after lunch · Evening "+rec.eveningCount:""));
   if(extra)lines.push("Confirmed bar add-ons +"+extra+" · Assign separately in Finance extra rows");
   for(const key of ["lunch","evening"]){
    if(!rec[key+"Count"])continue;
    const c=cover[key];
    if(!c){alerts.push("Check "+key+" bar times");continue;}
    if(c.missing)alerts.push("Bar "+key+" · "+c.missing+" short at "+c.time);
   }
   if(cover.evening?.missing){
    const n=cover.evening.missing;
    lines.push("Additional bar +"+n+" · "+(t.lunchEnd||"set lunch close")+"–"+shift.end);
    if(t.lunchEnd)frm.barNext={label:"Additional bar",start:t.lunchEnd,end:shift.end,count:n,breakMinutes:0};
   }
   continue;
  }
  const groups=dayTeams(peak,opening,shift.start,shift.end,roundShiftClock(second||""),dessert,relay);
  lines.push(label+" · Peak "+peak+" · "+groups.map(([team,n,a,b])=>team+" "+n+" ("+(a||"set start")+"–"+(b||"set end")+")").join(" · "));
  if(relay&&(!shift.end||!dessert||dessert===shift.end))alerts.push("Check dessert and closing times for the handover");
 }
 const out=box.querySelector("div");out.replaceChildren();
 for(const line of lines){const p=document.createElement("p");p.textContent=line;out.append(p);}
 const warning=box.querySelector("strong");warning.textContent=alerts.length?"⚠ "+alerts.join(" · "):"";warning.className=alerts.length?"notice":"";
}
