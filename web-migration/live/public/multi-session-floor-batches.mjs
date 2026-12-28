import {validCounterQuantity} from "./session-service.mjs";
// Draft floor-team scheduler. Uses explicit Admin transport slots and confirmed task windows. Heuristic only; no saved staffing writes.
export function planFloorBatches(input) {
 const {tasks,arrivals,departures,breakWindows,minimumBreak,maxContinuous,maxSpan,maxPaid=maxSpan,briefing=30,step=30,restConfirmed=false}=input;
 const isTime=n=>Number.isSafeInteger(n)&&n>=0&&n<=2880&&n%step===0;
 if(![15,30].includes(step)||briefing!==30||![minimumBreak,maxContinuous,maxSpan,maxPaid].every(n=>Number.isSafeInteger(n)&&n>0&&n<=1440&&n%step===0)||minimumBreak>=maxContinuous||maxPaid>maxSpan)throw Error("Invalid planning limits");
 if(![tasks,arrivals,departures,breakWindows].every(Array.isArray)||!tasks.length||!arrivals.length||!departures.length)throw Error("Confirm tasks, Admin transport and break windows");
 const demand=new Map(),warnings=[];
 for(const t of tasks){
  if(!isTime(t.start)||!isTime(t.end)||t.end<=t.start)throw Error("Invalid task window");
  if(t.staff===undefined&&(!Number.isFinite(t.workMinutes)||t.workMinutes<0))throw Error("Invalid task workload");
  const n=t.staff!==undefined?t.staff:Math.ceil(t.workMinutes/(t.end-t.start));
  if(!Number.isSafeInteger(n)||n<0||n>1000)throw Error("Invalid task workload");
  for(let m=t.start;m<t.end;m+=step)demand.set(m,(demand.get(m)||0)+n);
 }
 const transport=rows=>{const map=new Map();for(const r of rows){if(!isTime(r.time)||!Number.isSafeInteger(r.capacity)||r.capacity<0||r.capacity>1000||map.has(r.time))throw Error("Invalid transport slot");map.set(r.time,r.capacity);}return map;};
 const a=transport(arrivals),d=transport(departures);
 const slots=[...demand.keys()].sort((x,y)=>x-y);
 for(const w of breakWindows)if(!isTime(w.start)||!isTime(w.end)||w.end<=w.start)throw Error("Invalid break window");
 const candidates=[];
 for(const arrival of arrivals){
  const start=arrival.time;
  // Opening staff start the actual setup task at reporting. The advance
  // reporting rule applies to additional batches, not a reused crew.
  if(!["opening","additional"].includes(arrival.kind))throw Error("Set opening or additional arrival batch in Admin transport");
  if(arrival.kind==="additional"&&(!isTime(arrival.sessionStart)||start>arrival.sessionStart-briefing))throw Error("Additional team must report at least 30 minutes before its session");
  // Earlier setup can be covered immediately if explicitly assigned.
  const ready=arrival.kind==="additional"&&!arrival.setupRequired?start+briefing:start;
  for(const end of d.keys()){
   if(end-start<(input.minSpan||0))continue;
   if(end<=ready||end-start>maxSpan)continue;
   const breaks=[];
   if(end-start<=maxContinuous&&end-start<=maxPaid)breaks.push(null);
   for(const w of breakWindows)for(let b=Math.max(w.start,ready+step);b+minimumBreak<=Math.min(w.end,end-step);b+=step){
    if(b-start<=maxContinuous&&end-b-minimumBreak<=maxContinuous&&end-start-minimumBreak<=maxPaid)breaks.push(b);
   }
   for(const b of breaks){
    const covers=slots.filter(m=>m>=ready&&m<end&&(b===null||m<b||m>=b+minimumBreak));
    if(covers.length)candidates.push({start,end,kind:arrival.kind,breakStart:b,breakMinutes:b===null?0:minimumBreak,covers,paidMinutes:end-start-(b===null?0:minimumBreak)});
   }
  }
 }
 const remaining=new Map(demand),counts=new Map();
 const seats=input.seats||5,filledA=new Map(),filledD=new Map();
 for(let i=0;i<10000;i++){
  if(![...remaining.values()].some(n=>n>0))break;
  let best=null,bestScore=-Infinity,bestPressure=-1;
  for(const c of candidates){
   if(a.get(c.start)<=0||d.get(c.end)<=0)continue;
   const gain=c.covers.reduce((n,m)=>n+(remaining.get(m)>0?1:0),0);
   if(!gain)continue;

   const loads=Number(!(filledA.get(c.start)%seats))+Number(!(filledD.get(c.end)%seats));
   const score=gain*step/(c.paidMinutes+(input.groupWeight||0)*loads+(input.personWeight||0));
   // Equal-cost shifts favour understaffed slots, staggering simultaneous breaks.
   if(score<bestScore)continue;
   const pressure=c.covers.reduce((n,m)=>n+remaining.get(m),0);
   if(score>bestScore||pressure>bestPressure||pressure===bestPressure&&c.end<best.end){bestScore=score;bestPressure=pressure;best=c;}
  }
  if(!best)break;
  a.set(best.start,a.get(best.start)-1);d.set(best.end,d.get(best.end)-1);
  filledA.set(best.start,(filledA.get(best.start)||0)+1);
  filledD.set(best.end,(filledD.get(best.end)||0)+1);
  counts.set(best,(counts.get(best)||0)+1);
  for(const m of best.covers)remaining.set(m,Math.max(0,remaining.get(m)-1));
 }
 // Prefer earlier reporting teams to leave first. Exchange departure slots only
 // when both shifts remain valid and all task coverage is preserved.
 const coverage=new Map(slots.map(m=>[m,0]));
 for(const [c,n] of counts)for(const m of c.covers)coverage.set(m,coverage.get(m)+n);
 const byPair=new Map();
 for(const c of candidates){const k=c.start+":"+c.end,list=byPair.get(k)||[];list.push(c);byPair.set(k,list);}
 for(let pass=0;pass<100;pass++){
  let changed=false;
  const used=[...counts].filter(([,n])=>n>0);
  outer:for(const [early,earlyN] of used)for(const [late,lateN] of used){
   if(early.start>=late.start||early.end<=late.end)continue;
   for(const x of byPair.get(early.start+":"+late.end)||[])for(const y of byPair.get(late.start+":"+early.end)||[]){
    if(x.paidMinutes+y.paidMinutes>early.paidMinutes+late.paidMinutes)continue;
    const delta=new Map();
    for(const [c,sign] of [[early,-1],[late,-1],[x,1],[y,1]])for(const m of c.covers)delta.set(m,(delta.get(m)||0)+sign);
    if([...delta].some(([m,n])=>coverage.get(m)+n<Math.min(coverage.get(m),demand.get(m))))continue;
    let n=Math.min(earlyN,lateN);
    for(const [m,v] of delta)if(v<0)n=Math.min(n,Math.floor((coverage.get(m)-Math.min(coverage.get(m),demand.get(m)))/(-v)));
    if(n<1)continue;
    counts.set(early,earlyN-n);counts.set(late,lateN-n);
    counts.set(x,(counts.get(x)||0)+n);counts.set(y,(counts.get(y)||0)+n);
    for(const [m,v] of delta)coverage.set(m,coverage.get(m)+v*n);
    changed=true;break outer;
   }
  }
  if(!changed)break;
 }
 const shifts=[...counts].filter(([,n])=>n>0).map(([c,count])=>({count,start:c.start,end:c.end,kind:c.kind,breakStart:c.breakStart,breakMinutes:c.breakMinutes,paidMinutes:c.paidMinutes*count})).sort((x,y)=>x.start-y.start||x.end-y.end);
 const shortages=slots.filter(m=>remaining.get(m)>0).map(m=>({start:m,end:m+step,missing:remaining.get(m)}));
 if(shortages.length)warnings.push("Uncovered work: review transport capacity, workload, timing or break limits");
 if(shifts.some(x=>shifts.some(y=>x.start<y.start&&x.end>y.end)))warnings.push("Earlier team remains later than another batch: review coverage and transport before release.");
 if(!restConfirmed)warnings.push("Confirm rest between shifts before approval");
 return {shifts,shortages,warnings,complete:shortages.length===0,approvalReady:shortages.length===0&&restConfirmed===true,staffCount:shifts.reduce((n,s)=>n+s.count,0),paidMinutes:shifts.reduce((n,s)=>n+s.paidMinutes,0)};
}

