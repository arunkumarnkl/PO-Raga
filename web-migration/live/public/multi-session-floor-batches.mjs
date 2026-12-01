// Draft floor-team scheduler. Uses explicit Admin transport slots and confirmed task windows. Heuristic only; no saved staffing writes.
export function planFloorBatches(input) {
 const {tasks,arrivals,departures,breakWindows,minimumBreak,maxContinuous,maxSpan,maxPaid=maxSpan,briefing=30,step=30,restConfirmed=false}=input;
 const isTime=n=>Number.isSafeInteger(n)&&n>=0&&n<=2880&&n%30===0;
 if(step!==30||briefing!==30||![minimumBreak,maxContinuous,maxSpan,maxPaid].every(n=>Number.isSafeInteger(n)&&n>0&&n<=1440&&n%step===0)||minimumBreak>=maxContinuous||maxPaid>maxSpan)throw Error("Invalid planning limits");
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
 for(let i=0;i<10000;i++){
  if(![...remaining.values()].some(n=>n>0))break;
  let best=null,bestScore=-Infinity;
  for(const c of candidates){
   if(a.get(c.start)<=0||d.get(c.end)<=0)continue;
   const gain=c.covers.reduce((n,m)=>n+(remaining.get(m)>0?1:0),0);
   if(!gain)continue;
   // Coverage per paid minute; no penalty for separate departures.
   const score=gain*step/c.paidMinutes;
   if(score>bestScore||(score===bestScore&&(!best||gain>best.covers.filter(m=>remaining.get(m)>0).length))){bestScore=score;best=c;}
  }
  if(!best)break;
  a.set(best.start,a.get(best.start)-1);d.set(best.end,d.get(best.end)-1);
  counts.set(best,(counts.get(best)||0)+1);
  for(const m of best.covers)remaining.set(m,Math.max(0,remaining.get(m)-1));
 }
 const shifts=[...counts].map(([c,count])=>({count,start:c.start,end:c.end,kind:c.kind,breakStart:c.breakStart,breakMinutes:c.breakMinutes,paidMinutes:c.paidMinutes*count})).sort((x,y)=>x.start-y.start||x.end-y.end);
 const shortages=slots.filter(m=>remaining.get(m)>0).map(m=>({start:m,end:m+step,missing:remaining.get(m)}));
 if(shortages.length)warnings.push("Uncovered work: review transport capacity, workload, timing or break limits");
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
