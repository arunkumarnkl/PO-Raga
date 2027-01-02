import {itineraryArrivalClocks} from "./public/run-sheet-model.mjs";
// Review 16: shared timing projection, explicit overnight confirmation and briefing model.
export function clockMinutes(value){
 if(typeof value!=="string"||!/^([01]\d|2[0-3]):[0-5]\d$/.test(value))return null;
 return Number(value.slice(0,2))*60+Number(value.slice(3));
}

export function timingInterval(start,end,endDay=null,startDay=0){
 const a=clockMinutes(start),b=clockMinutes(end);
 if(!Number.isInteger(startDay)||startDay<0||startDay>6||endDay!==null&&(!Number.isInteger(endDay)||endDay<startDay||endDay>7))return {status:"invalid",minutes:null};
 if(start!==""&&a===null||end!==""&&b===null)return {status:"invalid",minutes:null};
 if(a===null||b===null)return {status:"missing",minutes:null};
 if(endDay===null&&b<a)return {status:"confirm-next-day",suggestedEndDay:startDay+1,minutes:null};
 const minutes=(endDay??startDay)*1440+b-startDay*1440-a;
 return minutes>0?{status:"valid",minutes,endDay:endDay??startDay}:{status:"invalid",minutes:null};
}

export function reportingBriefing(report,day=0){
 const start=clockMinutes(report);
 if(start===null||!Number.isInteger(day)||day<0||day>7)return null;
 const end=start+30,clock=n=>String(Math.floor(n%1440/60)).padStart(2,"0")+":"+String(n%60).padStart(2,"0");
 return {report,briefingStart:report,dutyStart:clock(end),reportDay:day,dutyDay:day+Math.floor(end/1440),briefingMinutes:30};
}

const norm=v=>String(v??"").trim().toLowerCase().replace(/\s+/g," ");
const mealFields=Object.freeze({"breakfast":["breakfastStart","breakfastEnd","breakfastTimingDay"],"lunch":["lunchStart","lunchEnd","lunchTimingDay"],"reception":["receptionStart","receptionEnd","receptionTimingDay"],"dinner":["dinnerServiceStart","dinnerServiceEnd","dinnerTimingDay"],"hi tea":["hiTeaStart","hiTeaEnd","hiTeaTimingDay"],"late night snack":["lateNightSnackStart","lateNightSnackEnd","lateNightSnackTimingDay"]});
function matchingMealRows(rows,name,hall){return rows.map((r,i)=>({r,i})).filter(({r})=>norm(r.session)===name&&(!r.hall||norm(r.hall)===norm(hall))&&[name,name+" service"].includes(norm(r.activity)))}

export function projectSharedTimings(event,sheet={}){
 const calc=event?.calc||{},rows=Array.isArray(sheet.itinerary)?sheet.itinerary:[];
 const sessions=(event?.sessions||[]).map(s=>{
  const name=norm(s.name),hall=s.hall||event.hall||"",keys=Object.hasOwn(mealFields,name)?mealFields[name]:[];
  const custom=(event.customMealTimings||[]).find(r=>norm(r.session)===name&&norm(r.hall)===norm(hall));
  const planning=keys.length?{start:calc[keys[0]]||(name==="reception"?calc.canapeStart:"")||"",end:calc[keys[1]]||""}:{start:custom?.start||"",end:custom?.end||"",...(custom?.endDay===1?{endDay:1}:{})};
  if(keys.length&&calc[keys[2]]===planning.start+"/"+planning.end+"/1"&&planning.end<planning.start)planning.endDay=1;
  const matches=matchingMealRows(rows,name,hall);
  const itinerary=matches.length===1?{start:matches[0].r.start||"",end:matches[0].r.end||"",...(matches[0].r.endDay===1?{endDay:1}:{})}:null;
  const start=planning.start||itinerary?.start||"",end=planning.end||itinerary?.end||"";
  const conflict=matches.length>1||!!itinerary&&["start","end"].some(k=>planning[k]&&itinerary[k]&&planning[k]!==itinerary[k])||name==="reception"&&!!calc.receptionStart&&!!calc.canapeStart&&calc.receptionStart!==calc.canapeStart;
  const endDay=planning.endDay===1&&itinerary?.endDay===1?1:null;
  return {session:s.name,hall,planning,itinerary,matchCount:matches.length,supported:keys.length>0||event.operationalTimingVersion===1,status:conflict?"conflict":timingInterval(start,end,endDay).status,candidate:conflict?null:{start,end,...(endDay===1?{endDay:1}:{})}};
 });
 return {operationalTimingVersion:event?.operationalTimingVersion||0,timezone:"Europe/London",eventDate:event?.date||"",guestArrival:itineraryArrivalClocks(rows).guestArrival||"",accessTime:calc.accessTime||"",sessions,barSessions:projectBarSessionTimings(event,sheet),eventBar:{opening:calc.barOpen||"",lastOrders:calc.barLastOrders||"",closing:calc.barClose||"",status:timingInterval(calc.barOpen||"",calc.barClose||"",event?.operationalTimingVersion===1&&calc.barClose<calc.barOpen?1:null).status},dinnerMainCourse:calc.dinnerStart||"",eventFinish:calc.eventFinish||"",clearanceFinish:calc.dinnerFinish||"",manualShiftCount:["waiterShifts","barShifts","specialShifts"].reduce((n,k)=>n+(Array.isArray(event?.[k])?event[k].length:0),0)};
}

