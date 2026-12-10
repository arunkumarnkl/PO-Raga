import test from "node:test";
import assert from "node:assert/strict";
import {prepareOperationalSchedule,operationalTimingIssues,projectSharedTimings} from "../event-timing-model.mjs";
const event={id:"sample",sessions:[{name:"Breakfast",pax:100,hall:"Foyer"},{name:"Reception",pax:200,hall:"Ballroom"},{name:"Dinner",pax:240,hall:"Ballroom"}],calc:{}};
const schedule={access:"05:00",meals:[{session:"Breakfast",start:"08:30",end:"09:15"},{session:"Reception",start:"18:00",end:"19:30"},{session:"Dinner",start:"19:30",end:"23:00"}],bars:[{session:"Breakfast",required:false},{session:"Reception",required:true,start:"18:00",end:"19:30"},{session:"Dinner",required:true,start:"19:30",end:"00:45"}],lastOrders:"00:30"};
test("A continuous same-hall bar records one visible service and one final overnight last order",()=>{
 const r=prepareOperationalSchedule(event,{},schedule);assert.equal(r.ok,true);
 assert.equal(r.event.calc.barOpen,"18:00");assert.equal(r.event.calc.barClose,"00:45");assert.equal(r.event.calc.barLastOrders,"00:30");
 assert.equal(r.sheet.itinerary.filter(x=>x.activity==="Bar service"&&!x.hidden).length,1);
 assert.deepEqual(r.sheet.itinerary.filter(x=>x.activity==="Bar last orders").map(x=>[x.session,x.start]),[["Dinner","00:30"]]);
 assert.deepEqual(operationalTimingIssues(r.event,r.sheet),[]);
 assert.equal(projectSharedTimings(r.event,r.sheet).eventBar.status,"valid");
});
test("Separate halls retain separate bar services, with Last Orders only at the final bar",()=>{
 const e={...event,sessions:event.sessions.map(x=>x.name==="Reception"?{...x,hall:"Foyer"}:x)};
 const r=prepareOperationalSchedule(e,{},schedule);assert.equal(r.ok,true);
 assert.equal(r.sheet.itinerary.filter(x=>x.activity==="Bar service"&&!x.hidden).length,2);
 assert.equal(r.sheet.itinerary.filter(x=>x.activity==="Bar last orders")[0].session,"Dinner");
 assert.deepEqual(operationalTimingIssues(r.event,r.sheet),[]);
});
test("No-bar event has no bar interval or Last Orders, but meals and supplier access remain mandatory",()=>{
 const input={...schedule,bars: schedule.bars.map(x=>({session:x.session,required:false})),lastOrders:""};
 const r=prepareOperationalSchedule(event,{},input);assert.equal(r.ok,true);
 assert.equal(r.event.barSessionTimings.length,0);assert.equal(r.sheet.itinerary.some(x=>x.activity==="Bar service"||x.activity==="Bar last orders"),false);
 assert.deepEqual(operationalTimingIssues(r.event,r.sheet),[]);
 assert.equal(prepareOperationalSchedule(event,{}, {...input,lastOrders:"22:00"}).ok,false);
});
test("Missing or invalid timing and changed sessions fail closed",()=>{
 for(const input of [{...schedule,access:""},{...schedule,meals:schedule.meals.slice(1)},{...schedule,lastOrders:"01:00"},{...schedule,lastOrders:""},{...schedule,bars:schedule.bars.slice(1)}])assert.equal(prepareOperationalSchedule(event,{},input).ok,false);
 const r=prepareOperationalSchedule(event,{},schedule);
 assert.ok(operationalTimingIssues({...r.event,sessions:r.event.sessions.map(x=>x.name==="Dinner"?{...x,hall:"Other"}:x)},r.sheet).length);
 assert.ok(operationalTimingIssues({...r.event,calc:{...r.event.calc,barClose:"01:00"}},r.sheet).length);
 assert.ok(operationalTimingIssues(r.event,{...r.sheet,itinerary:r.sheet.itinerary.filter(x=>x.activity!=="Supplier access")}).length);
});
test("Custom sessions retain confirmed timings without inventing a legacy staffing mapping",()=>{
 const e={...event,sessions:[{name:"Brunch",pax:80,hall:"Foyer"}]};
 const input={access:"06:00",meals:[{session:"Brunch",start:"10:00",end:"11:30"}],bars:[{session:"Brunch",required:false}],lastOrders:""};
 const r=prepareOperationalSchedule(e,{},input);assert.equal(r.ok,true);
 assert.equal(r.event.customMealTimings[0].start,"10:00");assert.deepEqual(operationalTimingIssues(r.event,r.sheet),[]);
});
