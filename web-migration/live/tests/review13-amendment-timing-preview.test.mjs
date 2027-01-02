import test from "node:test";
import assert from "node:assert/strict";
import {classifyTimingAmendment,previewAmendmentTiming} from "../event-amendment-timing-preview.mjs";
import {projectSharedTimings} from "../event-timing-model.mjs";
const event={"id":"e","sessions":[{"name":"Dinner","hall":"Main"},{"name":"Reception","hall":"Foyer"}],"calc":{"dinnerStart":"19:00","dinnerFinish":"23:00"},"barShifts":[{"start":"16:00","end":"00:00"}]},before=[{"session":"Dinner","hall":"Main","activity":"Dinner service","start":"19:00","end":"21:00"},{"session":"Reception","hall":"Foyer","activity":"Bar service","start":"17:00","end":"18:30"},{"activity":"Speech","session":"Dinner","hall":"Main","start":"20:00","end":"20:15"}],after=[{"session":"Dinner","hall":"Main","activity":"Dinner service","start":"19:30","end":"21:00"},{"session":"Reception","hall":"Foyer","activity":"Bar service","start":"17:00","end":"00:30","endDay":1},{"activity":"Speech","session":"Dinner","hall":"Main","start":"20:00","end":"20:15"}];
test("structured meal and bar changes are mapped separately without changing existing records",()=>{
 const original={itinerary:before},proposal={itinerary:after};
 const snapshot=JSON.stringify([event,original,proposal]),p=previewAmendmentTiming(event,original,proposal);
 assert.equal(p.changes.length,2);assert.equal(p.blockers.length,0);
 assert.equal(p.planningPreview.calc.dinnerServiceStart,"19:30");
 assert.equal(p.planningPreview.calc.dinnerStart,"19:00");
 assert.equal(p.planningPreview.calc.dinnerFinish,"23:00");
 assert.equal(p.planningPreview.barSessionTimings[0].endDay,1);
 assert.equal(JSON.stringify([event,original,proposal]),snapshot);
});
test("unmapped, ambiguous or unconfirmed edits never become an automatic timing mapping",()=>{
 assert.equal(classifyTimingAmendment(event,before,[before[0],before[1],{...before[2],start:"20:05"}]).blockers[0].reason,"ACTIVITY_TIMING_NOT_MAPPED");
 assert.equal(classifyTimingAmendment(event,before,[after[0],{...after[1],endDay:0},after[2]]).blockers[0].reason,"INVALID_OR_UNCONFIRMED_INTERVAL");
 assert.equal(classifyTimingAmendment(event,before,before.slice(0,2)).blockers[0].reason,"ITINERARY_ROW_ADDED_OR_REMOVED");
 assert.ok(classifyTimingAmendment(event,[...before,before[0]],[...after,before[0]]).blockers.some(x=>x.reason==="AMBIGUOUS_SERVICE_ROWS"));
});
test("guest arrival is not venue access time",()=>{
 const r=projectSharedTimings({...event,arrivalTime:"11:00",calc:{...event.calc,accessTime:"12:00"}},{itinerary:[{activity:"Guest arrival",start:"16:00"}]});
 assert.equal(r.guestArrival,"16:00");assert.equal(r.accessTime,"12:00");
 assert.equal(projectSharedTimings({...event,arrivalTime:"16:00"}).accessTime,"");
});
