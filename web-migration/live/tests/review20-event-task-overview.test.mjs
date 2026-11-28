import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {taskEventScope,taskDateRange,projectEventTasks} from "../event-task-overview.mjs";
const events=[{id:"e1",plannerId:"p1",date:"2026-12-01",no:"E1"},{id:"e2",plannerId:"p2",date:"2026-12-02"},{id:"e3",ownerAccountId:"account",date:"2026-12-03"}];
const models=[{id:"information",label:"Information",status:"Pending",contentPresent:false},{id:"sessions",label:"Meals",units:[{key:"sessions:meal:Dinner",label:"Dinner",status:"Draft / not released",contentPresent:true}]},{id:"food",label:"Food",status:"Complete",contentPresent:true},{id:"suppliers",label:"Suppliers",status:"Pending",contentPresent:false},{id:"staffing",label:"Staffing",status:"Needs review",contentPresent:false}];
const extras=[{id:"x1",event_id:"e1",client_status:"Accepted",billing_status:"Unbilled",unit_cost_pence:999,description:"private"},{id:"x2",event_id:"e2",client_status:"Draft"},{id:"x3",event_id:"e1",client_status:"Rejected",billing_status:"Unbilled"},{id:"x4",event_id:"e1",client_status:"Accepted",billing_status:"Billed"}];
test("planner tasks follow explicit assignment, never creator fallback",()=>{
 assert.deepEqual(taskEventScope(events,"Planner",{planner_contact_id:"p1",id:"account"}).map(e=>e.id),["e1"]);
 assert.deepEqual(taskEventScope(events,"Planner",{id:"account"}),[]);
 assert.deepEqual(taskEventScope(events,"Planner",{planner_contact_id:"p2",id:"account"}).map(e=>e.id),["e2"]);
 assert.deepEqual(taskEventScope(events,"Kitchen",{}),[]);
 assert.equal(taskEventScope(events,"GM",{}).length,3);
});
test("task date filter is bounded and rejects invalid calendar dates",()=>{
 assert.deepEqual(taskDateRange("2026-11-28"),{from:"2026-10-29",to:"2027-02-26"});
 for(const [from,to] of [["2026-02-30","2026-12-01"],["2026-12-02","2026-12-01"],["2025-01-01","2026-12-01"]])assert.equal(taskDateRange("2026-11-28",from,to),null);
});
test("saved source data drives linked task completion and excludes empty optional sections",()=>{
 const pending=projectEventTasks(events[0],{status:"Draft"},models,[],{includePlanner:true});
 assert.deepEqual(pending.map(t=>t.key),["information","sessions:meal:Dinner","staffing","approval"]);
 assert.ok(pending.every(t=>t.dueDate===null&&t.owner==="Planner"));
 assert.equal(projectEventTasks(events[0],null,[],[],{includePlanner:true})[0].key,"event-sheet");
 assert.deepEqual(projectEventTasks(events[0],{status:"Final",planner_approved_at:1,client_approved_at:1},models,[],{includePlanner:true}).map(t=>t.key),["staffing"]);
});
test("finance tasks expose only relevant event and task state, not private financial values",()=>{
 const tasks=projectEventTasks(events[0],null,[],extras,{includeFinance:true});
 assert.deepEqual(tasks.map(t=>t.key),["extra-invoice:x1"]);
 assert.ok(!JSON.stringify(tasks).includes("private"));
 assert.ok(!JSON.stringify(tasks).includes("unit_cost_pence"));
 assert.deepEqual(projectEventTasks(events[0],null,[],extras),[]);
});
test("overview API is read-only, paginated and permission scoped",()=>{
 const source=readFileSync(new URL("../ops-core.mjs",import.meta.url),"utf8");
 const route=source.slice(source.indexOf('if(path==="/api/ops/tasks")'),source.indexOf("const venueMailPath"));
 assert.ok(route.includes('method!=="GET"'));
 assert.ok(route.includes('permitted(session,"planning")'));
 assert.ok(route.includes('permitted(session,"eventSheets")'));
 assert.ok(route.includes("financeView&&isFinance(access)"));
 assert.ok(route.includes("taskEventScope(rec.data.events,access.role,session)"));
 assert.ok(route.includes("pageSize=40"));
 assert.ok(route.includes("readOnly:true"));
 assert.ok(!route.includes("unit_cost_pence"));
});