export function prepareMealTiming(event,sheet,input){
 const invalid=error=>({ok:false,error});
 if(!input||typeof input!=="object"||Array.isArray(input))return invalid("INVALID_TIMING");
 const name=norm(input.session),keys=Object.hasOwn(mealFields,name)?mealFields[name]:null;
 if(!keys)return invalid("SESSION_TIMING_MAPPING_NOT_READY");
 if(![0,1].includes(input.endDay))return invalid("INVALID_MEAL_DAY");
 if(clockMinutes(input.start)===null||clockMinutes(input.end)===null||input.endDay===1&&input.end>=input.start||timingInterval(input.start,input.end,input.endDay).status!=="valid")return invalid("INVALID_MEAL_TIMING");
 const sessions=(event.sessions||[]).filter(s=>norm(s.name)===name);
 if(sessions.length!==1)return invalid("MEAL_SESSION_NOT_UNIQUE");
 const session=sessions[0],hall=session.hall||event.hall||"";
 if(!Array.isArray(sheet.itinerary??[]))return invalid("INVALID_ITINERARY");
 const rows=sheet.itinerary||[],matches=matchingMealRows(rows,name,hall);
 if(matches.length>1)return invalid("DUPLICATE_MEAL_TIMINGS");
 const calc={...event.calc,[keys[0]]:input.start,[keys[1]]:input.end};
 if(name==="reception")calc.canapeStart=input.start;
 if(input.endDay===1)calc[keys[2]]=input.start+"/"+input.end+"/1";else delete calc[keys[2]];
 if(Object.keys(calc).length>40)return invalid("LEGACY_TIMING_CAPACITY");
 const interval=row=>{const next={...row,start:input.start,end:input.end};if(input.endDay===1)next.endDay=1;else delete next.endDay;return next};
 const itinerary=rows.map((r,i)=>matches[0]?.i===i?interval(r):r);
 if(!matches.length){if(rows.length>=80)return invalid("ITINERARY_CAPACITY");itinerary.push(interval({activity:session.name+" service",session:session.name,hall,team:"",notes:""}));}
 const changed=JSON.stringify(calc)!==JSON.stringify(event.calc||{})||JSON.stringify(itinerary)!==JSON.stringify(rows);
 return {ok:true,changed,event:{...event,calc},sheet:{...sheet,itinerary}};
}

