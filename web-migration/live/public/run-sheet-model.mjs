import {alignHalls,printRooms} from "./session-halls.mjs";
// Read-only chronology from saved itinerary and explicitly entered course starts.
const norm=v=>String(v??"").trim().toLowerCase().replace(/\s+/g," ");
function minute(v){return typeof v==="string"&&/^([01]\d|2[0-3]):[0-5]\d$/.test(v)?Number(v.slice(0,2))*60+Number(v.slice(3)):null}
// Only exact meal service rows are eligible for automatic timing fill.
// Never guess a finish or overwrite a different confirmed manual start.
export function menuMealStarts(menus=[],snapshot=null){
 const groups=new Map();
 const add=(session,time,priority)=>{if(!norm(session)||minute(time)===null)return;const key=norm(session),entry=groups.get(key)||{session,priority,times:[]};if(priority<entry.priority){entry.priority=priority;entry.times=[];}if(priority===entry.priority)entry.times.push(time);groups.set(key,entry);};
 if(snapshot){for(const m of snapshot.sessions||[])add(m.name,m.time,0);}
 else for(const m of menus||[])add(m.session,m.time,/^(single menu|general|buffet)$/i.test(String(m.course||"").trim())?0:1);
 return [...groups.values()].filter(x=>x.times.length).map(x=>({session:x.session,start:x.times.sort()[0]}));
}
export function mealServiceMatches(row,session){
 const meal=norm(session),activity=norm(row.activity);return !!meal&&norm(row.session)===meal&&([meal,meal+" service","formal "+meal+" service"].includes(activity));
}
export function inferOvernightFinish(start,end){return minute(start)!==null&&minute(end)!==null&&minute(end)<minute(start);}
export function fillMealStarts(rows,starts,{createMissing=true}={}){
 const warnings=[],next=rows.map(r=>({...r}));
 for(const m of starts){
  const matches=next.filter(r=>mealServiceMatches(r,m.session));
  if(matches.length!==1){if(matches.length>1)warnings.push("Multiple service rows for "+m.session+" — review timing.");else if(createMissing)next.push({session:m.session,activity:m.session+" service",start:m.start,end:"",source:"Menu timing"});continue;}
  const row=matches[0];
  if(!row.start){row.start=m.start;row.source="Menu timing";if(inferOvernightFinish(row.start,row.end))row.endDay=1;}
  else if(row.start!==m.start)warnings.push("Different meal start for "+m.session+" — review saved itinerary and menu.");
 }
 return {rows:next,warnings};
}
export function combinedRunSheet(event,sheet,{includeCourses=true,menuState="unavailable",live=false}={}){
 const locked=sheet?.status==="Final"||sheet?.archive||sheet?.plannerApproved||sheet?.clientApproved;
 const d=printRooms(sheet||{},event),list=v=>Array.isArray(v)?v:[],sessions=list(d.eventInfo?.sessions??event?.sessions).map(s=>({...s,hall:s.hall||(d.eventInfo?.hall??event?.hall??"")}));
 let rows=list(d.itinerary).map(r=>({...r,source:"Itinerary",...(sheet?.status!=="Final"&&inferOvernightFinish(r.start,r.end)?{endDay:1}:{})}));
 const warnings=[];
 const final=sheet?.status==="Final";
 const review=sheet?.menuReview;
 const native=(menuState==="draft"||!final&&menuState==="preview")&&(!final||review?.locked===true&&review?.approvalStatus==="Final");
 if(list(d.itinerary).some(r=>r.timingLink)){
  const snapshot=includeCourses&&native?review?.saved?.snapshot:null;
  const confirmed=list(d.itinerary).some(r=>!r.session&&norm(r.activity)==="supplier access"&&minute(r.start)!==null)&&sessions.filter(s=>Number(s.pax)>0).every(s=>list(d.itinerary).some(r=>r.timingLink===timingKey("meal",s.name)&&minute(r.start)!==null&&minute(r.end)!==null));
  const shared=confirmed?{barSessions:sessions.map(s=>{const row=list(d.itinerary).find(r=>r.timingLink===timingKey("bar",s.name));return {session:s.name,status:row?"valid":"not-required",candidate:row||null};})}:null;
  const merged=integratedItinerary(list(d.itinerary),sessions,{snapshot,menus:includeCourses&&!final&&!snapshot?list(d.menus):[],packages:list(d.approvedDrinksPackages),preferMenu:!!snapshot,shared,locked});
  return {rows:merged.filter(r=>!r.hidden).map(r=>({...r,source:"Itinerary"})),warnings,courseSource:snapshot?"Saved Menu Studio":"Integrated itinerary"};
 }
 let courseSource="none";
 const courses=[];
 if(includeCourses&&native){
  courseSource=review.locked?"Pinned Menu Studio":menuState==="preview"?"Menu source preview":"Saved Menu Studio";
  const snap=review.saved?.snapshot||{};
  for(const m of list(snap.sessions)){
   const seen=new Set();
   for(const item of list(snap.items).filter(i=>i.sessionId===m.id)){
    const k=item.menuCourse;
    if(typeof k!=="string"||seen.has(k))continue;
    seen.add(k);
    const time=m.courseTimes?.[k];
    // No meal-time fallback for individual courses.
    if(minute(time)===null)continue;
    const course=k.startsWith("station:")?(list(m.stations).find(st=>"station:"+st.id===k)?.name||k):k==="Other"?"Single Menu":k;
    courses.push({session:m.name,course,start:time});
   }
  }
 }else if(includeCourses&&!final){
  courseSource="Event Sheet source draft";
  for(const m of list(d.menus))if(minute(m.time)!==null&&m.session&&m.course)courses.push({session:m.session,course:m.course,start:m.time});
  if(courses.length&&review?.stale)warnings.push("Menu Studio source is stale; course times shown from the Event Sheet draft only.");
 }else if(includeCourses&&final&&!native&&list(d.menus).some(m=>minute(m.time)!==null)){
  warnings.push("Course timing projection unavailable for the approved menu revision; verify saved itinerary and approved menu.");
 }
 if(includeCourses){
  const starts=native?menuMealStarts([],review?.saved?.snapshot):!final?menuMealStarts(list(d.menus)):[];
  const filled=fillMealStarts(rows,starts,{createMissing:live});
  if(!live&&!final&&!native){const explicit=menuMealStarts(list(d.menus).filter(m=>/^(single menu|general|buffet)$/i.test(String(m.course||"").trim())));const projected=fillMealStarts(filled.rows,explicit.filter(m=>!filled.rows.some(r=>mealServiceMatches(r,m.session))));filled.rows=projected.rows;}rows=filled.rows.map(r=>r.source==="Menu timing"&&!r.hall?{...r,hall:sessions.find(s=>norm(s.name)===norm(r.session))?.hall||event?.hall||""}:r);warnings.push(...filled.warnings);
 }
 const seen=new Set();
 for(const c of courses){
  const session=sessions.filter(s=>norm(s.name)===norm(c.session));
  if(session.length!==1){warnings.push("Course timing requires a unique meal session: "+c.session);continue;}
  const hall=session[0].hall||event?.hall||"";
  const key=JSON.stringify([norm(c.session),norm(c.course),c.start]);
  if(seen.has(key))continue;seen.add(key);
  const existing=rows.filter(r=>norm(r.session)===norm(c.session)&&(!r.hall||norm(r.hall)===norm(hall))&&[norm(c.course),norm(c.course)+" service"].includes(norm(r.activity)));
  if(existing.length===1&&existing[0].start===c.start)continue;
  if(/^(single menu|general|buffet)$/i.test(c.course)&&rows.some(r=>mealServiceMatches(r,c.session)&&r.start===c.start))continue;
  const conflict=existing.length>0||courses.some(x=>norm(x.session)===norm(c.session)&&norm(x.course)===norm(c.course)&&x.start!==c.start);
  if(conflict)warnings.push("Review different course timings: "+c.session+" / "+c.course);
  rows.push({start:c.start,end:"",activity:c.course+" service",session:c.session,hall,team:"",source:courseSource,...(conflict?{review:true}:{})});
 }
 const sorted=rows.map((r,i)=>({r,i})).sort((a,b)=>(minute(a.r.start)??1440)-(minute(b.r.start)??1440)||a.i-b.i).map(x=>x.r);
 if(sorted.some(r=>minute(r.start)!==null&&minute(r.end)!==null&&r.end<r.start&&r.endDay!==1))warnings.push("One or more overnight finishes require confirmation.");
 return {rows:sorted,warnings:[...new Set(warnings)],courseSource};
}
export function runSheetFinish(row){return (row.end||"")+((row.endDay===1||inferOvernightFinish(row.start,row.end))&&row.end?" (+1 day)":"")}

