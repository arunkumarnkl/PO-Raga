// Shared display calculations for Staffing Planner and read-only Event Sheet.
// Suggested fixed-shift pay for new allocations; saved overrides are not changed.
export function defaultPayShift(e){
 const has=n=>(e?.sessions||[]).some(s=>s.name===n&&Number(s.pax)>0);
 return has("Lunch")&&has("Dinner")?"Double":"Single";
}
export function breakMinuteChoices(saved=0){
 const values=Array.from({length:7},(_,i)=>i*30);
 if(Number.isInteger(saved)&&saved>=0&&saved<1440&&!values.includes(saved))values.push(saved);
 return values.sort((a,b)=>a-b).map(n=>[String(n),String(n)]);
}
export function staffingRoleLabel(role){return role==="Floor waiter"?"Floor Staff":role==="Bar staff"?"Bar Staff":role;}
export function suggestionEvent(M,e){
 const source=e.sheetClocks;
 if(!source)return {...e,arrivalTime:""};
 const calc={...e.calc};
 for(const [k,v] of Object.entries(source))if(!calc[k])calc[k]=v;
 calc.lunchStart||=source.lunchBar;
 calc.dinnerStart||=source.starterStart;
 calc.eventFinish||=source.clearEnd||M.staffingTimingConfig(calc).dinnerFinish||calc.dinnerEnd;
 // Timed service is a provisional staffing signal only, never a PO selection.
 const itineraryBar=!e.approvedDrinksPackages&&!e.drinkPackages&&source.lunchBar;
 return {...e,itineraryBar:!!itineraryBar,calc,arrivalTime:source.arrivalTime||source.guestArrival||""};
}
export function staffingShiftSuggestion(M,e,role,count,matrix={}){
 e=suggestionEvent(M,e);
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
 return {drinksLogistics:e.approvedDrinksPackages?.staffLogistics||null,planner,managers:managerIds.map(id=>managers.find(m=>m.id===id)?.name||"Assigned manager"),rows,status:staff.status||""};
}

