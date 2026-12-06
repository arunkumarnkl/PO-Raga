import test from "node:test";
import assert from "node:assert/strict";
import {menuMealStarts,mealServiceMatches,fillMealStarts,inferOvernightFinish,combinedRunSheet} from "../public/run-sheet-model.mjs";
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
