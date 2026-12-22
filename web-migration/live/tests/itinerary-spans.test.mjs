import test from "node:test";
import assert from "node:assert/strict";
import {itinerarySpans} from "../public/run-sheet-model.mjs";
test("Time cells share equal intervals without combining activity details",()=>{
 const a={start:"19:00",end:"21:00",hall:"A"};
 const rows=[a,{...a,hall:"B"},a,{...a,end:"22:00"},a,{...a,startDay:1},{},{}];
 assert.deepEqual(itinerarySpans(rows),[3,0,0,1,1,1,1,1]);
 assert.equal(rows[1].hall,"B");
 assert.deepEqual(itinerarySpans([{start:"20:00",end:"21:00"},{start:"20:00",end:"21:00",endDay:1}]),[1,1]);
});

import {eveningArrival} from "../public/run-sheet-model.mjs";
test("Evening arrival is optional, unique and uses the dinner hall without guessing a time or owner",()=>{
 const b={name:"Breakfast",pax:40},l={name:"Lunch",pax:100},d={name:"Dinner",hall:"East",pax:120};
 for(const meals of [[b,l],[d],[l,{...d,pax:0}]])assert.equal(eveningArrival(meals,[]),null);
 for(const meals of [[b,d],[l,d],[b,l,d]]){
  const entry=eveningArrival(meals,[]);
  assert.equal(entry.hall,"East");
  assert.equal(entry.start,"");
  assert.equal(entry.team,"");
  assert.equal(eveningArrival(meals,[entry]),null);
  assert.equal(eveningArrival(meals,[{activity:"Evening guest arrival"}]),null);
 }
});
