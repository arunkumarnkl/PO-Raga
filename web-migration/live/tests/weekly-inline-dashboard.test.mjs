import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import "../public/planning-engine.mjs";
import "../public/planning-method.mjs";
import "../public/planning-import.mjs";

const E=globalThis.WeeklyPlanning,W=globalThis.WeeklyImport;
const planning=readFileSync(new URL("../public/planning.mjs",import.meta.url),"utf8");
const backend=readFileSync(new URL("../weekly-planning.mjs",import.meta.url),"utf8");
const styles=readFileSync(new URL("../public/planning.css",import.meta.url),"utf8");
const worker=readFileSync(new URL("../worker.mjs",import.meta.url),"utf8");

test("A weekly drag reassignment changes the planning period but never the event date",()=>{
 const event=E.blankEvent("event-a","first","2026-11-03",{});
 const state={events:[event],plans:[
  {id:"first",start:"2026-11-02",end:"2026-11-08"},
  {id:"second",start:"2026-11-09",end:"2026-11-15"}
 ]};
 E.moveEvent(state,"event-a","second");
 assert.equal(event.planId,"second");
 assert.equal(event.date,"2026-11-03");
});

test("Event Sheet event names use explicit approved merge fields",()=>{
 const event=E.blankEvent("event-b","first","2026-11-03",{});
 const sheet={eventName:"Example Wedding",brideName:"",groomName:"",sessions:{},times:{},service:{},barCount:null,shifts:[]};
 const fields=W.eventSheetFields(event,sheet);
 assert.equal(fields.find(f=>f.id==="title")?.value,"Example Wedding");
 assert.equal(W.mergeEventSheet(event,sheet,{}).changed,false);
 const reviewed=W.mergeEventSheet(event,sheet,{title:"Example Wedding"});
 assert.equal(reviewed.event.title,"Example Wedding");
 assert.equal(event.title,"");
});

test("Manual Event form is inline, compact and does not repeat names or phone fields",()=>{
 const add=planning.slice(planning.indexOf("function editEvent(existing)"),planning.indexOf("function move(e)"));
 assert.match(add,/inlineEventForm\(/);
 assert.match(add,/field\("venueName"/);
 assert.match(add,/field\("venueLocation"/);
 assert.match(add,/select\("planner","Planner \/ contact on the day"/);
 assert.doesNotMatch(add,/field\("(?:title|brideName|groomName|dayPhone)"/);
 for(const key of ["Breakfast","Lunch","Reception","Dinner"])assert.ok(add.includes('name:"'+key+'",pax:""'));
 assert.match(add,/receptionPax\.dataset\.manual/);
 assert.match(add,/packageMorning/);
 assert.match(add,/cclgRequirement/);
});

test("One-off venue and packages persist through the planning server boundary",()=>{
 assert.match(backend,/temporaryVenues:temporaryVenues\.filter/);
 assert.match(backend,/location:txt\(v\.location,200\)/);
 assert.match(backend,/const newVenue=input\.newVenue/);
 assert.match(backend,/drinkPackages:Object\.hasOwn\(x,"drinkPackages"\)/);
 assert.match(worker,/plannerContactId:session\.planner_contact_id/);
 assert.match(planning,/const newVenue=candidateVenue/);
});

test("Dashboard and print source stay separate",()=>{
 assert.match(planning,/function planningDashboard\(/);
 assert.match(planning,/data-plan-drop/);
 assert.match(planning,/function weekShiftIcon\(/);
 assert.match(planning,/svg viewBox/);
 assert.match(planning,/planning-print-source/);
 assert.match(planning,/function printPlanning\(/);
 assert.match(planning,/querySelector\("table\.weekly"\)/);
 assert.match(styles,/\.planning-print-source\{display:none!important\}/);
});


test("Word Event Sheet extraction recognises event name and breakfast headcount",()=>{
 const sheet=W.extractEventSheet([[["Event Date: 25/11/2026"],["Venue: Example Venue"],["Event Name: Test Celebration"],["Heads: Breakfast: 120\\nDinner: 180"]]]);
 assert.equal(sheet.date,"2026-11-25");
 assert.equal(sheet.eventName,"Test Celebration");
 assert.equal(sheet.sessions.Breakfast?.pax,120);
 assert.equal(sheet.sessions.Dinner?.pax,180);
});


test("Dashboard row order uses date then natural Event No order",()=>{
 const start=planning.indexOf("function sortPlanningEvents(");
 const end=planning.indexOf("function planningDashboard(",start);
 assert.ok(start>=0&&end>start,"sort helper must exist");
 const sort=new Function(planning.slice(start,end)+"; return sortPlanningEvents;")();
 const rows=[
  {id:"e-4",date:"2026-11-26",no:"2"},
  {id:"e-3",date:"2026-11-25",no:"10"},
  {id:"e-1",date:"2026-11-25",no:"1"},
  {id:"e-2",date:"2026-11-25",no:"2"}
 ];
 assert.deepEqual(sort(rows).map(e=>e.id),["e-1","e-2","e-3","e-4"]);
 assert.equal(rows[0].id,"e-4","sorting must not mutate the original event collection");
});

test("Dashboard uses highlighted day groups and one table row per event",()=>{
 assert.match(planning,/planning-day-heading/);
 assert.match(planning,/planning-day-table/);
 assert.match(planning,/planning-event-row/);
 assert.match(planning,/data-event-number/);
 assert.match(planning,/dayEvents\.map\(row\)/);
 assert.match(planning,/planningDashboard\(es,active\)/);
 assert.match(styles,/\.planning-day-heading\{[^}]*border-left:4px solid/);
 assert.match(styles,/\.planning-day-table/);
});