const timingKey=(kind,session,course="")=>JSON.stringify([kind,session,course]);
const unpackKey=k=>{try{const v=JSON.parse(k);return Array.isArray(v)&&v.length===3?v:[];}catch{return [];}};
// The integrated draft keeps general activities and linked rows together.
export function integratedItinerary(rows,sessions,{snapshot=null,menus=[],shared=null,packages=[],preferMenu=false,locked=false}={}){
 const base=locked?rows:alignHalls({itinerary:rows,eventInfo:{sessions}}).itinerary;
 const out=(base||[]).map(r=>({...r})),slots=[];
 const add=(kind,session,course,start,end,activity,known)=>{if(!session)return;const meal=sessions.find(s=>norm(s.name)===norm(session));if(!meal)return;const key=timingKey(kind,meal.name,course);if(!slots.some(x=>x.key===key))slots.push({key,session:meal.name,hall:meal.hall||"",activity,start:start||"",end:end||"",team:"",known});};
 for(const meal of sessions){const m=snapshot?.sessions?.find(x=>norm(x.name)===norm(meal.name)),p=shared?.sessions?.find(x=>norm(x.session)===norm(meal.name)),legacy=menus.find(x=>norm(x.session)===norm(meal.name)&&/^(single menu|general|buffet)$/i.test(x.course||""));
  add("meal",meal.name,"",m?.time??legacy?.time??p?.candidate?.start,p?.candidate?.end,meal.name+" service",!!m||!!legacy);
  const bar=shared?.barSessions?.find(x=>norm(x.session)===norm(meal.name));
  const applicable=bar?.status!=="not-required"&&!!(bar?.candidate?.start||bar?.candidate?.end||packages.some(p=>p.sessions?.includes(meal.name)&&p.calculationMode!=="None")||["Full","Reception","Soft Drink Package","Standard Soft"].includes(meal.pack));
  if(applicable)add("bar",meal.name,"",bar?.candidate?.start,bar?.candidate?.end,"Bar service",false);
  if(m){const keys=new Set([...Object.keys(m.courseTimes||{}),...(snapshot.items||[]).filter(x=>x.sessionId===m.id).map(x=>x.menuCourse).filter(Boolean)]);
   for(const k of keys){if(k==="Other"||k==="Single Menu")continue;const label=k.startsWith("station:")?(m.stations||[]).find(x=>"station:"+x.id===k)?.name||k:k;add("course",meal.name,k,m.courseTimes?.[k],"",label+" service",true);}
  }else for(const c of menus.filter(x=>norm(x.session)===norm(meal.name)&&x.course&&!/^(single menu|general|buffet)$/i.test(x.course)))add("course",meal.name,c.course,c.time,"",c.course+" service",true);
 }
 for(const slot of slots){const [kind]=unpackKey(slot.key);let row=out.find(r=>r.timingLink===slot.key);
  if(!row){const matches=out.filter(r=>!r.timingLink&&norm(r.session)===norm(slot.session)&&(kind==="meal"?mealServiceMatches(r,slot.session):kind==="bar"?/^(bar service|bar opening|bar)$/i.test(r.activity||""):[norm(slot.activity),norm(slot.activity.replace(/ service$/,""))].includes(norm(r.activity))));
   if(matches.length===1)row=matches[0];
  }
  if(!row){if(out.length>=80)continue;row={activity:slot.activity,session:slot.session,hall:slot.hall,team:slot.team,notes:"",start:slot.start,end:slot.end,timingLink:slot.key};out.push(row);}
  else {const wasLinked=!!row.timingLink;row.timingLink=slot.key;if(!row.hall||!locked&&sessions.filter(m=>norm(m.name)===norm(slot.session)).length===1)row.hall=slot.hall;if(preferMenu&&kind!=="bar"&&slot.known)row.start=slot.start;else if(!wasLinked&&!row.start)row.start=slot.start;if(!wasLinked&&!row.end)row.end=slot.end;}
 }
 return sortIntegratedItinerary(out);
}
export function sortIntegratedItinerary(rows){
 const next=rows.map(r=>{const x={...r};delete x.endDay;if(inferOvernightFinish(x.start,x.end))x.endDay=1;return x;});
 // Infer after-midnight starts only within a recorded overnight service window.
 const cutoff=Math.max(-1,...next.filter(r=>r.endDay===1).map(r=>minute(r.end)));
 const access=next.find(r=>!r.session&&norm(r.activity)==="supplier access"&&minute(r.start)!==null),anchor=access?minute(access.start):null;
 const clock=r=>{const n=minute(r.start);return n===null?2880:anchor!==null?n<anchor?n+1440:n:n<=cutoff&&n<720?n+1440:n;};
 return next.map((r,i)=>({r,i})).sort((a,b)=>clock(a.r)-clock(b.r)||a.i-b.i).map(x=>x.r);
}
export function applyItineraryToSnapshot(snapshot,rows){
 const copy={...snapshot,sessions:(snapshot.sessions||[]).map(m=>({...m,courseTimes:{...m.courseTimes}}))};
 for(const r of rows||[]){const [kind,session,course]=unpackKey(r.timingLink);const m=copy.sessions.find(x=>x.name===session);if(!m||!(r.start===""||minute(r.start)!==null))continue;if(kind==="meal")m.time=r.start;if(kind==="course"&&(Object.hasOwn(m.courseTimes,course)||(snapshot.items||[]).some(x=>x.sessionId===m.id&&x.menuCourse===course)))m.courseTimes[course]=r.start;}
 return copy;
}

