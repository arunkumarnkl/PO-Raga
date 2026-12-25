import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {taskAlertPage,combineTaskAlerts} from "../public/task-overview-summary.mjs";
const task={id:"a",eventId:"e1",eventNo:"E1",label:"Review order",dueDate:"2026-11-27",overdue:true,assigneeUserId:"u1",evidence:"private"};
const ctx={view:"finance",role:"Finance",userId:"u1",today:"2026-11-28"};
test("Finance notifications include own, unassigned and unresolved tasks, never another active owner's tasks",()=>{
 const alerts=taskAlertPage([task,{...task,id:"b",assigneeUserId:"u2"},{...task,id:"c",assigneeUserId:null},{...task,id:"d",assigneeUserId:"removed",assignmentNeedsReview:true}],ctx);
 assert.deepEqual(alerts.rows.map(t=>t.id),["a","c","d"]);assert.equal(alerts.overdue,3);
 for(const row of alerts.rows){assert.equal(row.workspace,"finance");assert.ok(!Object.hasOwn(row,"evidence"));assert.ok(!Object.hasOwn(row,"assigneeUserId"));}
 assert.equal(taskAlertPage([task],{...ctx,role:"OPM",userId:"other"}).total,1);
});
test("notifications include imminent, due and overdue tasks and refresh removes completed source tasks",()=>{
 const due={...task,id:"today",overdue:false,dueToday:true,dueDate:"2026-11-28"};
 const result=taskAlertPage([task,due,{...task,id:"future",overdue:false,dueToday:false,dueDate:"2026-11-30"},{...task,id:"blank",dueDate:null}],ctx);
 assert.equal(result.total,3);assert.equal(result.upcoming,1);assert.equal(result.overdue,1);assert.equal(result.dueToday,1);
 assert.equal(taskAlertPage([due],ctx).overdue,0);
 assert.equal(taskAlertPage([],{...ctx,view:"planner",role:"Planner"}).total,0);
});
test("summary combines true counts while limiting alert rows to earliest twenty",()=>{
 const tasks=Array.from({length:30},(_,i)=>({...task,id:String(i).padStart(2,"0")}));
 const page=taskAlertPage(tasks,ctx),other=taskAlertPage([{...task,id:"early",dueDate:"2026-11-01"}],ctx);
 const result=combineTaskAlerts([page,other]);assert.equal(result.total,31);assert.equal(result.overdue,31);assert.equal(result.rows.length,20);assert.equal(result.rows[0].id,"early");
});
test("server reuses existing scope, dashboard bounds pages and prevents stale account rendering",()=>{
 const api=readFileSync(new URL("../ops-core.mjs",import.meta.url),"utf8"),ui=readFileSync(new URL("../public/operations-dashboard.mjs",import.meta.url),"utf8"),app=readFileSync(new URL("../public/app.mjs",import.meta.url),"utf8");
 const route=api.slice(api.indexOf('if(path==="/api/ops/tasks")'),api.indexOf("const venueMailPath"));
 assert.ok(route.includes("taskEventScope(rec.data.events,access.role,session)"));
 assert.ok(route.includes('u.searchParams.get("notifications")==="1"'));
 assert.ok(route.includes("role:access.role,userId:session.id"));
 assert.ok(ui.includes("page<5"));assert.ok(ui.includes("Partial results"));assert.ok(ui.includes("getProfile()===current"));assert.ok(ui.includes("sameSummaryScope(first,result,page)"));
 assert.ok(app.includes("dashboard.clear();portfolioUI.clear()"));
});
