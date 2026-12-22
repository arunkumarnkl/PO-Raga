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