// Independent per-session bar service; never change legacy event-wide bar times.
function barTimingValid(start,end,endDay){
 const a=clockMinutes(start),b=clockMinutes(end);
 return a!==null&&b!==null&&[0,1].includes(endDay)&&(endDay===1?b<a:b>a);
}
function matchingBarRows(rows,name,hall){
 return rows.map((r,i)=>({r,i})).filter(({r})=>norm(r.session)===name&&(!r.hall||norm(r.hall)===norm(hall))&&norm(r.activity)==="bar service");
}
export function projectBarSessionTimings(event,sheet={}){
 const saved=Array.isArray(event?.barSessionTimings)?event.barSessionTimings:[],rows=Array.isArray(sheet.itinerary)?sheet.itinerary:[];
 return (event?.sessions||[]).filter(s=>event.operationalTimingVersion===1||Object.hasOwn(mealFields,norm(s.name))).map(s=>{
  const name=norm(s.name),hall=s.hall||event.hall||"",records=saved.filter(r=>norm(r.session)===name),matches=matchingBarRows(rows,name,hall);
  const planning=records.length===1?{start:records[0].start,end:records[0].end,endDay:records[0].endDay}:null;
  const itinerary=matches.length===1?{start:matches[0].r.start||"",end:matches[0].r.end||"",endDay:matches[0].r.endDay===1?1:0}:null;
  const conflict=records.length>1||matches.length>1||!!records[0]&&norm(records[0].hall)!==norm(hall)||!!planning&&!!itinerary&&["start","end","endDay"].some(k=>planning[k]!==itinerary[k])||rows.some(r=>norm(r.session)===name&&norm(r.activity)==="bar service"&&r.hall&&norm(r.hall)!==norm(hall));
  const candidate=conflict?null:planning||itinerary;
  return {session:s.name,hall,planning,itinerary,matchCount:matches.length,recordCount:records.length,candidate,status:conflict?"conflict":!candidate?(event.operationalTimingVersion===1?"not-required":"not-set"):!barTimingValid(candidate.start,candidate.end,candidate.endDay)?(candidate.end<candidate.start&&!candidate.endDay?"confirm-next-day":"invalid"):!planning||!itinerary?"unlinked":"valid"};
 });
}
export function prepareBarTiming(event,sheet,input){
 const invalid=error=>({ok:false,error});
 if(!input||typeof input!=="object"||Array.isArray(input))return invalid("INVALID_BAR_TIMING");
 const name=norm(input.session);
 if(!Object.hasOwn(mealFields,name))return invalid("SESSION_TIMING_MAPPING_NOT_READY");
 if(!barTimingValid(input.start,input.end,input.endDay))return invalid("INVALID_BAR_TIMING");
 const sessions=(event.sessions||[]).filter(s=>norm(s.name)===name);
 if(sessions.length!==1)return invalid("MEAL_SESSION_NOT_UNIQUE");
 const session=sessions[0],hall=session.hall||event.hall||"";
 if(!Array.isArray(sheet.itinerary??[])||!Array.isArray(event.barSessionTimings??[]))return invalid("INVALID_BAR_TIMING_RECORDS");
 const rows=sheet.itinerary||[],saved=event.barSessionTimings||[],matches=matchingBarRows(rows,name,hall),records=saved.filter(r=>norm(r.session)===name);
 if(matches.length>1||records.length>1)return invalid("DUPLICATE_BAR_TIMINGS");
 if(rows.some(r=>norm(r.session)===name&&norm(r.activity)==="bar service"&&r.hall&&norm(r.hall)!==norm(hall)))return invalid("BAR_HALL_REVIEW_REQUIRED");
 const entry={session:session.name,hall,start:input.start,end:input.end,endDay:input.endDay};
 const barSessionTimings=records.length?saved.map(r=>r===records[0]?entry:r):[...saved,entry];
 if(barSessionTimings.length>20)return invalid("BAR_TIMING_CAPACITY");
 const interval=row=>{const next={...row,start:input.start,end:input.end};if(input.endDay===1)next.endDay=1;else delete next.endDay;return next};
 const itinerary=rows.map((r,i)=>matches[0]?.i===i?interval(r):r);
 if(!matches.length){if(rows.length>=80)return invalid("ITINERARY_CAPACITY");itinerary.push(interval({activity:"Bar service",session:session.name,hall,team:"",notes:""}));}
 const changed=JSON.stringify(barSessionTimings)!==JSON.stringify(saved)||JSON.stringify(itinerary)!==JSON.stringify(rows);
 return {ok:true,changed,event:{...event,barSessionTimings},sheet:{...sheet,itinerary}};
}

