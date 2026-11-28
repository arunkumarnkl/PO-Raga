import test from "node:test";
import assert from "node:assert/strict";
import {prepareMealTiming,projectSharedTimings} from "../event-timing-model.mjs";
for(const name of ["Breakfast","Lunch","Reception","Dinner","Hi Tea","Late Night Snack"]){
 test(name+" confirmed overnight roundtrip without changing shifts or dinner course/clearance",()=>{
  const event={sessions:[{name}],calc:{dinnerStart:"19:30",dessertEnd:"21:00",dinnerFinish:"21:30"},waiterShifts:[{start:"17:00",end:"02:00"}]};
  const before=JSON.stringify(event),r=prepareMealTiming(event,{itinerary:[]},{session:name,start:"23:30",end:"01:00",endDay:1});
  assert.equal(r.ok,true);assert.equal(projectSharedTimings(r.event,r.sheet).sessions[0].candidate.endDay,1);
  assert.equal(projectSharedTimings(r.event,r.sheet).sessions[0].status,"valid");
  assert.equal(JSON.stringify(event),before);assert.deepEqual(r.event.waiterShifts,event.waiterShifts);
  assert.equal(r.event.calc.dinnerStart,"19:30");assert.equal(r.event.calc.dinnerFinish,"21:30");
  const same=prepareMealTiming(r.event,r.sheet,{session:name,start:"12:00",end:"14:00",endDay:0});
  assert.equal(same.ok,true);assert.equal(same.sheet.itinerary[0].endDay,undefined);
 });
}
test("overnight confirmation cannot be inferred from just a backwards clock",()=>{
 const event={sessions:[{name:"Lunch"}]};
 assert.equal(prepareMealTiming(event,{}, {session:"Lunch",start:"23:30",end:"01:00",endDay:0}).ok,false);
 assert.equal(prepareMealTiming(event,{}, {session:"Lunch",start:"10:00",end:"12:00",endDay:1}).ok,false);
});