// Breakfast opening suggestion only; later batches retain their own reporting rule.
export function breakfastOpeningTime(serving,settings={}){
 const {threshold="08:00",early="06:30",standard="07:00"}=settings;
 const parse=s=>{if(typeof s!=="string"||!/^([01]\d|2[0-3]):[0-5]\d$/.test(s))throw Error("Invalid breakfast timing");return Number(s.slice(0,2))*60+Number(s.slice(3));};
 const n=parse(serving),t=parse(threshold),e=parse(early),a=parse(standard);
 if(e%30||a%30||e>a||a>=t)throw Error("Invalid breakfast reporting defaults");
 const start=n<t?e:a;
 return {reporting:[Math.floor(start/60),start%60].map(x=>String(x).padStart(2,"0")).join(":"),minutes:start,needsReview:start>=n};
}

// Opening-team suggestion for lunch/dinner only. Do not apply as a new arrival to an existing crew.
export function mealOpeningTime({serving,style,setupWorkMinutes,availableSetupStaff},settings={}){
 const {buffetMinimum=150,tableServiceMinimum=210}=settings;
 const parse=s=>{if(typeof s!=="string"||!/^([01]\d|2[0-3]):[0-5]\d$/.test(s))throw Error("Invalid meal timing");return Number(s.slice(0,2))*60+Number(s.slice(3));};
 if(![buffetMinimum,tableServiceMinimum].every(n=>Number.isSafeInteger(n)&&n>0&&n<=1440&&n%30===0))throw Error("Invalid opening minimum");
 const key=String(style||"").trim().toLowerCase();
 const minimum=key==="buffet"?buffetMinimum:["table service","plated"].includes(key)?tableServiceMinimum:null;
 if(minimum===null)throw Error("Confirm service style");
 const n=parse(serving);
 if(setupWorkMinutes!=null&&(!Number.isFinite(setupWorkMinutes)||setupWorkMinutes<0))throw Error("Invalid setup workload");
 if(availableSetupStaff!=null&&(!Number.isSafeInteger(availableSetupStaff)||availableSetupStaff<0||availableSetupStaff>1000))throw Error("Invalid available setup staff");
 const workloadKnown=setupWorkMinutes!=null&&availableSetupStaff!=null&&availableSetupStaff>0;
 const workloadMinutes=workloadKnown?Math.ceil(setupWorkMinutes/availableSetupStaff/30)*30:null;
 const lead=Math.max(minimum,workloadMinutes??minimum);
 // Round reporting down, preserving at least the required setup window.
 const start=Math.floor((n-lead)/30)*30;
 const dayOffset=Math.floor(start/1440),clock=((start%1440)+1440)%1440;
 return {reporting:[Math.floor(clock/60),clock%60].map(x=>String(x).padStart(2,"0")).join(":"),minutes:start,dayOffset,minimumSetupMinutes:minimum,workloadSetupMinutes:workloadMinutes,setupMinutes:n-start,needsReview:!workloadKnown||dayOffset!==0};
}

