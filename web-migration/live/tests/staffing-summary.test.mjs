import test from "node:test";
import assert from "node:assert/strict";
import "../public/planning-engine.mjs";
import "../public/planning-method.mjs";
import {staffingSheetSummary,staffingSessionSuggestions,staffingShiftSuggestion} from "../public/staffing-summary.mjs";
const E=globalThis.WeeklyPlanning,M=globalThis.WeeklyMethod;
const event={id:"event",venueId:"venue",plannerId:"p1",arrivalTime:"10:00",sessions:[{name:"Dinner",pax:200}],calc:{eventFinish:"23:30",receptionStart:"17:00",barClose:"23:00"},staffing:{counts:{"Floor waiter":20,"Bar staff":4,"Chef":2,"Kitchen Porter":3},managerId:"m1",managerAssignments:[{managerId:"m2"}]},waiterShifts:[{count:20,start:"09:30",end:"23:30",breakMinutes:30}],barShifts:[{role:"Bar staff",count:4,start:"16:45",end:"23:00",breakMinutes:20}],specialShifts:[{role:"Kitchen Porter",count:3,start:"10:00",end:"22:00",breakMinutes:30}]};
const model={...M,staffingSuggestions:()=>({floor:{rows:[{name:"Table service",staff:20}]},bar:{count:4}}),usesSessionStaffBasis:()=>false};
test("Event summary uses only applicable floor/bar roles and assigned manager names, not rates or kitchen staffing",()=>{
 const state={people:[{id:"p1",name:"Planner",rate:99}],managers:[{id:"m1",name:"Manager One",rate:99},{id:"m2",name:"Manager Two",rate:99}]};
 const result=staffingSheetSummary(E,model,state,event);
 assert.equal(result.planner,"Planner");assert.deepEqual(result.managers,["Manager One","Manager Two"]);
 assert.deepEqual(result.rows.map(x=>x.role),["Floor Staff","Bar Staff"]);
 assert.deepEqual(result.rows[0].suggested,["—","—",20]);
 assert.equal(result.rows[0].breakMinutes,30);assert.equal(result.rows[0].start,"09:30");assert.equal(result.rows[0].suggestedTiming,false);
 assert.equal(JSON.stringify(result).includes("rate"),false);
});
test("Suggested times are not presented as actual allocations",()=>{
 const e={...event,waiterShifts:[],barShifts:[]};
 const r=staffingSheetSummary(E,model,{},e);
 assert.equal(r.rows[0].count,null);assert.equal(r.rows[0].breakMinutes,null);assert.equal(r.rows[0].suggestedTiming,true);
 assert.equal(r.rows[0].start,staffingShiftSuggestion(model,e,"Floor waiter",20).start);
 assert.deepEqual(staffingSessionSuggestions(model,e,model.staffingSuggestions()).bar,["—","—",4]);
});
