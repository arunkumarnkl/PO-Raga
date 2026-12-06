import test from "node:test";
import assert from "node:assert/strict";
import {menuMealStarts,mealServiceMatches,fillMealStarts,inferOvernightFinish,combinedRunSheet,integratedItinerary,sortIntegratedItinerary,applyItineraryToSnapshot} from "../public/run-sheet-model.mjs";
test("Menu times fill only the matching empty meal-service row",()=>{
 const starts=menuMealStarts([{session:"Dinner",course:"Starter",time:"19:30"},{session:"Dinner",course:"Main Course",time:"20:15"},{session:"Lunch",course:"Single Menu",time:"12:30"}]);
 const rows=[{session:"Dinner",activity:"Dinner service",start:"",end:"00:30"},{session:"Dinner",activity:"Speeches",start:"",end:""},{session:"Lunch",activity:"Lunch service",start:"12:00",end:"14:00"}];
 const result=fillMealStarts(rows,starts);
 assert.equal(result.rows[0].start,"19:30");assert.equal(result.rows[0].endDay,1);
 assert.equal(result.rows[1].start,"");assert.equal(result.rows[2].start,"12:00");
 assert.equal(rows[0].start,"");assert.equal(result.warnings.length,1);
 assert.equal(mealServiceMatches({session:"Dinner",activity:"Dinner service"},"Dinner"),true);
});
test("Explicit meal time takes precedence and missing timing is never fabricated",()=>{
 assert.deepEqual(menuMealStarts([{session:"Dinner",course:"Starter",time:"19:00"},{session:"Dinner",course:"Single Menu",time:"19:30"},{session:"Lunch",course:"Single Menu",time:""}]),[{session:"Dinner",start:"19:30"}]);
 assert.deepEqual(menuMealStarts([],{sessions:[{name:"Dinner",time:"20:00"},{name:"Lunch",time:""}]}),[{session:"Dinner",start:"20:00"}]);
});
test("Overnight finishes are detected without inventing a finish or treating equal times as next day",()=>{
 for(const [a,b,expected] of [["23:30","00:15",true],["20:00","01:00",true],["09:00","11:00",false],["20:00","20:00",false],["","00:15",false],["24:00","00:15",false]])assert.equal(inferOvernightFinish(a,b),expected);
});
test("Duplicate service rows remain unchanged pending review",()=>{
 const rows=[{session:"Dinner",activity:"Dinner service",start:""},{session:"Dinner",activity:"Dinner",start:""}];
 const result=fillMealStarts(rows,[{session:"Dinner",start:"19:30"}]);
 assert.deepEqual(result.rows,rows);assert.equal(result.warnings.length,1);
});
test("Final itinerary does not project unapproved source menu starts",()=>{
 const e={sessions:[{name:"Dinner"}]},data={itinerary:[{session:"Dinner",activity:"Dinner service",start:"",end:""}],menus:[{session:"Dinner",course:"Single Menu",time:"19:00"}]};
 assert.equal(combinedRunSheet(e,{status:"Final",data}).rows[0].start,"");
 const draft=combinedRunSheet(e,{status:"Draft",data});
 assert.ok(draft.rows.some(r=>r.activity==="Dinner service"&&r.start==="19:00"));
});

test("Missing meal itinerary rows appear immediately, without duplicate generic service or guessed finish",()=>{
 const draft=combinedRunSheet({sessions:[{name:"Dinner",hall:"Hall B"}]},{status:"Draft",data:{menus:[{session:"Dinner",course:"Single Menu",time:"20:00"}],itinerary:[]}});
 assert.equal(draft.rows.length,1);assert.equal(draft.rows[0].activity,"Dinner service");assert.equal(draft.rows[0].start,"20:00");assert.equal(draft.rows[0].hall,"Hall B");assert.equal(draft.rows[0].end,"");
});
test("Existing overnight itinerary rows infer next day even when no flag was saved",()=>{
 const draft=combinedRunSheet({}, {status:"Draft",data:{itinerary:[{activity:"Bar",start:"22:00",end:"01:00"}]}});
 assert.equal(draft.rows[0].endDay,1);assert.deepEqual(draft.warnings,[]);
});

const linkedSessions=[{name:"Dinner",hall:"Hall B",pack:"Full"}];
const linkedSnapshot={sessions:[{id:"d",name:"Dinner",time:"19:00",courseTimes:{Starter:"19:30",Dessert:"22:00"}}],items:[{id:"one",sessionId:"d",menuCourse:"Starter"},{id:"two",sessionId:"d",menuCourse:"Dessert"}]};
test("integrated meal, course and applicable bar rows are linked once and retain the correct hall",()=>{
 const initial=[{activity:"Dinner service",session:"Dinner",start:"18:45",end:"23:45"},{activity:"Speeches",session:"Dinner",start:"21:00",end:"21:15"}];
 const rows=integratedItinerary(initial,linkedSessions,{snapshot:linkedSnapshot,preferMenu:true});
 assert.equal(rows.length,5);
 assert.equal(rows.find(r=>r.activity==="Dinner service").start,"19:00");
 assert.equal(rows.find(r=>r.activity==="Bar service").hall,"Hall B");
 assert.equal(rows.find(r=>r.activity==="Starter service").start,"19:30");
 assert.equal(rows.find(r=>r.activity==="Speeches").start,"21:00");
 assert.deepEqual(integratedItinerary(rows,linkedSessions,{snapshot:linkedSnapshot,preferMenu:true}),rows);
});
test("linked itinerary edits can be projected back to menu times without modifying dishes or the input snapshot",()=>{
 const rows=integratedItinerary([],linkedSessions,{snapshot:linkedSnapshot});
 rows.find(r=>r.activity==="Dinner service").start="20:00";
 rows.find(r=>r.activity==="Starter service").start="20:15";
 const projected=applyItineraryToSnapshot(linkedSnapshot,rows);
 assert.equal(projected.sessions[0].time,"20:00");
 assert.equal(projected.sessions[0].courseTimes.Starter,"20:15");
 assert.equal(linkedSnapshot.sessions[0].time,"19:00");
 assert.deepEqual(projected.items,linkedSnapshot.items);
 const reflected=integratedItinerary(rows,linkedSessions,{snapshot:projected,preferMenu:true});
 assert.equal(reflected.find(r=>r.activity==="Starter service").start,"20:15");
});
test("hidden linked course stays linked but is excluded from the printed itinerary",()=>{
 const rows=integratedItinerary([],linkedSessions,{snapshot:linkedSnapshot});
 rows.find(r=>r.activity==="Starter service").hidden=true;
 const result=combinedRunSheet({sessions:linkedSessions},{status:"Draft",data:{itinerary:rows},menuReview:{saved:{snapshot:linkedSnapshot}}},{menuState:"draft"});
 assert.equal(result.rows.some(r=>r.activity==="Starter service"),false);
 assert.equal(rows.filter(r=>r.activity==="Starter service").length,1);
});
test("overnight activities sort after evening rows and next-day marker is inferred",()=>{
 const rows=sortIntegratedItinerary([{activity:"Clear down",start:"00:15",end:"00:30"},{activity:"Bar",start:"19:00",end:"01:00"},{activity:"Dessert",start:"22:00",end:"22:30"},{activity:"Arrival",start:"09:00",end:"10:00"},{activity:"Unknown",start:"",end:""}]);
 assert.deepEqual(rows.map(r=>r.activity),["Arrival","Bar","Dessert","Clear down","Unknown"]);
 assert.equal(rows[1].endDay,1);
 assert.equal(rows[3].endDay,undefined);
});
