import test from "node:test";
import assert from "node:assert/strict";
import {eligibleMealTimingChanges,releaseCandidate} from "../event-amendment-release.mjs";
const event={"id":"e","sessions":[{"name":"Lunch"}],"calc":{"lunchStart":"12:00","lunchEnd":"14:00"},"waiterShifts":[{"start":"10:00","end":"16:00"}],"po":{"status":"Issued"}},change={"kind":"meal","session":"Lunch","before":{"start":"12:00","end":"14:00","endDay":0},"after":{"start":"12:30","end":"14:30","endDay":0}};
test("only same-day aligned Breakfast/Lunch timing amendments can promote",()=>{
 assert.equal(eligibleMealTimingChanges(event,[change],[]).ok,true);
 for(const c of [{...change,kind:"bar"},{...change,session:"Dinner"},{...change,after:{...change.after,endDay:1}}])assert.equal(eligibleMealTimingChanges(event,[c],[]).ok,false);
 assert.equal(eligibleMealTimingChanges(event,[change],[{reason:"ambiguous"}]).ok,false);
 assert.equal(eligibleMealTimingChanges({...event,calc:{lunchStart:"11:00"}},[change],[]).reason,"APPROVED_PLANNING_TIMING_MISMATCH");
});
test("structured promotion candidate preserves shifts, POs and original records",()=>{
 const original={itinerary:[{activity:"Lunch service",session:"Lunch",start:"12:00",end:"14:00"}],runSheet:"Original"};
 const patch={itinerary:[{...original.itinerary[0],start:"12:30",end:"14:30"}],runSheet:"Updated"};
 const base={revision:8,status:"Final",planner_approved_at:1,client_approved_at:2,payload:JSON.stringify(original)};
 const draft={base_revision:8,revision:1,reason:"Timing change",patch:JSON.stringify(patch)};
 const history={sheet_payload:base.payload,planning_event_payload:JSON.stringify(event)};
 const receipts=["planner","client"].map(side=>({id:"amendment-approval:e:8:1:"+side,action:side+"-confirmed",recorded_at:5,payload:JSON.stringify({baseRevision:8,revision:1,reason:draft.reason,patch,evidence:side==="client"?"Email acceptance":""})}));
 const r=releaseCandidate(base,draft,history,event,receipts,{allowTiming:true});
 assert.equal(r.ok,true);assert.equal(r.nextEvent.calc.lunchStart,"12:30");assert.deepEqual(r.nextEvent.waiterShifts,event.waiterShifts);assert.deepEqual(r.nextEvent.po,event.po);assert.equal(event.calc.lunchStart,"12:00");
 assert.equal(releaseCandidate(base,draft,history,event,receipts).ok,false);
});
