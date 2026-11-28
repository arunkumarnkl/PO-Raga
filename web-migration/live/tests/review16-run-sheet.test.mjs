import test from "node:test";
import assert from "node:assert/strict";
import {combinedRunSheet,runSheetFinish} from "../public/run-sheet-model.mjs";
const event={"sessions":[{"name":"Dinner","hall":"Main"}]};
const sheet={"status":"Draft","data":{"itinerary":[{"start":"23:30","end":"01:00","endDay":1,"activity":"Bar service","session":"Dinner"},{"start":"19:00","end":"19:30","activity":"Starter service","session":"Dinner"},{"activity":"Untimed"}],"menus":[{"session":"Dinner","course":"Starter","time":"19:00"},{"session":"Dinner","course":"Dessert","time":"21:00"}]}};
test("saved chronology preserves source data and untimed rows, deduplicates and marks overnight finish",()=>{
 const before=JSON.stringify(sheet),r=combinedRunSheet(event,sheet);
 assert.deepEqual(r.rows.map(x=>x.activity),["Starter service","Dessert service","Bar service","Untimed"]);
 assert.equal(runSheetFinish(r.rows[2]),"01:00 (+1 day)");
 assert.equal(r.rows[1].end,"");assert.equal(JSON.stringify(sheet),before);
 assert.equal(combinedRunSheet(event,sheet,{includeCourses:false}).rows.length,3);
});
test("native course times must be explicit; never infer individual courses from general meal time",()=>{
 const native={"status":"Draft","data":{"itinerary":[{"start":"23:30","end":"01:00","endDay":1,"activity":"Bar service","session":"Dinner"},{"start":"19:00","end":"19:30","activity":"Starter service","session":"Dinner"},{"activity":"Untimed"}],"menus":[{"session":"Dinner","course":"Starter","time":"19:00"},{"session":"Dinner","course":"Dessert","time":"21:00"}]},"menuReview":{"saved":{"snapshot":{"sessions":[{"id":"d","name":"Dinner","time":"18:30","courseTimes":{"Dessert":"21:30"}}],"items":[{"sessionId":"d","menuCourse":"Starter"},{"sessionId":"d","menuCourse":"Dessert"},{"sessionId":"d","menuCourse":"Dessert"}]}}}};
 const r=combinedRunSheet(event,native,{menuState:"draft"});
 assert.equal(r.rows.filter(x=>x.source==="Saved Menu Studio").length,1);
 assert.equal(r.rows.find(x=>x.source==="Saved Menu Studio").start,"21:30");
 assert.ok(!r.rows.some(x=>x.start==="18:30"));
 const final={...native,status:"Final"};
 assert.equal(combinedRunSheet(event,final,{menuState:"draft"}).rows.length,3);
 assert.ok(combinedRunSheet(event,{...final,menuReview:{...native.menuReview,locked:true,approvalStatus:"Final"}},{menuState:"draft"}).rows.some(x=>x.source==="Pinned Menu Studio"));
});
test("different course timings remain visible and flagged",()=>{
 const r=combinedRunSheet(event,{...sheet,data:{...sheet.data,menus:[{session:"Dinner",course:"Starter",time:"19:15"}]}});
 assert.ok(r.rows.some(x=>x.review));assert.ok(r.warnings.length);
});