// Shared half-hour selection for staffing and supplier logistics only.
export function halfHourChoices(saved=""){
 const rows=[["","Not set"]];
 for(let n=300;n<1740;n+=30){const h=Math.floor(n/60)%24,m=n%60,v=String(h).padStart(2,"0")+":"+String(m).padStart(2,"0");rows.push([v,(h%12||12)+":"+String(m).padStart(2,"0")+(h<12?" AM":" PM")]);}
 if(/^([01]\d|2[0-3]):[0-5]\d$/.test(saved)&&!rows.some(([v])=>v===saved))rows.push([saved,saved+" (existing — review)"]);
 return rows.sort(([a],[b])=>!a?-1:!b?1:(a<"05:00")-(b<"05:00")||a.localeCompare(b));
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
 e=suggestionEvent(M,e);
 const totals=frm.querySelector("#staff-live-totals");if(!totals)return;
 let box=frm.querySelector("[data-day-plan]");
 if(!box){
  box=document.createElement("section");box.dataset.dayPlan="";
  box.innerHTML='<h4>Whole-day shift suggestions</h4><label><input type="checkbox"> Separate floor closing team after dessert</label><div></div><strong role="status"></strong><small class="sub">Suggested only · Edit shift rows below. Peak counts include staff on unpaid breaks. Confirm travel and rest times.</small>';
  totals.closest("table").before(box);
  box.querySelector("input").onchange=()=>frm.refreshStaffAdvice();
 }
 const plans={};frm.barNext=null;frm.floorNext=null;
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
  const dessert=roundShiftClock(t.dessertEnd||t.dessertStart||"",true),relay=floor&&box.querySelector("input").checked;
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
   lines.push((e.itineraryBar?"Bar (itinerary)":"Bar")+" · OP"+(rec.eveningCount?"/CL":"")+" · Lunch "+rec.lunchCount+" ("+(shift.start||"set lunch time")+"–"+(shift.end||"set finish")+")"+(rec.eveningCount?" · 30 min unpaid after lunch · Evening "+rec.eveningCount:""));
   if(extra)lines.push("Confirmed bar add-ons +"+extra+" · Assign separately in Finance extra rows");
   for(const key of ["lunch","evening"]){
    if(!rec[key+"Count"])continue;
    const c=cover[key];
    if(!c){alerts.push("Check "+key+" bar times");continue;}
    if(c.missing)alerts.push("Bar "+key+" · "+c.missing+" short at "+c.time);
   }
   plans[role]=[["",rec.lunchCount,shift.start,shift.end]];
   const additional=Math.max(0,(rec.eveningCount||0)-(standard[0]?.count||rec.lunchCount));
   if(additional)plans[role].push(["",additional,t.lunchEnd,shift.end]);
   if(cover.evening?.missing){
    const n=cover.evening.missing;
    lines.push("SEC · Additional bar +"+n+" · "+(t.lunchEnd||"set lunch close")+"–"+shift.end);
    if(t.lunchEnd)frm.barNext={label:"Additional bar",start:t.lunchEnd,end:shift.end,count:n,breakMinutes:0};
   }
   continue;
  }
  const groups=dayTeams(peak,second&&dessert?opening:peak,shift.start,shift.end,roundShiftClock(second||""),dessert,relay);
  plans[role]=groups;
  if(floor&&groups.length>1&&!frm.querySelector("[data-floor-inline-control]:not([hidden])")){
   const entered=rows.filter(r=>!r.finance);
   const main=list.find(r=>r.hasAttribute("data-staff-primary"));
   if(main){
    main.dataset.peak=String(peak);
    if(!target&&main.dataset.staffState==="pending")main.querySelector('[name="allocationCount"]').value=groups[0][1];
   }
   const remaining=Math.max(0,peak-(entered[0]?.count||groups[0][1]));
   if(groups[1][0]==="Second")groups[1][1]=remaining;
   const next=groups[Math.max(1,entered.length)];
   if(next?.[1]&&next[2]&&next[3])frm.floorNext={label:"Floor Staff shift",count:next[1],start:next[2],end:next[3],breakMinutes:0};
  }
  lines.push(label+" · Peak "+peak+" · "+groups.map(([team,n,a,b])=>({Opening:"OP",Second:"SEC",Closing:"CL","Opening + closing":"OP/CL"}[team]||team)+" "+n+" ("+(a||"set start")+"–"+(b||"set end")+")").join(" · "));
  if(relay&&(!shift.end||!dessert||dessert===shift.end))alerts.push("Check dessert and closing times for the handover");
 }
 const out=box.querySelector("div");out.replaceChildren();
 for(const line of lines){const p=document.createElement("p");p.textContent=line;out.append(p);}
 shiftLayout(frm,e,M,state,actual,box,preview,plans);
 const warning=box.querySelector("strong");warning.textContent=alerts.length?"⚠ "+alerts.join(" · "):"";warning.className=alerts.length?"notice":"";
}