// Complete event schedule: canonical standard meal fields remain in calc;
// custom meal intervals and per-session bar intervals remain on the same
// Planning event. The Event Sheet gets matching linked itinerary rows.
export function prepareOperationalSchedule(event,sheet,input){
 const invalid=error=>({ok:false,error});
 if(!input||typeof input!=="object"||!Array.isArray(input.meals)||!Array.isArray(input.bars))return invalid("INVALID_OPERATIONAL_SCHEDULE");
 const access=clockMinutes(input.access);
 if(access===null)return invalid("SUPPLIER_ACCESS_TIME_REQUIRED");
 const sessions=(event.sessions||[]).filter(s=>s.name&&Number(s.pax)>0);
 if(!sessions.length||sessions.length>20||new Set(sessions.map(s=>norm(s.name))).size!==sessions.length)return invalid("ACTIVE_MEAL_SESSION_REQUIRED");
 const mealNames=new Set(sessions.map(s=>s.name));
 if(input.meals.length!==sessions.length||new Set(input.meals.map(x=>x?.session)).size!==sessions.length||input.meals.some(x=>!mealNames.has(x?.session)))return invalid("ALL_ACTIVE_MEAL_TIMINGS_REQUIRED");
 if(input.bars.length!==sessions.length||new Set(input.bars.map(x=>x?.session)).size!==sessions.length||input.bars.some(x=>!mealNames.has(x?.session)||typeof x.required!=="boolean"))return invalid("BAR_APPLICABILITY_REQUIRED");
 const calc={...event.calc,accessTime:input.access},customMealTimings=[],barSessionTimings=[];
 const original=Array.isArray(sheet.itinerary)?sheet.itinerary:[];
 let itinerary=original.map(r=>({...r})),error="";
 const key=(kind,session,course="")=>JSON.stringify([kind,session,course]);
 const interval=(x)=>{
  const a=clockMinutes(x?.start),b=clockMinutes(x?.end);
  if(a===null||b===null||a===b)return null;
  const startDay=a<access?1:0,endDay=b<a?1:0;
  return {start:x.start,end:x.end,endDay,startAt:a+startDay*1440,endAt:b+(startDay+endDay)*1440};
 };
 const upsert=(match,fields)=>{
  const found=itinerary.filter(match);
  if(found.length>1){error="DUPLICATE_OPERATIONAL_TIMING_ROWS";return;}
  const next={...found[0],...fields,team:found[0]?.team??""};
  if(!fields.endDay)delete next.endDay;
  if(found.length)itinerary=itinerary.map(r=>r===found[0]?next:r);else itinerary.push(next);
 };
 for(const session of sessions){
  const x=input.meals.find(m=>m.session===session.name),t=interval(x),hall=session.hall||event.hall||"";
  if(!t)return invalid("MEAL_OPEN_AND_CLOSE_REQUIRED: "+session.name);
  const name=norm(session.name),keys=Object.hasOwn(mealFields,name)?mealFields[name]:null;
  if(keys){
   calc[keys[0]]=t.start;calc[keys[1]]=t.end;
   if(t.endDay)calc[keys[2]]=t.start+"/"+t.end+"/1";else delete calc[keys[2]];
   if(norm(session.name)==="reception")calc.canapeStart=t.start;
  }else customMealTimings.push({session:session.name,hall,start:t.start,end:t.end,endDay:t.endDay});
  const link=key("meal",session.name);
  upsert(r=>r.timingLink===link||!r.timingLink&&norm(r.session)===norm(session.name)&&[norm(session.name),norm(session.name)+" service","formal "+norm(session.name)+" service"].includes(norm(r.activity)),{session:session.name,hall,activity:session.name+" service",team:"",start:t.start,end:t.end,endDay:t.endDay,timingLink:link,hidden:false});
 }
 const bars=[];
 for(const session of sessions){
  const x=input.bars.find(b=>b.session===session.name),link=key("bar",session.name);
  const match=r=>r.timingLink===link||!r.timingLink&&norm(r.session)===norm(session.name)&&norm(r.activity)==="bar service";
  if(!x.required){itinerary=itinerary.filter(r=>!match(r));continue;}
  const t=interval(x);if(!t)return invalid("BAR_OPEN_AND_CLOSE_REQUIRED: "+session.name);
  bars.push({...t,session:session.name,hall:session.hall||event.hall||"",index:sessions.indexOf(session),match});
 }
 // Equal or adjoining/overlapping service intervals in the same hall are one
 // physical bar. Keep session links, but show the itinerary interval only once.
 const clusters=[];
 for(const bar of [...bars].sort((a,b)=>a.startAt-b.startAt||a.index-b.index)){
  const found=clusters.find(c=>norm(c.hall)===norm(bar.hall)&&bar.startAt<=c.endAt&&bar.endAt>=c.startAt);
  if(found){found.endAt=Math.max(found.endAt,bar.endAt);found.members.push(bar);}else clusters.push({hall:bar.hall,startAt:bar.startAt,endAt:bar.endAt,members:[bar]});
 }
 const time=n=>String(Math.floor(n%1440/60)).padStart(2,"0")+":"+String(n%60).padStart(2,"0");
 for(const c of clusters){
  if(c.endAt-c.startAt>=1440)return invalid("BAR_INTERVAL_EXCEEDS_ONE_DAY");
  const start=time(c.startAt),end=time(c.endAt),endDay=end<start?1:0;
  const ordered=[...c.members].sort((a,b)=>a.index-b.index);
  for(const [i,bar] of ordered.entries()){
   const row={session:bar.session,hall:bar.hall,start,end,endDay};
   barSessionTimings.push(row);
   upsert(bar.match,{...row,activity:"Bar service",team:"",timingLink:key("bar",bar.session),hidden:i!==0});
  }
 }
 upsert(r=>!r.session&&["supplier access","venue supplier access"].includes(norm(r.activity)),{session:"",hall:"",activity:"Supplier access",team:"",start:input.access,end:""});
 const last=clockMinutes(input.lastOrders);
 const lastRow=r=>norm(r.activity)==="bar last orders"||norm(r.activity)==="last orders at the bar"||norm(r.activity)==="bar last order";
 const oldLast=itinerary.find(lastRow);
 itinerary=itinerary.filter(r=>!lastRow(r));
 if(clusters.length){
  const first=[...clusters].sort((a,b)=>a.startAt-b.startAt)[0],final=[...clusters].sort((a,b)=>b.endAt-a.endAt||b.startAt-a.startAt)[0];
  if(last===null)return invalid("FINAL_BAR_LAST_ORDERS_REQUIRED");
  const lastAt=last+Math.floor(final.startAt/1440)*1440+(last<final.startAt%1440?1440:0);
  if(lastAt<final.startAt||lastAt>final.endAt)return invalid("FINAL_BAR_LAST_ORDERS_OUTSIDE_SERVICE");
  calc.barOpen=time(first.startAt);calc.barClose=time(final.endAt);calc.barLastOrders=input.lastOrders;
  const finalSession=[...final.members].sort((a,b)=>b.index-a.index)[0].session;
  itinerary.push({notes:oldLast?.notes||"",activity:"Bar last orders",session:finalSession,hall:final.hall,team:oldLast?.team||"",start:input.lastOrders,end:"",timingLink:key("bar",finalSession,"last-orders"),hidden:false});
 }else{
  if(input.lastOrders!=="")return invalid("LAST_ORDERS_NOT_APPLICABLE");
  delete calc.barOpen;delete calc.barClose;delete calc.barLastOrders;
 }
 if(error)return invalid(error);
 if(Object.keys(calc).length>40)return invalid("LEGACY_TIMING_CAPACITY");
 if(itinerary.length>80)return invalid("ITINERARY_CAPACITY");
 if(Object.hasOwn(input,"carriages")){
  if(clockMinutes(input.carriages)===null)return invalid("CARRIAGES_TIME_REQUIRED");
  const departure=clockMinutes(input.carriages),departureAt=departure+(departure<access?1440:0);
  const latestBar=clusters.length?Math.max(...clusters.map(c=>c.endAt)):access;
  const latestMeal=Math.max(access,...input.meals.map(m=>interval(m)?.endAt||access));
  if(departureAt<Math.max(latestBar,latestMeal))return invalid("CARRIAGES_BEFORE_SERVICE_FINISH");
  calc.eventFinish=input.carriages;
  upsert(r=>!r.session&&["carriages","guest departure","guest departures"].includes(norm(r.activity)),{session:"",activity:"Carriages",team:"",start:input.carriages,end:""});
  if(input.clearance){
   const c=clockMinutes(input.clearance);if(c===null)return invalid("INVALID_CLEARANCE_TIME");
   const at=c+(c<access?1440:0);if(at<departureAt)return invalid("CLEARANCE_BEFORE_CARRIAGES");
   calc.dinnerFinish=input.clearance;
   upsert(r=>!r.session&&["clearance","clearance / collection","clearance and collection"].includes(norm(r.activity)),{session:"",activity:"Clearance / collection",team:"",end:input.clearance});
  }
  if(error)return invalid(error);
  if(Object.keys(calc).length>40||itinerary.length>80)return invalid("OPERATIONAL_TIMING_CAPACITY");
 }
 const nextEvent={...event,calc,customMealTimings,barSessionTimings,operationalTimingVersion:1,operationalTimingSessions:scheduleSessionKey(event)};
 const nextSheet={...sheet,itinerary};
 return {ok:true,changed:JSON.stringify(nextEvent)!==JSON.stringify(event)||JSON.stringify(nextSheet)!==JSON.stringify(sheet),event:nextEvent,sheet:nextSheet};
}

