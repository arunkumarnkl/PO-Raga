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
  const planning={start:calc[keys[0]]||(name==="reception"?calc.canapeStart:"")||"",end:calc[keys[1]]||""};
  if(keys.length&&calc[keys[2]]===planning.start+"/"+planning.end+"/1"&&planning.end<planning.start)planning.endDay=1;
  const matches=matchingMealRows(rows,name,hall);
  const itinerary=matches.length===1?{start:matches[0].r.start||"",end:matches[0].r.end||"",...(matches[0].r.endDay===1?{endDay:1}:{})}:null;
  const start=planning.start||itinerary?.start||"",end=planning.end||itinerary?.end||"";
  const conflict=matches.length>1||!!itinerary&&["start","end"].some(k=>planning[k]&&itinerary[k]&&planning[k]!==itinerary[k])||name==="reception"&&!!calc.receptionStart&&!!calc.canapeStart&&calc.receptionStart!==calc.canapeStart;
  const endDay=planning.endDay===1&&itinerary?.endDay===1?1:null;
  return {session:s.name,hall,planning,itinerary,matchCount:matches.length,supported:keys.length>0,status:conflict?"conflict":timingInterval(start,end,endDay).status,candidate:conflict?null:{start,end,...(endDay===1?{endDay:1}:{})}};
 });
 return {timezone:"Europe/London",eventDate:event?.date||"",accessTime:event?.arrivalTime||"",sessions,eventBar:{opening:calc.barOpen||"",lastOrders:calc.barLastOrders||"",closing:calc.barClose||"",status:timingInterval(calc.barOpen||"",calc.barClose||"").status},dinnerMainCourse:calc.dinnerStart||"",eventFinish:calc.eventFinish||"",clearanceFinish:calc.dinnerFinish||"",manualShiftCount:["waiterShifts","barShifts","specialShifts"].reduce((n,k)=>n+(Array.isArray(event?.[k])?event[k].length:0),0)};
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
 if(!matches.length){if(rows.length>=80)return invalid("ITINERARY_CAPACITY");itinerary.push(interval({activity:session.name+" service",session:session.name,hall,team:"Kitchen",notes:""}));}
 const changed=JSON.stringify(calc)!==JSON.stringify(event.calc||{})||JSON.stringify(itinerary)!==JSON.stringify(rows);
 return {ok:true,changed,event:{...event,calc},sheet:{...sheet,itinerary}};
}