// Draft closing matrix; above-range guest counts require review. Caller must add overlapping duties separately and validate transport before release.
export function sessionClosingRule({guests,lastCourseMinutes,sessionEndMinutes,closingWorkMinutes,retainedStaff},settings={}){
 const {closingMinutes=30,thresholds=[{upTo:99,staff:4},{upTo:200,staff:6},{upTo:325,staff:7},{upTo:450,staff:8}]}=settings;
 if(!Number.isSafeInteger(guests)||guests<1||guests>100000||!Number.isSafeInteger(closingMinutes)||closingMinutes<30||closingMinutes>1440||closingMinutes%30!==0)throw Error("Invalid closing settings or guest count");
 if(!Array.isArray(thresholds)||!thresholds.length||thresholds.some((r,i)=>!Number.isSafeInteger(r.upTo)||r.upTo<1||(i>0&&r.upTo<=thresholds[i-1].upTo)||!Number.isSafeInteger(r.staff)||r.staff<1||r.staff>1000||(i>0&&r.staff<thresholds[i-1].staff)))throw Error("Invalid closing matrix");
 const base=lastCourseMinutes??sessionEndMinutes;
 if(!Number.isSafeInteger(base)||base<0||base>2880)throw Error("Confirm final course or session finish as event-day minutes");
 if(closingWorkMinutes!=null&&(!Number.isFinite(closingWorkMinutes)||closingWorkMinutes<0))throw Error("Invalid closing workload");
 if(retainedStaff!=null&&(!Number.isSafeInteger(retainedStaff)||retainedStaff<0||retainedStaff>1000))throw Error("Invalid retained staff");
 const minimum=thresholds.find(r=>guests<=r.upTo)?.staff??null;
 const workload=closingWorkMinutes==null?null:Math.ceil(closingWorkMinutes/closingMinutes);
 const required=minimum==null?null:Math.max(minimum,workload??0);
 // Conservative half-hour boundaries for the batch scheduler, never round finish earlier.
 const start=Math.floor(base/30)*30,end=Math.ceil((base+closingMinutes)/30)*30;
 if(end>2880)throw Error("Closing window exceeds planning horizon");
 const warnings=[];
 if(minimum===null)warnings.push("Guest count exceeds closing matrix; confirm staffing");
 if(retainedStaff==null||required==null||retainedStaff<required)warnings.push("Confirm sufficient closing staff before releasing a batch");
 return {minimumClosingStaff:minimum,workloadStaff:workload,requiredClosingStaff:required,closingStart:base,earliestFinish:base+closingMinutes,suggestedFinish:end,additionalClosingStaff:required==null||retainedStaff==null?null:Math.max(0,required-retainedStaff),task:required==null?null:{start,end,staff:required},needsReview:warnings.length>0,warnings};
}

