import assert from "node:assert/strict";
import {test} from "node:test";
import {groupPlanningEvents,REPORT_VIEWS} from "../public/planning-report.mjs";
const idList=group=>group.rows.map(row=>row.event.id);
const event=(id,date,data={})=>({id,date,no:id,sessions:[],...data});
test("Drinks reports group by actual sessions without counting an event twice in one package",()=>{
 const a=event("a","2026-11-24",{
  sessions:[{name:"Breakfast"},{name:"Lunch"},{name:"Dinner"}],
  drinkPackages:{"Breakfast + Lunch":{base:"Soft Drink Package"},Reception:{base:"No drinks",alcohol:true},Dinner:{base:"Table Drink Package",alcohol:true}}
 });
 const b=event("b","2026-11-03",{sessions:[{name:"Dinner"}],drinkPackages:{Dinner:{base:"Soft Drink Package"}}});
 const c=event("c","2026-11-02",{sessions:[{name:"Hi Tea"}]});
 const report=groupPlanningEvents([a,b,c],"packages");
 const by=name=>report.find(g=>g.label===name);
 assert.deepEqual(idList(by("Soft Drink Package")),["b","a"]);
 assert.deepEqual(by("Soft Drink Package").rows[1].details,["Breakfast","Lunch"]);
 assert.deepEqual(by("Alcohol Package").rows[0].details,["Dinner"],"Do not report Reception if there is no Reception session");
 assert.deepEqual(idList(by("Table Drink Package")),["a"]);
 assert.deepEqual(idList(by("Package not set")),["c"]);
});
test("Supplier reports deduplicate assignments, include finalized CCLG sources and filter by service",()=>{
 const a=event("a","2026-11-19",{drinkSupplier:"Example Supplier",bookings:{Linen:{supplier:"  EXAMPLE Supplier  "},CCG:{supplier:"Other Hire"}},
  cclg:{deliveries:[{source:"Other Hire"},{source:"Warehouse / Unit"},{source:"Warehouse"},{source:"Other Hire"},{source:"Venue provided"},{source:"Unassigned"}]}});
 const b=event("b","2026-11-03",{bookings:{Ice:{supplier:"Example Supplier"}}});
 const all=groupPlanningEvents([a,b],"suppliers");
 assert.deepEqual(all.map(g=>g.label),["Example Supplier","Other Hire","Raga-Unit"]);
 assert.deepEqual(idList(all[0]),["b","a"]);
 assert.deepEqual(all[0].rows[1].details,["Drinks","Linen"]);
 assert.deepEqual(all[1].rows[0].details,["CCLG"]);
 const linen=groupPlanningEvents([a,b],"suppliers",{service:"Linen"});
 assert.deepEqual(linen.map(g=>[g.label,idList(g)]),[["EXAMPLE Supplier",["a"]],["No supplier recorded",["b"]]]);
});
test("Planner, venue and staffing groupings distinguish identities and use only supplied events",()=>{
 const a=event("a","2026-11-04",{plannerId:"1",venueId:"venue-a",staffing:{teamId:"team-a"}});
 const b=event("b","2026-11-05",{plannerId:"2",venueId:"venue-a"});
 const c=event("c","2026-11-06");
 const directory={people:[{id:"1",name:"A Planner"},{id:"2",name:"A Planner"}],venues:[{id:"venue-a",name:"Example Hall"}],teams:[{id:"team-a",name:"Agency A"}]};
 const planners=groupPlanningEvents([a,b,c],"planners",directory);
 assert.deepEqual(planners.map(g=>[g.id,g.label,idList(g)]),[
  ["id:1","A Planner",["a"]],["id:2","A Planner",["b"]],["missing","Unassigned Co-Ordinator",["c"]]
 ]);
 assert.deepEqual(groupPlanningEvents([a],"planners",directory).flatMap(idList),["a"]);
 assert.deepEqual(groupPlanningEvents([a,b],"venues",directory).map(g=>[g.label,idList(g)]),[["Example Hall",["a","b"]]]);
 assert.deepEqual(groupPlanningEvents([a,b],"staffing",directory).map(g=>[g.label,idList(g)]),[["Agency A",["a"]],["No staffing agency assigned",["b"]]]);
});

