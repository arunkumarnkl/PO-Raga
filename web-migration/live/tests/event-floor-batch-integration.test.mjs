import '../public/planning-engine.mjs';
import '../public/planning-method.mjs';
import {buildEventFloorPlan} from '../public/multi-session-floor-batches.mjs';
function test(M,build){
 const assert=(v,msg)=>{if(!v)throw Error(msg)};
 const batchSettings={enabled:true,arrivals:[{time:420,capacity:8},{time:540,capacity:16}],departures:[{time:630,capacity:8},{time:870,capacity:20}],openingStaff:4,guestSetupMinutes:1,guestClosingMinutes:0.5,minimumBreak:30,maxContinuous:360,maxSpan:720,maxPaid:690};
 const state={venues:[],staffMatrix:{batchSettings}},event={sessions:[{name:"Breakfast",pax:90},{name:"Lunch",pax:180}],calc:{breakfastStart:"08:00",breakfastEnd:"10:00",lunchStart:"12:00",lunchEnd:"14:00"},waiterShifts:[]};
 const a=build(state,event,M);assert(a.enabled&&a.complete&&a.shifts.length,"Coverage");assert(!a.approvalReady,"Rest gate");assert(a.windows.find(w=>w.name==="Breakfast").opening===420,"Breakfast opening");assert(a.windows.find(w=>w.name==="Lunch").opening===570,"Lunch opening");assert(a.shifts.every(x=>x.end-x.start<=720),"Span limit");
 const b=build({...state,staffMatrix:{batchSettings:{...batchSettings,arrivals:[{time:420,capacity:1}]}}},event,M);assert(!b.complete,"Transport shortage");
 assert(!build(state,{...event,sessions:[...event.sessions,{name:"Reception",pax:180}]},M).complete,"Missing session data");
 assert(!build({...state,staffMatrix:{}},event,M).enabled,"Opt-in only");
 assert(M.cleanStaffMatrix(M.cleanStaffMatrix({batchSettings:{}})).batchSettings.openingStaff===null,"Optional fields preserved");
 assert(event.waiterShifts.length===0,"No saved shift writes");
 return {shifts:a.shifts,shortages:b.shortages.length,checks:10};
}
test(globalThis.WeeklyMethod,buildEventFloorPlan);