function shiftLayout(frm,e,M,state,actual,box,preview,plans){
 const table=frm.querySelector("#staff-live-totals").closest("table"),wrap=table.parentElement;
 const el=(tag,text="",css="")=>{const x=document.createElement(tag);x.textContent=text;x.style.cssText=css;return x;};
 const field=(row,k)=>row.querySelector('[name="allocation'+k+'"]')?.value||"";
 const panel="padding:10px;border:1px solid #c1a159;background:#fffdf7;color:#3b301e;border-radius:9px;min-width:0";
 const flex="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,465px),1fr));gap:10px;margin:8px 0";
 const head=table.tHead.rows[0],label=(s)=>el("th",s);
 if(!table.dataset.combined){
  table.dataset.combined="yes";
  const people=frm.querySelector(".staff-people"),top=el("div","",flex),managers=el("section","",panel),cards=el("div","","display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px;margin:8px 0");
  cards.dataset.staffMetrics="";
  people.before(cards,top);
  managers.append(el("h3","Managers","margin:0 0 6px"),people);
  const buttons=frm.querySelector(".staff-person-actions");
  if(buttons)managers.append(buttons);
  top.append(managers,box);box.style.cssText=panel;
  people.style.overflowX="auto";
  wrap.before(el("h3","Combined shifts","margin:10px 0 3px"));
  const coverage=el("section","",panel);coverage.dataset.coverage="";wrap.after(coverage);
  head.cells[0].textContent="Role";head.cells[2].textContent="Start";head.cells[3].textContent="Finish";head.cells[4].textContent="Break Hrs";head.cells[5].textContent="Paid Total Hrs";
  head.cells[5].before(label("Paid / person"));
  head.cells[6].after(label("Timeline"));
  table.tFoot.rows[0].lastElementChild.colSpan=6;
  table.querySelectorAll(".staff-group-heading th").forEach(c=>c.colSpan=11);
 }
 for(const x of frm.querySelectorAll(".staff-person-head,.staff-person-row")){
  x.style.setProperty("grid-template-columns","100px minmax(135px,1fr) 90px minmax(70px,auto)","important");
  x.style.minWidth="422px";
  for(const y of x.querySelectorAll("select"))y.style.minWidth="0";
 }
 const data=[],clock=v=>v?Number(v.slice(0,2))*60+Number(v.slice(3)):null;
 const hrs=m=>Number((m/60).toFixed(2))+" h";
 for(const row of actual){
  const get=k=>field(row,k),role=get("Role"),count=+get("Count"),start=clock(get("Start")),end=clock(get("End")),stop=end==null?null:end+(end<start?1440:0),pause=+get("Break"),status=get("Draft"),active=["active","saved"].includes(status)&&get("Cancelled")!=="1";
  if(!row.dataset.graph){
   row.dataset.graph="1";row.insertCell(5);row.insertCell(7);
   for(const opt of row.querySelectorAll('[name="allocationBreak"] option')){opt.hidden=+opt.value>180||+opt.value%30!==0;opt.textContent=+opt.value?String(Number((+opt.value/60).toFixed(2)))+(opt.hidden?" (saved)":""):"No break";}
   const window=row.querySelector("[data-break-window]");
   if(window){const details=el("details");window.before(details);details.append(el("summary","Break time"),window);}
  }
  const window=row.querySelector("[data-break-window]");
  if(window)window.parentElement.hidden=window.hidden;
  const valid=start!=null&&stop!=null&&stop-start>pause&&count>0&&status!=="cleared"&&get("Cancelled")!=="1";
  row.cells[5].textContent=valid?hrs(stop-start-pause):"—";
  const rec={role,count,start,stop,pause,active,valid,row,finance:!!get("FinanceId"),breakStart:clock(get("BreakStart"))};
  data.push(rec);
 }
 const valid=data.filter(d=>d.valid),saved=valid.filter(d=>d.active);
 const left=Math.min(360,...valid.map(d=>d.start)),right=Math.max(1440,...valid.map(d=>d.stop)),pct=n=>100*n/(right-left)+"%";
 for(const d of data){
  const cell=d.row.cells[7];cell.replaceChildren();
  if(!d.valid)continue;
  const lane=el("div","","height:14px;min-width:106px;position:relative;background:#f2ede1;border-radius:4px");
  const first=!valid.some(x=>x.role===d.role&&x.start<d.start);
  lane.append(el("div","","position:absolute;top:1px;height:12px;border-radius:3px;left:"+pct(d.start-left)+";width:"+pct(d.stop-d.start)+";background:"+(first?"#c59839":"#49927e")));
  lane.title=field(d.row,"Start")+" – "+field(d.row,"End")+" · "+d.pause+" min unpaid";
  if(d.breakStart!=null&&d.pause)lane.append(el("div","","position:absolute;height:14px;background:#fff9;left:"+pct(d.breakStart-left)+";width:"+pct(d.pause)));
  cell.append(lane);
 }
 const totals=frm.querySelector("[data-staff-metrics]");totals.replaceChildren();
 for(const [label,value] of [["Allocated shifts",saved.length],["Staff on shifts",saved.reduce((n,d)=>n+d.count,0)],["Unpaid breaks",hrs(saved.reduce((n,d)=>n+d.count*d.pause,0))],["Paid team hours",hrs(saved.reduce((n,d)=>n+d.count*(d.stop-d.start-d.pause),0))]]){
  const card=el("div","",panel);card.append(el("small",label,"color:#775518"),el("b",String(value),"display:block;font-size:20px;margin-top:4px"));totals.append(card);
 }
 const t=M.staffingTimingConfig(e.calc||{}),counts=staffingSessionSuggestions(M,e,preview);
 const coverage=frm.querySelector("[data-coverage]");coverage.replaceChildren(el("b","Session coverage · allocated / required"));
 const grid=el("table","","width:100%;font-size:12px;margin:4px 0");coverage.append(grid);
 const cell=(r,v)=>{const td=r.insertCell();td.textContent=v;td.style.cssText="padding:2px 7px;border:1px solid #dac79b";return td};
 const sessions=[["Breakfast",t.breakfastStart,t.breakfastEnd],["Lunch",t.lunchStart,t.lunchEnd],["Dinner",t.dinnerStart,t.dessertEnd||t.dinnerFinish]];
 const top=grid.insertRow();["Role",...sessions.map(x=>x[0]),"Peak"].forEach(x=>cell(top,x).style.fontWeight="bold");
 for(const key of ["floor","bar"]){
  const role=M.staffingRoles[key],r=grid.insertRow();cell(r,staffingRoleLabel(role));
  sessions.forEach(([,a,b],i)=>{
   const required=Number(counts[key][i]);if(!required){cell(r,"—");return;}
   const from=clock(a),to=clock(b);if(from==null||to==null||from===to){cell(r,"? / "+required);return;}
   const until=to+(to<from?1440:0),points=new Map([[from,0]]);
   for(const d of saved.filter(d=>d.role===role&&!d.finance)){
    const spans=d.breakStart!=null&&d.pause?[[d.start,d.breakStart],[d.breakStart+d.pause,d.stop]]:[[d.start,d.stop]];
    for(const [x,y] of spans)for(const offset of [-1440,0,1440]){
     const lo=Math.max(from,x+offset),hi=Math.min(until,y+offset);if(lo>=hi)continue;
     points.set(lo,(points.get(lo)||0)+d.count);points.set(hi,(points.get(hi)||0)-d.count);
    }
   }
   let min=Infinity,n=0;for(const [p,delta] of [...points].sort((a,b)=>a[0]-b[0]))if(p<until){n+=delta;min=Math.min(min,n);}
   cell(r,(min<required?"⚠ ":"✓ ")+min+" / "+required).style.color=min<required?"#994000":"#215741";
  });
  cell(r,String(preview[key].count??"—"));
 }
 coverage.append(el("small","Confirmed shifts only · Untimed breaks reduce paid hours only. Sales extras are separate."));
 let prior="";
 for(const d of data){
  const row=d.row;
  const first=d.role!==prior;prior=d.role;
  for(const c of row.cells)c.style.setProperty("border-top",first?"3px solid #ae863c":"1px solid #d3ba82","important");
  if(d.finance)continue;
  const set=data.filter(x=>x.role===d.role&&!x.finance),i=set.indexOf(d),plan=plans[d.role]?.[i];
  let hint=row.nextElementSibling;
  if(hint?.hasAttribute("data-staff-calculated")&&hint.cells[0].textContent.startsWith("Calc batch"))continue;
  if(!hint?.hasAttribute("data-staff-calculated")){
   hint=el("tr");hint.className="staff-calc-row";hint.dataset.staffCalculated="";row.after(hint);
   for(let n=0;n<6;n++)hint.insertCell();hint.insertCell().colSpan=3;
  }
  if(hint.cells.length===7){hint.insertCell(5);hint.lastElementChild.colSpan=4;}
  const suggested=staffingShiftSuggestion(M,e,d.role,d.count,state.staffMatrix);
  const qty=plan?.[1]??(i?null:plans[d.role]?.[0]?.[1]);
  const a=plan?.[2]||suggested.start,b=plan?.[3]||suggested.end;
  const pause=plan&&i?0:suggested.breakMinutes||0;
  hint.cells[0].textContent="Suggested";
  const badge=hint.querySelector("[data-staff-suggestion]");
  if(badge&&qty!=null)badge.textContent=String(qty);
  else if(!badge)hint.cells[1].textContent=qty??"—";
  hint.cells[2].textContent=a||"—";hint.cells[3].textContent=b||"—";hint.cells[4].textContent=String(pause/60);
  const span=a&&b?(clock(b)-clock(a)+1440)%1440-pause:0;
  hint.cells[5].textContent=span>0?hrs(span):"—";
  hint.cells[6].textContent=span>0&&qty?hrs(span*qty):"—";
  for(const c of hint.cells){c.style.fontSize="11px";c.style.paddingBlock="2px";}
  const next=d.role==="Floor waiter"?frm.floorNext:d.role==="Bar staff"?frm.barNext:null;
  if(i===set.length-1&&next){
   const tr=el("tr");tr.dataset.staffCalculated="";tr.className="staff-calc-row";hint.after(tr);
   for(const v of ["Suggested extra",next.count,next.start||"—",next.end||"—",0])cell(tr,v);
   const tail=tr.insertCell();tail.colSpan=6;
   const button=el("button",d.active?"+ Use shift":"Use first shift to continue");
   button.type="button";button.className="quiet";button.disabled=!d.active;
   const group=d.role==="Floor waiter"?"floor":"bar";
   button.onclick=()=>frm.querySelector("#staff-allocation-"+group)?.previousElementSibling.querySelector('[data-op="add-staff-shift"]')?.click();
   tail.append(button);
  }
 }
}

