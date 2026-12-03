import '../public/planning-engine.mjs';
import '../public/planning-method.mjs';
import * as batches from '../public/multi-session-floor-batches.mjs';
function check(M,f){
 const assert=(ok,msg)=>{if(!ok)throw Error(msg)},rejects=fn=>{try{fn();return false}catch{return true}};
 const batchSettings={enabled:true,arrivals:[{time:420,capacity:8},{time:540,capacity:16}],departures:[{time:630,capacity:8},{time:870,capacity:20}],openingStaff:4,guestSetupMinutes:1,guestClosingMinutes:0.5,minimumBreak:30,maxContinuous:360,maxSpan:720,maxPaid:690};
 const state={venues:[],staffMatrix:{batchSettings}},event={sessions:[{name:"Breakfast",pax:90},{name:"Lunch",pax:180}],calc:{breakfastStart:"08:00",breakfastEnd:"10:00",lunchStart:"12:00",lunchEnd:"14:00"},waiterShifts:[]};
 const plan=f.buildEventFloorPlan(state,event,M),rows=f.editableFloorBatches(plan);
 assert(rows.length===plan.shifts.length,"Transfer all batches");
 assert(rows.some(r=>r.breakStart&&r.breakEnd),"Preserve break timing");
 assert(f.validateEditableFloorBatches(rows,plan,batchSettings,true),"Valid edited draft");
 assert(rejects(()=>f.validateEditableFloorBatches(rows,plan,batchSettings,false)),"Rest gate");
 assert(rejects(()=>f.validateEditableFloorBatches(rows.slice(1),plan,batchSettings,true)),"Coverage gate");
 assert(rejects(()=>f.validateEditableFloorBatches([{...rows[0],count:999},...rows.slice(1)],plan,batchSettings,true)),"Transport gate");
 assert(rejects(()=>f.validateEditableFloorBatches([{...rows[0],breakEnd:"00:00"},...rows.slice(1)],plan,batchSettings,true)),"Break gate");
 assert(rejects(()=>f.editableFloorBatches({...plan,complete:false})),"Incomplete plan gate");
 assert(event.waiterShifts.length===0,"Saved shifts unchanged");
 return {checks:9,rows};
}
check(globalThis.WeeklyMethod,batches);