// Read-only adapter: derive workload windows from current event requirements.
export function buildEventFloorPlan(state,event,M){
 const matrix=M.cleanStaffMatrix(state.staffMatrix),settings=matrix.batchSettings;
 const site=state.venues?.find(v=>v.id===event.venueId),independent=site?.transportArea==="local";
 if(!settings?.enabled)return {enabled:false};
 const blocked=(warnings)=>({enabled:true,complete:false,approvalReady:false,shifts:[],warnings,shortages:[]});
 if(!independent&&(!settings.arrivals.length||!settings.departures.length)||settings.openingStaff==null)return blocked(["Set Admin transport slots and opening team capacity."]);
 const calc=M.staffCalc(state,event),t=M.staffingTimingConfig(event.calc||{}),tasks=[],windows=[],warnings=[];
 const time=v=>typeof v==="string"&&/^([01]\d|2[0-3]):[0-5]\d$/.test(v)?Number(v.slice(0,2))*60+Number(v.slice(3)):null;
 const roundStart=n=>Math.floor(n/15)*15,roundEnd=n=>Math.ceil(n/15)*15;
 const active=(event.sessions||[]).filter(r=>Number(r.pax)>0);
 const timing={breakfast:[t.breakfastStart,t.breakfastEnd],lunch:[t.lunchStart,t.lunchEnd],reception:[t.receptionStart,t.dinnerStart],dinner:[t.dinnerStart||t.dinnerServiceStart,t.dessertEnd||t.dinnerServiceEnd]};
 for(const s of active){
  const key=M.norm(s.name),tea=/^hi(gh)? ?tea$/.test(key),row=calc.rows.find(r=>M.norm(r.session)===key)??(tea&&settings.teaGuests?{staff:Math.max(matrix.minimumFloorStaff,Math.ceil(s.pax/settings.teaGuests))}:null);
  if(tea)timing[key]=[t.hiTeaStart,t.hiTeaEnd];
  const basis=event.floorBasis?.find(b=>b.session===s.name);
  const pair=row?.liveStation&&basis?.serviceStart&&basis?.serviceEnd?[basis.serviceStart,basis.serviceEnd]:timing[key],start=time(pair?.[0]),rawEnd=time(pair?.[1]);
  if(!row||!Number.isSafeInteger(row.staff)||row.staff<1||start===null||rawEnd===null||rawEnd===start){warnings.push(s.name+": confirm service staffing and timings.");continue;}
  const end=rawEnd<start?rawEnd+1440:rawEnd;
  if(row.liveStation){
   const serviceStart=roundStart(start),serviceEnd=roundEnd(end);
   // Live station attendants cover service; no buffet opening/closing multiplier.
   tasks.push({start:serviceStart,end:serviceEnd,staff:row.staff});
   windows.push({name:s.name,opening:serviceStart,serviceStart,serviceEnd,finish:serviceEnd,limit:row.staff});
   continue;
  }
  if(row.counter){
   const p=row.counter,serviceStart=roundStart(start),serviceEnd=roundEnd(end);
   const opening=roundStart(start-matrix.counterSetupMinutes),finish=roundEnd(end+matrix.counterClearMinutes);
   if(opening<0||finish>2880||p.opening>settings.openingStaff){warnings.push(s.name+": check fixed setup, closing and opening capacity.");continue;}
   tasks.push({start:opening,end:serviceStart,staff:p.opening},{start:serviceStart,end:serviceEnd,staff:p.staff},{start:serviceEnd,end:finish,staff:p.closing});
   windows.push({name:s.name,opening,serviceStart,serviceEnd,finish,limit:p.staff});
   continue;
  }
  const table=row.ratioBasis==="tables";
  const setupRate=table?null:settings.guestSetupMinutes,clearRate=table?null:settings.guestClosingMinutes;
  const venue=state.venues?.find(v=>v.id===event.venueId);
  const hall=s.hall||event.hall||"";
  const band=venue?.hallProfiles?.find(h=>M.norm(h.name)===M.norm(hall))?.band||venue?.band;
  const premium=band==="Premium";
  const setupWork=table?row.ratioQuantity*(premium?matrix.premiumSetupMinutes:matrix.regularSetupMinutes):setupRate==null?null:s.pax*setupRate;
  const clearWork=table?row.ratioQuantity*(premium?matrix.premiumClearMinutes:matrix.regularClearMinutes):clearRate==null?null:s.pax*clearRate;
  if(setupWork===null||clearWork===null||table&&!["Regular","Premium"].includes(band)){warnings.push(s.name+": confirm setup and clearance workload.");continue;}
  let opening;
  if(key==="breakfast"){
   const base=breakfastOpeningTime(pair[0]).minutes;
   opening=Math.min(base,roundStart(start-setupWork/settings.openingStaff));
  }else if(tea){opening=roundStart(start-Math.max(30,setupWork/settings.openingStaff));}else if(key==="lunch"||key==="dinner"){
   opening=mealOpeningTime({serving:pair[0],style:table?"Table service":"Buffet",setupWorkMinutes:setupWork,availableSetupStaff:settings.openingStaff}).minutes;
  }else{warnings.push(s.name+": confirm separate setup window before optimisation.");continue;}
  if(opening<0||opening>=start){warnings.push(s.name+": confirm opening time.");continue;}
  const serviceStart=roundStart(start),serviceEnd=roundEnd(end);
  if(serviceStart<=opening){warnings.push(s.name+": setup window too short.");continue;}
  const close=sessionClosingRule({guests:s.pax,sessionEndMinutes:end,closingWorkMinutes:clearWork});
  if(!close.task){warnings.push(s.name+": closing headcount requires review.");continue;}
  // Overlapping setup, service and clearance consume separate staff capacity.
  tasks.push({start:opening,end:serviceStart,workMinutes:setupWork},{start:serviceStart,end:serviceEnd,staff:row.staff});
  if(close.suggestedFinish>serviceEnd)tasks.push({start:serviceEnd,end:close.suggestedFinish,staff:Math.max(close.requiredClosingStaff,Math.ceil(clearWork/(close.suggestedFinish-serviceEnd)))});
  windows.push({name:s.name,opening,serviceStart,serviceEnd,finish:close.suggestedFinish});
 }
 if(calc.incomplete)warnings.push(...calc.missing);
 if(warnings.length||!windows.length)return blocked([...new Set(warnings)]);
 windows.sort((a,b)=>a.opening-b.opening);
 const first=windows[0].opening;
 const slots=values=>[...new Set(values)].filter(time=>time>=0&&time<=2850).sort((a,b)=>a-b).map(time=>({time,capacity:1000}));
 const localSlots=independent?{
  arrivals:slots(windows.flatMap(w=>[Math.floor(w.opening/30)*30,Math.floor(w.serviceStart/30)*30-30])),
  departures:slots(windows.flatMap(w=>[Math.ceil(w.serviceEnd/30)*30,Math.ceil(w.finish/30)*30]))
 }:null;
 const arrivals=(localSlots||settings).arrivals.flatMap(a=>{
  if(a.time<=first)return [{...a,kind:"opening"}];
  const next=windows.filter(w=>a.time<=w.serviceStart-30).sort((a,b)=>a.serviceStart-b.serviceStart)[0];
  return next?[{...a,kind:"additional",sessionStart:next.serviceStart,setupRequired:a.time<=next.serviceStart-30&&a.time>=next.opening}]:[];
 });
 if(!arrivals.length)return blocked(["No Admin arrival slot covers this event."]);
 // Breaks can fall anywhere in the working window; the solver must retain coverage during them.
 const horizon=Math.max(...windows.map(w=>w.finish));
 const config={step:15,tasks,arrivals,departures:(localSlots||settings).departures,breakWindows:[{start:first,end:horizon}],minimumBreak:settings.minimumBreak,maxContinuous:settings.maxContinuous,maxSpan:settings.maxSpan,maxPaid:settings.maxPaid,restConfirmed:false,minSpan:settings.minSpan||0};
 const staff=event.staffing||{},id=staff.roleAgencies?.["Floor waiter"]||staff.teamId;
 const team=agencyAtDate(state.teams?.find(t=>t.id===id),event.date);
 const result=combinedBatches({...config,venue:site,independent},team,settings.preference);
 if(localSlots)result.localSlots=localSlots;
 if(windows.length===1&&windows[0].limit&&result.staffCount>windows[0].limit){
  result.complete=false;result.approvalReady=false;
  result.warnings.push("Transport or rest constraints exceed the shared team limit. Adjust slots before applying.");
 }
 return {...result,enabled:true,windows,tasks};
}

