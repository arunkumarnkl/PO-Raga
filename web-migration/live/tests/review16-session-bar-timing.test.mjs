import test from "node:test";
import assert from "node:assert/strict";
import {prepareBarTiming,projectBarSessionTimings} from "../event-timing-model.mjs";
import {readFileSync} from "node:fs";
const event={"id":"e","sessions":[{"name":"Reception","hall":"Foyer"},{"name":"Dinner","hall":"Main"}],"calc":{"barOpen":"17:00","barClose":"23:00","dinnerStart":"19:00"},"barShifts":[{"start":"16:30","end":"23:30"}],"po":{"status":"Issued"},"dispatch":"Printed"};
const sheet={"itinerary":[{"activity":"Dinner service","session":"Dinner","start":"19:00","end":"21:00","hall":"Main"}]};
test("session bar timings are independent and optional; preserve legacy calculations and issued records",()=>{
 assert.ok(projectBarSessionTimings(event,sheet).every(x=>x.status==="not-set"));
 const a=prepareBarTiming(event,sheet,{session:"Reception",start:"17:00",end:"18:30",endDay:0});
 const b=prepareBarTiming(a.event,a.sheet,{session:"Dinner",start:"19:30",end:"00:30",endDay:1});
 assert.equal(a.ok,true);assert.equal(b.ok,true);
 assert.equal(b.event.barSessionTimings[0].end,"18:30");
 assert.equal(projectBarSessionTimings(b.event,b.sheet)[1].candidate.endDay,1);
 assert.deepEqual(b.event.calc,event.calc);assert.deepEqual(b.event.barShifts,event.barShifts);
 assert.deepEqual(b.event.po,event.po);assert.equal(b.event.dispatch,event.dispatch);
 assert.deepEqual(b.sheet.itinerary[0],sheet.itinerary[0]);
 assert.equal(prepareBarTiming(b.event,b.sheet,{session:"Dinner",start:"19:30",end:"00:30",endDay:1}).changed,false);
 assert.equal(projectBarSessionTimings(b.event,{itinerary:[]})[1].status,"unlinked");
});
test("overnight confirmation and hall conflict protection",()=>{
 assert.equal(prepareBarTiming(event,sheet,{session:"Dinner",start:"19:30",end:"00:30",endDay:0}).ok,false);
 const a=prepareBarTiming(event,sheet,{session:"Dinner",start:"19:30",end:"00:30",endDay:1});
 const moved={...a.event,sessions:[{name:"Dinner",hall:"Other"}]};
 assert.equal(projectBarSessionTimings(moved,a.sheet)[0].status,"conflict");
 assert.equal(prepareBarTiming(moved,a.sheet,{session:"Dinner",start:"19:30",end:"00:30",endDay:1}).error,"BAR_HALL_REVIEW_REQUIRED");
});
test("ordinary Planning writes preserve server-managed bar timings and timing editor uses guarded endpoint",()=>{
 const planning=readFileSync(new URL("../weekly-planning.mjs",import.meta.url),"utf8");
 const ui=readFileSync(new URL("../public/operations-workspaces.mjs",import.meta.url),"utf8");
 assert.ok(planning.includes("Array.isArray(old?.barSessionTimings)?{barSessionTimings:old.barSessionTimings}"));
 assert.ok(ui.includes('kind:row.dataset.sharedTimingKind==="bar"?"bar":"meal"'));
});