function scheduleSessionKey(event){
 return (event.sessions||[]).filter(s=>s.name&&Number(s.pax)>0).map(s=>JSON.stringify([s.name,s.hall||event.hall||""])).sort();
}
export function operationalTimingIssues(event,sheet={}){
 const issues=[],projection=projectSharedTimings(event,sheet),rows=Array.isArray(sheet.itinerary)?sheet.itinerary:[],active=(event.sessions||[]).filter(s=>s.name&&Number(s.pax)>0),names=new Set(active.map(s=>s.name));
 if(event.operationalTimingVersion!==1||JSON.stringify(event.operationalTimingSessions||[])!==JSON.stringify(scheduleSessionKey(event)))issues.push("Confirm timings for the current meal sessions and halls.");
 const access=projection.accessTime,accessRows=rows.filter(r=>!r.session&&norm(r.activity)==="supplier access");
 if(clockMinutes(access)===null||accessRows.length!==1||accessRows[0].start!==access||accessRows[0].hidden)issues.push("Supplier access time is required and must match the itinerary.");
 const carriageRows=rows.filter(r=>!r.session&&["carriages","guest departure","guest departures"].includes(norm(r.activity)));
 if(carriageRows.length&&(carriageRows.length!==1||clockMinutes(carriageRows[0].start)===null||carriageRows[0].start!==projection.eventFinish||carriageRows[0].hidden))issues.push("Confirm the Carriages time in Planning and the itinerary.");
 const clearanceRows=rows.filter(r=>!r.session&&["clearance","clearance / collection","clearance and collection"].includes(norm(r.activity)));
 if(clearanceRows.length&&(clearanceRows.length!==1||clockMinutes(clearanceRows[0].end)===null||clearanceRows[0].end!==projection.clearanceFinish||clearanceRows[0].hidden))issues.push("Confirm the clearance / collection finish time.");
 if(!active.length)issues.push("At least one active meal session is required.");
 for(const m of projection.sessions.filter(m=>names.has(m.session))){
  const r=rows.find(r=>norm(r.session)===norm(m.session)&&norm(r.activity)===norm(m.session)+" service");
  if(m.status!=="valid"||!m.planning.start||!m.planning.end||!m.itinerary||r?.hidden)issues.push(m.session+": confirm opening and closing times in both records.");
 }
 const bars=projection.barSessions.filter(b=>names.has(b.session));
 for(const b of bars)if(!["valid","not-required"].includes(b.status))issues.push(b.session+": confirm bar applicability and timing.");
 const applicable=bars.filter(b=>b.status==="valid"),lastRows=rows.filter(r=>["bar last orders","last orders at the bar","bar last order"].includes(norm(r.activity)));
 if(applicable.length){
  const anchor=clockMinutes(access)??0;
  const intervals=applicable.map(b=>{const a=clockMinutes(b.candidate.start),z=clockMinutes(b.candidate.end),day=a<anchor?1:0;return {b,start:a+day*1440,end:z+(day+(z<a?1:0))*1440};});
  const max=Math.max(...intervals.map(x=>x.end)),min=Math.min(...intervals.map(x=>x.start));
  const last=clockMinutes(projection.eventBar.lastOrders),final=intervals.filter(x=>x.end===max);
  const validLast=last!==null&&lastRows.length===1&&!lastRows[0].hidden&&lastRows[0].start===projection.eventBar.lastOrders&&final.some(x=>{
   const at=last+Math.floor(x.start/1440)*1440+(last<x.start%1440?1440:0);return lastRows[0].session===x.b.session&&at>=x.start&&at<=x.end;
  });
  if(!validLast)issues.push("One Last Orders time must be recorded within the final bar service.");
  if(clockMinutes(projection.eventBar.opening)!==min%1440||clockMinutes(projection.eventBar.closing)!==max%1440)issues.push("Event-wide bar opening and closing must match the service intervals.");
 }else if(lastRows.length||projection.eventBar.lastOrders||projection.eventBar.opening||projection.eventBar.closing)issues.push("Bar times must be cleared when no bar service is required.");
 return issues;
}
