import test from "node:test";
import assert from "node:assert/strict";
import {prepareMealTiming} from "../event-timing-model.mjs";
import {saveDraftMealTiming} from "../event-timing-save.mjs";
const event={"id":"event-a","hall":"Main","sessions":[{"name":"Lunch"}],"calc":{"lunchStart":"12:00","lunchEnd":"14:00","tableService":true},"waiterShifts":[{"start":"10:00","end":"17:00"}],"staffing":{"status":"Confirmed"},"po":{"status":"Issued"},"dispatch":"Printed"};
const sheet={"itinerary":[{"session":"Lunch","activity":"Lunch service","start":"12:30","end":"14:00","notes":"keep"},{"activity":"Speech","session":"Lunch","start":"13:00","end":"13:15"}],"menus":[{"session":"Lunch"}]};
const input={"session":"Lunch","start":"12:15","end":"14:30","endDay":0};
test("confirmed draft meal timing changes both sources without changing manual allocations or issued records",()=>{
 const before=JSON.stringify([event,sheet]),r=prepareMealTiming(event,sheet,input);
 assert.equal(r.ok,true);assert.equal(r.event.calc.lunchStart,"12:15");assert.equal(r.sheet.itinerary[0].end,"14:30");
 assert.deepEqual(r.event.waiterShifts,event.waiterShifts);assert.deepEqual(r.event.po,event.po);assert.equal(r.event.dispatch,event.dispatch);
 assert.deepEqual(r.sheet.itinerary[1],sheet.itinerary[1]);assert.deepEqual(r.sheet.menus,sheet.menus);
 assert.equal(JSON.stringify([event,sheet]),before);assert.equal(prepareMealTiming(r.event,r.sheet,input).changed,false);
});
test("ambiguous sessions, invalid times and incomplete overnight mappings are rejected",()=>{
 assert.equal(prepareMealTiming(event,{itinerary:[sheet.itinerary[0],sheet.itinerary[0]]},input).error,"DUPLICATE_MEAL_TIMINGS");
 assert.equal(prepareMealTiming(event,sheet,{...input,endDay:1}).error,"OVERNIGHT_SAVE_NOT_READY");
 assert.equal(prepareMealTiming(event,sheet,{...input,end:"11:00"}).error,"INVALID_MEAL_TIMING");
 assert.equal(prepareMealTiming(event,sheet,{...input,session:"Dinner"}).error,"SESSION_TIMING_MAPPING_NOT_READY");
});
test("stale and approved drafts reject before database writes",async()=>{
 const db={prepare(){throw Error("unexpected DB access")}};
 const rec={revision:5,data:{events:[event]}},prior={revision:3,status:"Draft",payload:JSON.stringify(sheet),planner_approved_at:null,client_approved_at:null};
 const req={...input,confirm:true,expectedPlanningRevision:5,expectedSheetRevision:3};
 assert.equal((await saveDraftMealTiming(db,rec,event,prior,{...req,expectedPlanningRevision:4},"actor")).error,"TIMING_REVISION_CONFLICT");
 assert.equal((await saveDraftMealTiming(db,rec,event,{...prior,status:"Final"},req,"actor")).error,"TIMING_APPROVED_REVISION_LOCKED");
 assert.equal((await saveDraftMealTiming(db,rec,event,{...prior,client_approved_at:1},req,"actor")).error,"TIMING_APPROVED_REVISION_LOCKED");
 assert.equal((await saveDraftMealTiming(db,rec,event,prior,{...req,confirm:false},"actor")).error,"TIMING_CONFIRMATION_REQUIRED");
});