// Prefer confirmed meal-service times; untimed meals retain conventional order.
export function orderMealSessions(sessions,itinerary=[]){
 const rank=new Map([["breakfast",0],["lunch",1],["hi tea",2],["high tea",2],["afternoon tea",2],["reception",3],["canapés",3],["dinner",4],["late night snack",5],["late night",5]]);
 const ordered=sortIntegratedItinerary(itinerary),timed=new Map();
 for(const row of ordered){
  if(minute(row.start)===null||row.hidden===true)continue;
  const name=norm(row.session);
  if(!timed.has(name)&&mealServiceMatches(row,row.session))timed.set(name,timed.size);
 }
 const rows=sessions.map((v,i)=>({v,i,key:norm(v.name)}));
 const named=rows.filter(x=>x.key);
 const complete=named.length>0&&named.every(x=>timed.has(x.key));
 return rows.sort((a,b)=>!a.key||!b.key?Number(!a.key)-Number(!b.key)||a.i-b.i:complete?timed.get(a.key)-timed.get(b.key)||a.i-b.i:(rank.get(a.key)??6)-(rank.get(b.key)??6)||a.i-b.i).map(x=>x.v);
}


// Required timeline rows are derived, not a second timing store. Old saved
// aliases are adopted only when unambiguous; never infer a missing clock time.
const accessNames=new Set(["supplier access","venue supplier access","crew access","venue access"]);
const lastNames=new Set(["bar last orders","last orders at the bar","bar last order"]);
const carriageNames=new Set(["carriages","guest departure","guest departures"]);
const clearanceNames=new Set(["clearance","clearance / collection","clearance and collection"]);
export function mandatoryTimelineKind(row){
 const [kind,,course]=unpackKey(row.timingLink),activity=norm(row.activity);
 if(kind==="meal")return "meal";
 if(kind==="bar")return course==="last-orders"?"last":"bar";
 if(row.session&&/^(bar service|bar opening|bar)$/.test(activity))return "bar";
 if(!row.session&&accessNames.has(activity))return "access";
 if(lastNames.has(activity))return "last";
 if(!row.session&&carriageNames.has(activity))return "carriages";
 if(!row.session&&clearanceNames.has(activity))return "clearance";
 return "";
}
// Buying drinks does not by itself require a staffed bar. Preserve actual timings and deliberate choices.
export function barServiceChoice(session,choices={},rows=[],shared=null){
 if(["yes","no"].includes(choices[session]))return choices[session];
 const bar=shared?.barSessions?.find(b=>norm(b.session)===norm(session));
 if(bar?.status==="not-required")return "no";
 return bar?.candidate?.start||bar?.candidate?.end||rows.some(r=>norm(r.session)===norm(session)&&mandatoryTimelineKind(r)==="bar"&&(r.start||r.end))?"yes":"no";
}
export function requiredTimeline(rows,sessions,{shared=null,menus=[],packages=[],clearanceRequired=false,barChoices={},locked=false}={}){
 const active=sessions.filter(s=>s.name&&Number(s.pax)>0);
 const choices=Object.fromEntries(active.map(s=>[s.name,barServiceChoice(s.name,barChoices,rows,shared)]));
 const out=integratedItinerary(rows,active,{shared,menus,packages,locked}).filter(r=>mandatoryTimelineKind(r)!=="bar"||choices[r.session]!=="no");
 const upsert=(kind,fields,match=r=>mandatoryTimelineKind(r)===kind)=>{
  const matches=out.filter(match);if(matches.length>1)return;
  if(matches.length){const r=matches[0];r.activity=fields.activity;if(!r.session&&fields.session)r.session=fields.session;if(!r.hall&&fields.hall)r.hall=fields.hall;if(fields.timingLink&&!r.timingLink)r.timingLink=fields.timingLink;return;}
  if(out.length<80)out.push({...fields,notes:"",end:fields.end||"",start:fields.start||""});
 };
 upsert("access",{activity:"Supplier access",session:"",hall:"",team:"",start:shared?.accessTime||""});
 upsert("carriages",{activity:"Carriages",session:"",hall:"",team:"",start:shared?.eventFinish||""});
 if(clearanceRequired||shared?.clearanceFinish||out.some(r=>mandatoryTimelineKind(r)==="clearance"))upsert("clearance",{activity:"Clearance / collection",session:"",hall:"",team:"",start:"",end:shared?.clearanceFinish||""});
 for(const m of active){
  const bar=shared?.barSessions?.find(b=>b.session===m.name);
  const applicable=choices[m.name]==="yes";
  if(applicable)upsert("bar",{activity:"Bar service",session:m.name,hall:m.hall||"",team:"",start:bar?.candidate?.start||"",end:bar?.candidate?.end||"",timingLink:timingKey("bar",m.name)},r=>mandatoryTimelineKind(r)==="bar"&&norm(r.session)===norm(m.name));
 }
 const bars=out.filter(r=>mandatoryTimelineKind(r)==="bar"&&choices[r.session]==="yes");
 // If the visible representative was removed, reveal one retained linked interval.
 for(const r of bars.filter(r=>r.hidden)){
  if(!bars.some(x=>x!==r&&!x.hidden&&norm(x.hall)===norm(r.hall)&&x.start===r.start&&x.end===r.end))r.hidden=false;
 }
 if(!bars.length){for(let i=out.length-1;i>=0;i--)if(mandatoryTimelineKind(out[i])==="last")out.splice(i,1);}
 if(bars.length){
  const anchor=minute(out.find(r=>mandatoryTimelineKind(r)==="access")?.start)??0;
  const endAt=r=>{const a=minute(r.start),b=minute(r.end);return a===null||b===null?-1:b+(a<anchor?1440:0)+(b<a?1440:0);};
  const final=[...bars].sort((a,b)=>endAt(a)-endAt(b)).at(-1);
  const lastRows=out.filter(r=>mandatoryTimelineKind(r)==="last");
  if(lastRows.length===1){
   const last=lastRows[0];last.activity="Bar last orders";last.session=final.session;last.hall=final.hall||"";last.timingLink=timingKey("bar",final.session,"last-orders");
  }else upsert("last",{activity:"Bar last orders",session:final.session,hall:final.hall||"",team:"",start:shared?.eventBar?.lastOrders||"",timingLink:timingKey("bar",final.session,"last-orders")});
 }
 return sortIntegratedItinerary(out);
}
export function requiredTimelineWarnings(rows){
 const warnings=[];
 for(const r of rows){
  const kind=mandatoryTimelineKind(r);if(!kind)continue;
  const requiresEnd=kind==="meal"||kind==="bar"||kind==="clearance";
  const requiresStart=kind!=="clearance";
  if(requiresStart&&minute(r.start)===null||requiresEnd&&minute(r.end)===null)warnings.push(r.activity+(r.session?" · "+r.session:"")+": time required");
  if((kind==="meal"||kind==="bar")&&r.start&&r.start===r.end)warnings.push(r.activity+": opening and closing must differ");
 }
 return [...new Set(warnings)];
}