export function editableFloorBatches(plan){
 if(!plan?.enabled||!plan.complete||!Array.isArray(plan.shifts)||!plan.shifts.length||plan.shifts.length>50)throw Error("Complete the suggested plan before applying it.");
 const clock=n=>[Math.floor(n%1440/60),n%60].map(v=>String(v).padStart(2,"0")).join(":");
 return plan.shifts.map((r,i)=>{
  if(r.start>=1440||r.end-r.start>=1440||r.count<1)throw Error("Review next-day or extended shifts manually.");
  return {role:"Floor waiter",label:"Floor batch "+(i+1),description:"",count:r.count,start:clock(r.start),end:clock(r.end),breakMinutes:r.breakMinutes,...(r.breakStart==null?{}:{breakStart:clock(r.breakStart),breakEnd:clock(r.breakStart+r.breakMinutes)})};
 });
}
export function validateEditableFloorBatches(rows,plan,settings,restConfirmed){
 if(!restConfirmed)throw Error("Confirm staff rest and availability before saving the batch plan.");
 if(!plan?.complete||!plan.tasks?.length||!plan.windows?.length||!rows.length||rows.length>50)throw Error("Recalculate the complete floor batch plan.");
 const parse=s=>typeof s==="string"&&/^([01]\d|2[0-3]):[0-5]\d$/.test(s)?Number(s.slice(0,2))*60+Number(s.slice(3)):NaN;
 const arrivals=new Map((plan.localSlots||settings).arrivals.map(r=>[r.time,r.capacity])),departures=new Map((plan.localSlots||settings).departures.map(r=>[r.time,r.capacity]));
 const coverage=new Map(),first=Math.min(...plan.windows.map(w=>w.opening));
 for(const r of rows){
  const start=parse(r.start),rawEnd=parse(r.end),end=rawEnd<start?rawEnd+1440:rawEnd;
  const count=r.count,pause=r.breakMinutes;
  if(!Number.isSafeInteger(count)||count<1||![start,end,pause].every(n=>Number.isSafeInteger(n)&&n%30===0)||end<=start||end-start<(settings.minSpan||0)||end-start>settings.maxSpan||end-start-pause>settings.maxPaid||pause<0||pause>=end-start)throw Error("Check batch headcounts, shift limits and half-hour timings.");
  if((arrivals.get(start)||0)<count||(departures.get(end)||0)<count)throw Error("Batch exceeds available Admin transport capacity.");
  arrivals.set(start,arrivals.get(start)-count);departures.set(end,departures.get(end)-count);
  const next=plan.windows.filter(w=>start<=w.serviceStart-30).sort((a,b)=>a.serviceStart-b.serviceStart)[0];
  if(start>first&&!next)throw Error("Additional staff must report before the relevant meal.");
  const ready=start<=first||start>=next?.opening?start:start+30;
  let b=null;
  if(pause){
   if(pause!==settings.minimumBreak)throw Error("Use the Admin short-break duration.");
   const rawBreak=parse(r.breakStart);b=rawBreak<start?rawBreak+1440:rawBreak;
   const rawBreakEnd=parse(r.breakEnd);
   if(!Number.isSafeInteger(b)||b%15||b<=ready||b+pause>=end||(b+pause)%1440!==rawBreakEnd||b-start>settings.maxContinuous||end-b-pause>settings.maxContinuous)throw Error("Check scheduled break times and continuous duty limits.");
  }else if(r.breakStart||r.breakEnd||end-start>settings.maxContinuous)throw Error("A valid scheduled break is required.");
  for(let t=ready;t<end;t+=15)if(b===null||t<b||t>=b+pause)coverage.set(t,(coverage.get(t)||0)+count);
 }
 const demand=new Map();
 for(const t of plan.tasks){const n=t.staff??Math.ceil(t.workMinutes/(t.end-t.start));for(let slot=t.start;slot<t.end;slot+=15)demand.set(slot,(demand.get(slot)||0)+n);}
 for(const [t,n] of demand)if((coverage.get(t)||0)<n)throw Error("Edited batches leave uncovered floor duties at "+Math.floor(t%1440/60)+":"+String(t%60).padStart(2,"0")+".");
 return true;
}