// Keep the native time field for exact minute entry, constraints and form events.
// A shared list replaces the browser clock popup for pointer and Alt+Down users.
export function installEventClock(doc){
 function show(e){
  const field=e.target;
  if(field.type!=="time"||field.disabled||field.readOnly||field.tagName!=="INPUT")return;
  if(e.type==="keydown"&&!(e.altKey&&e.key==="ArrowDown"))return;
  if(!doc.body.showPopover)return;
  e.preventDefault();
  const list=doc.createElement("select");
  list.setAttribute("aria-label","Event time from 05:00 to 04:59");
  list.popover="auto";list.size=10;
  for(const [v,label] of halfHourChoices(field.value)){
   if(!v&&field.required)continue;
   const option=new Option(v?label+(v<"05:00"&&!field.matches('[data-logistics],#po-floor-arrival')?" (+1 day)":""):"Clear time",v);
   option.disabled=!!v&&!!((field.min&&v<field.min)||(field.max&&v>field.max));
   list.add(option);
  }
  list.value=field.value;
  const rect=field.getBoundingClientRect();
  list.style.cssText="position:fixed;inset:auto;margin:0;width:210px;max-height:50vh;padding:4px;border:1px solid #987621;background:white;color:#202722;font-size:15px;left:"+Math.max(0,Math.min(rect.left,doc.documentElement.clientWidth-218))+"px;top:"+Math.max(0,Math.min(rect.bottom,doc.documentElement.clientHeight-245))+"px";
  function accept(){
   if(list.selectedIndex<0)return;
   const previous=field.value;
   field.value=list.value;
   list.hidePopover();field.focus();
   if(field.value===previous)return;
   for(const type of ["input","change"])field.dispatchEvent(new Event(type,{bubbles:true}));
  }
  list.onclick=ev=>{if(ev.target.tagName==="OPTION")accept()};
  list.onkeydown=ev=>{if(ev.key==="Enter"){ev.preventDefault();accept()}};
  list.ontoggle=ev=>{if(ev.newState==="closed")list.remove()};
  (field.closest("dialog[open]")||doc.body).append(list);list.showPopover();list.focus();
  if(!field.value)list.scrollTop=0;
 }
 doc.addEventListener("click",show,true);
 doc.addEventListener("keydown",show,true);
}