test("Event type report groups saved categories and preserves missing data",()=>{
 const a=event("a","2026-11-04",{eventType:"Wedding"}),b=event("b","2026-11-05",{eventType:"Wedding"}),c=event("c","2026-11-06");
 assert.deepEqual(groupPlanningEvents([a,b,c],"event-types").map(g=>[g.label,idList(g)]),[["Wedding",["a","b"]],["Event type not set",["c"]]]);
});
test("Supplier report includes actual ice delivery allocation without duplicate events",()=>{
 const a=event("a","2026-11-04",{bookings:{Ice:{supplier:"Ice Co"}},ice:{deliveries:[{source:"Ice Co"},{source:"Warehouse"}]}});
 assert.deepEqual(groupPlanningEvents([a],"suppliers",{service:"Ice"}).map(g=>[g.label,idList(g),g.rows[0].details]),[["Ice Co",["a"],["Ice"]],["Raga-Unit",["a"],["Ice"]]]);
});

test("Reports exclude the duplicate weekly planning overview",()=>{assert.equal(REPORT_VIEWS.length,9);assert.equal(REPORT_VIEWS[0][0],"packages");assert.ok(!REPORT_VIEWS.some(([key])=>key==="overview"));});

import {reportEventIds,eventPlanningViewEvents} from "../weekly-planning.mjs";
import {defaults} from "../public/permissions.mjs";
test("Planner reports are server-scoped to explicit assignments, excluding drafts owned but not allotted",()=>{const rows=[{id:"mine",plannerId:"p"},{id:"other",plannerId:"q",ownerAccountId:"u"},{id:"draft",ownerAccountId:"u"}];const session={id:"u",role:"Standard user",policyRole:"Standard user",planner_contact_id:"p",permissions:defaults("Standard user")};assert.deepEqual(reportEventIds(rows,{role:"Planner",session}),["mine"]);assert.deepEqual(reportEventIds(rows,{role:"Planner",session:{...session,planner_contact_id:""}}),[]);assert.deepEqual(reportEventIds(rows,{role:"Planner",session:{...session,permissions:{...session.permissions,reports:[]}}}),[]);const admin={role:"Admin",policyRole:"Admin",permissions:defaults("Admin")};assert.deepEqual(reportEventIds(rows,{role:"OPM",session:admin}),["mine","other","draft"]);});

test("Both Event Planning views use explicit allocation and existing role permissions",()=>{
 const rows=[{id:"mine",plannerId:"p"},{id:"other",plannerId:"q",ownerAccountId:"u"},{id:"unallocated",ownerAccountId:"u"}];
 const planner={id:"u",role:"Standard user",policyRole:"Standard user",planner_contact_id:"p",permissions:defaults("Standard user")};
 const ids=(role,session)=>eventPlanningViewEvents(rows,{role,session}).map(e=>e.id);
 assert.deepEqual(ids("Planner",planner),["mine"]);
 assert.deepEqual(ids("Planner",{...planner,planner_contact_id:""}),[]);
 assert.deepEqual(ids("Planner",{...planner,permissions:{...planner.permissions,planning:[]}}),[]);
 for(const [role,policyRole] of [["OPM","Admin"],["GM","GM"],["Finance","Finance"]]){
  const session={id:"test",role:policyRole==="Admin"?"Admin":"Standard user",policyRole,permissions:defaults(policyRole)};
  assert.deepEqual(ids(role,session),["mine","other","unallocated"]);
 }
 assert.deepEqual(ids(null,{role:"Standard user",policyRole:"Kitchen",permissions:defaults("Kitchen")}),[]);
});

import {eventListFields} from "../public/planning-report.mjs";
test("Event List resolves assignments, shift overrides, meal totals and CCLG without duplicates",()=>{
 const e={staffing:{managerId:"m",managerAssignments:[{managerId:"m"}]},waiterShifts:[{agencyId:"f"}],barShifts:[{agencyId:"b"}],
 sessions:[{name:"Dinner",pax:40},{name:"Dinner",pax:12},{name:"Lunch",pax:0}],drinkPackages:{Dinner:{base:"Soft",softTier:"Silver"}},
 bookings:{CCG:{supplier:"Hire"}},cclg:{deliveries:[{source:"Hire"}]}};
 const state={managers:[{id:"m",name:"Manager"}],teams:[{id:"f",name:"Floor"},{id:"b",name:"Bar"}]};
 assert.deepEqual(eventListFields(e,state,()=>"",()=>0),["Manager","Floor","Bar","— / 0 / 52","Silver","Hire"]);
});
