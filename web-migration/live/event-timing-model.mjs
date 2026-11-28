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

export function projectSharedTimings(event,sheet={}){
 const norm=v=>String(v??"").trim().toLowerCase().replace(/\s+/g," ");
 const fields={"breakfast":["breakfastStart","breakfastEnd"],"lunch":["lunchStart","lunchEnd"],"reception":["receptionStart","receptionEnd"],"dinner":["dinnerStart","dinnerServiceEnd"],"hi tea":["hiTeaStart","hiTeaEnd"],"late night snack":["lateNightSnackStart","lateNightSnackEnd"]};
 const calc=event?.calc||{},rows=Array.isArray(sheet.itinerary)?sheet.itinerary:[];
 const sessions=(event?.sessions||[]).map(s=>{
  const name=norm(s.name),hall=norm(s.hall||event.hall),keys=fields[name]||[];
  const planning={start:calc[keys[0]]||(name==="reception"?calc.canapeStart:"")||"",end:calc[keys[1]]||""};
  // Only explicit meal-service rows, never related speeches, dessert or clearance.
  const matches=rows.filter(r=>norm(r.session)===name&&(!r.hall||norm(r.hall)===hall)&&[name,name+" service"].includes(norm(r.activity)));
  const itinerary=matches.length===1?{start:matches[0].start||"",end:matches[0].end||""}:null;
  const conflict=matches.length>1||!!itinerary&&["start","end"].some(k=>planning[k]&&itinerary[k]&&planning[k]!==itinerary[k]);
  const start=planning.start||itinerary?.start||"",end=planning.end||itinerary?.end||"";
  return {session:s.name,hall:s.hall||event.hall||"",planning,itinerary,matchCount:matches.length,
   status:conflict?"conflict":timingInterval(start,end).status,
   candidate:conflict?null:{start,end}};
 });
 return {timezone:"Europe/London",eventDate:event?.date||"",accessTime:event?.arrivalTime||"",sessions,
  eventBar:{opening:calc.barOpen||"",lastOrders:calc.barLastOrders||"",closing:calc.barClose||"",status:timingInterval(calc.barOpen||"",calc.barClose||"").status},
  eventFinish:calc.eventFinish||"",clearanceFinish:calc.dinnerFinish||"",
  manualShiftCount:["waiterShifts","barShifts","specialShifts"].reduce((n,k)=>n+(Array.isArray(event?.[k])?event[k].length:0),0)};
}


// Explicit, narrow draft synchronization. Do not infer dinner main-course/meal equivalence.
export function prepareMealTiming(event,sheet,input){
 const invalid=error=>({ok:false,error});
 if(!input||typeof input!=="object"||Array.isArray(input))return invalid("INVALID_TIMING");
 if(!["Breakfast","Lunch"].includes(input.session))return invalid("SESSION_TIMING_MAPPING_NOT_READY");
 if(input.endDay!==0)return invalid("OVERNIGHT_SAVE_NOT_READY");
 if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(input.start||"")||!/^([01]\d|2[0-3]):[0-5]\d$/.test(input.end||"")||input.start>=input.end)return invalid("INVALID_MEAL_TIMING");
 const norm=v=>String(v??"").trim().toLowerCase().replace(/\s+/g," ");
 const name=norm(input.session),sessions=(event.sessions||[]).filter(s=>norm(s.name)===name);
 if(sessions.length!==1)return invalid("MEAL_SESSION_NOT_UNIQUE");
 const session=sessions[0],hall=session.hall||event.hall||"";
 if(!Array.isArray(sheet.itinerary??[]))return invalid("INVALID_ITINERARY");
 const rows=sheet.itinerary||[],matches=rows.map((r,i)=>({r,i})).filter(({r})=>norm(r.session)===name&&(!r.hall||norm(r.hall)===norm(hall))&&[name,name+" service"].includes(norm(r.activity)));
 if(matches.length>1)return invalid("DUPLICATE_MEAL_TIMINGS");
 const keys=[name+"Start",name+"End"],calc={...event.calc,[keys[0]]:input.start,[keys[1]]:input.end};
 if(Object.keys(calc).length>40)return invalid("LEGACY_TIMING_CAPACITY");
 const itinerary=rows.map((r,i)=>matches[0]?.i===i?{...r,start:input.start,end:input.end}:r);
 if(!matches.length){if(rows.length>=80)return invalid("ITINERARY_CAPACITY");itinerary.push({activity:session.name+" service",session:session.name,hall,start:input.start,end:input.end,team:"Kitchen",notes:""});}
 const changed=JSON.stringify(calc)!==JSON.stringify(event.calc||{})||JSON.stringify(itinerary)!==JSON.stringify(rows);
 return {ok:true,changed,event:{...event,calc},sheet:{...sheet,itinerary}};
}
