import test from "node:test";
import assert from "node:assert/strict";
import "../public/planning-engine.mjs";
import "../public/planning-method.mjs";
import {staffingShiftSuggestion,staffingSessionSuggestions} from "../public/staffing-summary.mjs";
const M=globalThis.WeeklyMethod;
const event=(...scopes)=>({sessions:[{name:"Breakfast",pax:600},{name:"Lunch",pax:310},{name:"Dinner",pax:190}],staffing:{},approvedDrinksPackages:{scopes},calc:{lunchStart:"13:15",lunchEnd:"15:00",receptionStart:"17:15",barClose:"00:30",dessertEnd:"22:00"}});
const lunch={type:"soft",sessions:["Lunch"],packageId:"standard-soft"},dinner={type:"alcohol",sessions:["Dinner"]};
const suggest=e=>M.staffingSuggestions({},e,{rows:[]}).bar;
const bar=e=>staffingShiftSuggestion(M,e,"Bar staff",suggest(e).count);
test("Shared lunch and evening bar takes peak and deducts one unpaid break",()=>{
 const e=event(lunch,dinner),r=suggest(e),x=bar(e);
 assert.deepEqual([r.pax,r.count,x.start,x.end,x.breakMinutes],[310,3,"11:45","00:30",30]);
 assert.deepEqual(staffingSessionSuggestions(M,e,{bar:r}).bar,["—",3,2]);
 assert.equal(M.actualShift(x).minutes,3*735);
});
test("Lunch only, evening only, no drinks, table only and breakfast",()=>{
 for(const type of ["soft","alcohol"]){
  const e=event({...lunch,type});assert.equal(bar(e).end,"15:00");assert.equal(bar(e).breakMinutes,0);
  assert.equal(suggest(event({...dinner,type})).count,2);
 }
 for(const packageId of ["no-drinks","table-only"])assert.equal(suggest(event({...lunch,packageId})).count,null);
 assert.equal(suggest(event({...lunch,sessions:["Breakfast"]})).count,null);
 const lunchOnly=event(lunch),before=suggest(lunchOnly).basis;
 lunchOnly.sessions[2].pax=900;
 assert.equal(suggest(lunchOnly).basis,before);
 const e=event();delete e.approvedDrinksPackages;e.drinkPackages={"Breakfast + Lunch":{base:"Soft Drink Package"},Dinner:{alcohol:true}};
 assert.equal(bar(e).breakMinutes,30);
});
test("Four reception roles start before reception and stop at dessert or six hours",()=>{
 for(const role of ["Hostess","Mixologist","Butler","Wine waiter"]){
  const e=event(lunch,dinner),shift=()=>staffingShiftSuggestion(M,e,role,1);
  assert.equal(shift().start,"16:45");assert.equal(shift().end,"22:00");
  e.calc.dessertEnd="23:30";assert.equal(shift().end,"22:45");
  e.calc.receptionStart="21:00";e.calc.dessertEnd="01:00";assert.equal(shift().end,"01:00");
  delete e.calc.receptionStart;assert.equal(shift().start,"");
 }
});

import {barCoverage} from "../public/staffing-summary.mjs";
test("Lunch-only fixed thresholds leave evening bands separate",()=>{
 for(const [pax,qty] of [[1,2],[250,2],[251,3],[350,3],[351,3],[400,3],[401,4],[500,4],[501,5],[700,6],[701,7]]){
  const e=event(lunch,dinner);e.sessions[1].pax=pax;
  const r=suggest(e);assert.equal(r.lunchCount,qty);assert.equal(r.eveningCount,2);
 }
});
test("Live bar cover follows edits, handovers, add-ons and overnight closes",()=>{
 const e=event(lunch,dinner);e.sessions[1].pax=200;e.sessions[2].pax=320;
 const r=suggest(e),shift=bar(e),rows=[{...shift,count:2}];
 const calc=()=>barCoverage(r,e.calc,shift,rows);
 assert.equal(calc().lunch.missing,0);assert.equal(calc().evening.missing,1);
 rows.push({count:1,start:"15:00",end:"00:30",finance:true});
 assert.equal(calc().evening.missing,1);
 rows[1].finance=false;assert.equal(calc().evening.missing,0);
 rows[0].end="22:30";assert.deepEqual(calc().evening,{min:1,missing:2,time:"22:30"});
 rows[0].start="12:30";assert.equal(calc().lunch.missing,2);
});