export function liveStationRow(b,opts,m,norm,hm){
 const input=opts.counterInputs?.[b.session]||{},counters=input.count??b.counters??1,perCounter=input.team??m.liveStationTeam;
 if(!validCounterQuantity(counters)||!Number.isSafeInteger(perCounter)||perCounter<1||perCounter>100)throw Error("Check Live Station counter quantity and staff per counter.");
 const staff=counters*perCounter;
 const key=norm(b.session),pair={breakfast:[opts.breakfastStart,opts.breakfastEnd],lunch:[opts.lunchStart,opts.lunchEnd],dinner:[opts.dinnerStart,opts.dessertEnd]}[key];
 const start=hm(b.serviceStart||pair?.[0]),end=hm(b.serviceEnd||pair?.[1]);
 const duration=start!==null&&end!==null&&start!==end?(end-start+1440)%1440:null;
 return {name:b.session+" · Live Station",session:b.session,staff,minutes:duration===null?0:staff*duration,
  formula:counters+" counters × "+perCounter+" staff per counter",liveStation:true,
  counter:{counters,perCounter,duty:staff,staff,base:0,support:0,suggested:counters,opening:0,closing:0},timingMissing:duration===null};
}
export function tableServiceRequirement(n,band,m,override=null){
 const near=Math.floor(n/2),far=n-near,premium=band==="Premium";
 const calculated=override?.staff??Math.ceil(premium?n*m.premiumRatio:near*m.regularNearRatio+far*m.regularFarRatio);
  const staff=Math.max(m.minimumFloorStaff,calculated);
 return {staff,minutes:staff*m.dinnerServiceMinutes+n*((premium?m.premiumSetupMinutes:m.regularSetupMinutes)+(premium?m.premiumClearMinutes:m.regularClearMinutes))};
}
export function counterPlan(pax,base,count,team,m){
 const suggested=Math.ceil(pax/m.counterGuests);
 const counters=Number(count)||suggested,perCounter=Number(team)||m.counterTeam;
 if(!Number.isSafeInteger(counters)||counters<1||!Number.isSafeInteger(perCounter)||perCounter<1||perCounter>100)throw Error("Check counter count and staff per counter.");
 const duty=counters*perCounter,support=(counters-1)*m.extraCounterSupport;
 const staff=Math.max(2,m.minimumFloorStaff??5,base+support,duty),opening=Math.ceil(staff/2),closing=staff-opening;
 return {suggested,counters,perCounter,duty,support,staff,opening,closing,base};
}
export function shiftTransport(rows,actualShift,hm){
 const waves=new Map(),changes=new Map();
 let minutes=0,posts=0,peak=0,active=0;
 const delta=(time,count)=>changes.set(time,(changes.get(time)||0)+count);
 for(const row of rows){
  if(row.cancelled||row.count===0)continue;
  const shift=actualShift(row),start=hm(row.start),end=start+shift.clockMinutes;
  posts+=row.count;minutes+=shift.minutes;
  delta(start,row.count);delta(end,-row.count);
  for(const [direction,time] of [["Arrive",start-30],["Leave",end]]){
   const agency=row.agencyId||"",key=JSON.stringify([agency,time,direction]);
   const wave=waves.get(key)||{key,agency,time,direction,count:0};
   wave.count+=row.count;waves.set(key,wave);
  }
 }
 for(const [,change] of [...changes].sort(([a],[b])=>a-b)){active+=change;peak=Math.max(peak,active);}
 return {posts,peak,minutes,waves:[...waves.values()].sort((a,b)=>a.time-b.time)};
}