/** Share time cells only across adjacent matching intervals. Keep each activity independent. */
export function itinerarySpans(rows){
 const spans=rows.map(()=>1);
 let first=0;
 rows.forEach((r,i)=>{
  const prev=rows[first];
  if(i&&minute(r.start)!==null&&r.start===prev.start&&runSheetFinish(r)===runSheetFinish(prev)&&(r.startDay??0)===(prev.startDay??0)){
   spans[first]++;spans[i]=0;
  }else first=i;
 });
 return spans;
}

export function eveningArrival(sessions,entries){
 const active=sessions.filter(s=>Number(s.pax)>0);
 const dinner=active.find(s=>norm(s.name)==="dinner");
 if(!dinner||!active.some(s=>["breakfast","lunch"].includes(norm(s.name)))||
 entries.some(r=>/^(evening (guest[s]? )?arrival[s]?|dinner (guest[s]? )?arrival[s]?)$/.test(norm(r.activity))))return null;
 return {activity:"Evening arrival",session:"",start:"",end:"",team:"",notes:"",hall:dinner.hall||""};
}

// Arrival clocks come only from visible itinerary entries. Conflicting entries
// remain unset until the itinerary is corrected.
export function itineraryArrivalClocks(rows){
 const values={},conflicts=new Set();
 const put=(key,value)=>{
  if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(value||"")||conflicts.has(key))return;
  if(values[key]&&values[key]!==value){delete values[key];conflicts.add(key);return;}
  values[key]=value;
 };
 for(const row of Array.isArray(rows)?rows:[]){
  if(!row||row.hidden||row.review)continue;
  const activity=String(row.activity||"").trim().toLowerCase().replace(/\s+/g," ");
  if(/^(crew access|crew arrival|staff arrival|crew access and set-up|crew access and setup)$/.test(activity))put("arrivalTime",row.start);
  if(/^(?:(?:guest|guests|client|event) arrivals?(?: \/ (?:welcome|start)(?: \(from planning\))?)?|guest arrival \/ welcome)$/.test(activity))put("guestArrival",row.start);
 }
 return values;
}
