import test from "node:test";
import assert from "node:assert/strict";
import {clockMinutes,timingInterval,reportingBriefing,projectSharedTimings} from "../event-timing-model.mjs";
test("strict time validation and explicit rollover",()=>{
 assert.equal(clockMinutes("24:00"),null);
 assert.equal(timingInterval("12:00","14:00").minutes,120);
 assert.equal(timingInterval("23:30","01:00").status,"confirm-next-day");
 assert.equal(timingInterval("23:30","01:00",1).minutes,90);
 assert.equal(timingInterval("10:00","10:00").status,"invalid");
 assert.equal(timingInterval("12:00","").status,"missing");
});
test("briefing begins at reporting time and crosses midnight correctly",()=>{
 assert.deepEqual(reportingBriefing("23:45"),{report:"23:45",briefingStart:"23:45",dutyStart:"00:15",reportDay:0,dutyDay:1,briefingMinutes:30});
});
test("timing projection does not overwrite conflicts, shifts or clearance",()=>{
 const event={"date":"2026-12-05","hall":"Main","sessions":[{"name":"Lunch","hall":"Main"},{"name":"Dinner","hall":"Main"}],"calc":{"lunchStart":"12:00","lunchEnd":"14:00","dinnerStart":"19:00","dinnerFinish":"22:30"},"waiterShifts":[{"start":"10:00"}]};
 const sheet={"itinerary":[{"session":"Lunch","activity":"Lunch service","start":"12:30","end":"14:00","hall":"Main"},{"session":"Dinner","activity":"Dessert","start":"21:00","end":"22:00","hall":"Main"}]};
 const before=JSON.stringify([event,sheet]);
 const result=projectSharedTimings(event,sheet);
 assert.equal(result.sessions[0].status,"conflict");
 assert.equal(result.sessions[0].candidate,null);
 assert.equal(result.sessions[1].status,"missing");
 assert.equal(result.sessions[1].planning.end,"");
 assert.equal(result.manualShiftCount,1);
 assert.equal(JSON.stringify([event,sheet]),before);
 assert.equal(projectSharedTimings(event,{itinerary:[sheet.itinerary[0],sheet.itinerary[0]]}).sessions[0].status,"conflict");
});