export function cleanBatchSettings(raw={}){
 if(!raw||typeof raw!=="object"||Array.isArray(raw))throw Error("Invalid batch settings");
 const number=(key,fallback,min,max,step=1)=>{
  const value=raw[key]==null||raw[key]===""?fallback:Number(raw[key]);
  if(value===null)return null;
  if(!Number.isFinite(value)||value<min||value>max||(step!==0&&value%step!==0))throw Error("Invalid "+key);
  return value;
 };
 const slots=(key)=>{
  const input=raw[key]??[];
  if(!Array.isArray(input)||input.length>48)throw Error("Invalid transport schedule");
  const seen=new Set();
  return input.map(r=>{
   const time=Number(r.time),capacity=Number(r.capacity);
   if(!Number.isSafeInteger(time)||time<0||time>2850||time%30||!Number.isSafeInteger(capacity)||capacity<1||capacity>1000||seen.has(time))throw Error("Use unique half-hour transport times and positive capacity");
   seen.add(time);return {time,capacity};
  }).sort((a,b)=>a.time-b.time);
 };
 const result={...(raw.teaGuests?{teaGuests:number("teaGuests",20,1,1000)}:{}),...(raw.minSpan?{minSpan:number("minSpan",0,0,1440,30)}:{}),...(["hours","balanced","journeys"].includes(raw.preference)?{preference:raw.preference}:{}),enabled:raw.enabled===true,arrivals:slots("arrivals"),departures:slots("departures"),minimumBreak:number("minimumBreak",30,30,60,30),maxContinuous:number("maxContinuous",360,60,720,30),maxSpan:number("maxSpan",720,60,1440,30),maxPaid:number("maxPaid",690,30,1440,30),guestSetupMinutes:number("guestSetupMinutes",null,0,120,0),guestClosingMinutes:number("guestClosingMinutes",null,0,120,0),openingStaff:number("openingStaff",null,1,1000)};
 if(result.minSpan>result.maxSpan||result.maxPaid>result.maxSpan||result.minimumBreak>=result.maxContinuous)throw Error("Check shift and break limits");
 return result;
}

export function barMeals(e){
 const scopes=e.approvedDrinksPackages?.scopes,legacy=e.drinkPackages;
 function serves(name){
  if(Array.isArray(scopes))return scopes.some(s=>s.sessions?.includes(name)&&(s.type==="alcohol"||s.type==="soft"&&!["no-drinks","table-only"].includes(s.packageId)&&!["None","TableOnly"].includes(s.calculationMode)));
  const p=legacy?.[name]??(name==="Lunch"?legacy?.["Breakfast + Lunch"]:null);
  if(p)return p.alcohol===true||["Full","Soft Drink Package","Standard Soft","Standard Soft + Alcohol Mixers"].includes(p.base);
  if(!legacy&&e.itineraryBar&&e.sheetClocks?.lunchBar)return name==="Lunch"||!!e.sheetClocks.barOpen;
  // Preserve existing evening estimates for older events without package data.
  return !legacy&&name!=="Lunch";
 }
 let lunch=0,evening=0;
 for(const session of e.sessions||[]){
  const name=String(session.name).trim().toLowerCase(),pax=Number(session.pax)||0;
  if(name==="lunch"&&serves("Lunch"))lunch=Math.max(lunch,pax);
  if(["reception","dinner","evening","late night snack"].includes(name)&&serves(name==="reception"?"Reception":"Dinner"))evening=Math.max(evening,pax);
 }
 return {lunch,evening};
}
export function barDemand(e,matrix,bands){
 const {lunch,evening}=barMeals(e),pax=Math.max(lunch,evening);
 const qty=n=>n>0?(bands.find(b=>n<=b.max)?.count??bands.at(-1).count+Math.ceil((n-bands.at(-1).max)/matrix.barStepGuests)):null;
 const lunchCount=lunch>0?lunch<=250?2:3+Math.ceil(Math.max(0,lunch-400)/100):null;
 const eveningCount=qty(evening),count=Math.max(lunchCount||0,eveningCount||0)||null;
 return {count,pax,lunchCount,eveningCount,basis:count==null?"":JSON.stringify([pax,matrix.barStepGuests,...bands.flatMap(b=>[b.max,b.count]),...(lunch?[lunch,evening,lunchCount]:[])])};
}

