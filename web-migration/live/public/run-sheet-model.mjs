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
 const d=sheet?.data||{},list=v=>Array.isArray(v)?v:[],sessions=list(d.eventInfo?.sessions??event?.sessions);
 let rows=list(d.itinerary).map(r=>({...r,source:"Itinerary",...(sheet?.status!=="Final"&&inferOvernightFinish(r.start,r.end)?{endDay:1}:{})}));
 const warnings=[];
 const final=sheet?.status==="Final";
 const review=sheet?.menuReview;
 const native=(menuState==="draft"||!final&&menuState==="preview")&&(!final||review?.locked===true&&review?.approvalStatus==="Final");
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