// Keep vehicle loads separate by agency, direction and time. Never price missing fares at zero.
export function floorTravel(shifts,teams=[],fallback=""){
 const loads=new Map();
 for(const s of shifts){
  if(!s.count)continue;
  const id=s.agencyId||fallback,agency=teams.find(t=>t.id===id);
  for(const direction of ["start","end"]){
   const time=s[direction],key=JSON.stringify([id,direction,time]);
   if(!loads.has(key))loads.set(key,{agencyId:id,direction,time,people:0,seats:agency?.vehicleSeats||5,rate:agency?.vehiclePence});
   loads.get(key).people+=s.count;
  }
 }
 let runs=0,pence=0,priced=loads.size>0,roundTrips=0;const agencies=new Map();
 for(const r of loads.values()){
  r.vehicles=Math.ceil(r.people/r.seats);runs+=r.vehicles;
  const bucket=agencies.get(r.agencyId)||{start:0,end:0,rate:r.rate};
  bucket[r.direction]+=r.vehicles;agencies.set(r.agencyId,bucket);
 }
 for(const a of agencies.values()){
  const trips=Math.max(a.start,a.end);roundTrips+=trips;
  if(!Number.isSafeInteger(a.rate))priced=false;else pence+=trips*a.rate;
 }
 return {runs,roundTrips,pence:priced?pence:null,loads:[...loads.values()]};
}
export function floorCoverage(tasks,rows){
 const warnings=[],demand=new Map();
 for(const t of tasks){
  const n=t.staff??Math.ceil(t.workMinutes/(t.end-t.start));
  for(let m=t.start;m<t.end;m+=15)demand.set(m,(demand.get(m)||0)+n);
 }
 for(const r of rows)if(r.breakMinutes&&r.breakStart==null)warnings.push("Schedule the break to verify cover.");
 const gaps=[];
 for(const [m,n] of demand){
  const points=new Set([m]);
  for(const r of rows)for(const t of [r.start,r.end,r.breakStart,r.breakStart==null?null:r.breakStart+r.breakMinutes])if(t>m&&t<m+15)points.add(t);
  for(const t of points){
   const available=rows.reduce((v,r)=>v+(t>=r.start&&t<r.end&&!(r.breakStart!=null&&t>=r.breakStart&&t<r.breakStart+r.breakMinutes)?r.count:0),0);
   if(available<n)gaps.push({time:t,missing:n-available});
  }
 }
 return {gaps,warnings};
}

export function combinedBatches(config,team,preference="balanced"){
 const options=[];
 const seats=team?.vehicleSeats||5;
 const plans=config.independent?[[0,0],[0,120],[0,1200]]:[[0,0],[45,120],[240,480],[0,1200]];
 for(const [groupWeight,personWeight] of plans){
  const plan=planFloorBatches({...config,seats,groupWeight,personWeight});
  const travel=config.independent?{pence:0,runs:0,roundTrips:0,loads:[]}:floorTravel(plan.shifts,team?[team]:[],team?.id);
  const pay=staffTravel(config.venue,team,plan.staffCount);
  if(config.independent)preference="hours";
  const groups=new Set(plan.shifts.map(r=>r.start+":"+r.end)).size;
  const value=travel.pence!=null&&team?.hourlyRate>0?travel.pence+(pay??0)+Math.round(plan.paidMinutes*team.hourlyRate*100/60):plan.paidMinutes+travel.runs*180;
  const score=preference==="journeys"?[travel.roundTrips,travel.runs,groups,plan.paidMinutes]:preference==="hours"?[plan.paidMinutes,travel.runs,groups]:[value,travel.runs,groups];
  options.push({plan,travel,key:[plan.shortages.reduce((a,x)=>a+x.missing,0),plan.staffCount,...score]});
 }
 options.sort((a,b)=>{for(let i=0;i<a.key.length;i++)if(a.key[i]!==b.key[i])return a.key[i]-b.key[i];return 0});
 const best=options[0];
 return {...best.plan,travel:best.travel};
}

// Only one direction earns travel pay. Time and distance are alternative triggers.
export function staffTravel(venue,team,people){
 if(!people||venue?.transportArea==="local")return 0;
 if(venue?.transportArea!=="outside")return null;
 const mins=venue.travelMinutes,miles=venue.travelMiles;
 if(!Number.isFinite(mins))return null;
 if(mins<=60){
  if(!Number.isFinite(miles))return null;
  if(miles<=(team?.travelThreshold??30))return 0;
 }
 if(team?.travelMethod==="none")return 0;
 if(!["full","excess"].includes(team?.travelMethod)||!(team?.hourlyRate>0))return null;
 const paid=team.travelMethod==="full"?mins:Math.max(0,mins-60);
 return Math.round(team.hourlyRate*100*paid*people/60);
}

export function agencyAtDate(team,date){
 const version=team?.travelPayHistory?.filter(([d])=>d<=date).at(-1);
 return version?{...team,hourlyRate:version[1]==null?null:version[1]/100}:team;
}
