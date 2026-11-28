import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {summariseTaskPage,combineTaskSummaries,sameSummaryScope,taskMatchesStatus} from "../public/task-overview-summary.mjs";
test("period summary combines task counts and groups by actual owner, not event creator",()=>{
 const first=summariseTaskPage([{owner:"Planner",plannerId:"p1",eventId:"e1",overdue:true,dueDate:"2026-11-27",status:"Needs review"},{owner:"Finance",plannerId:"p1",eventId:"e1",dueToday:true,dueDate:"2026-11-28"}]);
 const second=summariseTaskPage([{owner:"Planner",plannerId:"p1",eventId:"e2",dueDate:null},{owner:"Planner",eventId:"e3",dueDate:null}]);
 const result=combineTaskSummaries([first,second]);
 assert.deepEqual(result.counts,{open:4,overdue:1,dueToday:1,review:1,noDeadline:2});
 assert.equal(result.owners.find(r=>r.key==="planner:p1").open,2);
 assert.equal(result.owners.find(r=>r.key==="finance").open,1);
 assert.equal(result.owners.find(r=>r.key==="unassigned").open,1);
 assert.equal(combineTaskSummaries([]).counts.open,0);
});
test("scope and revision consistency reject changed or out-of-order summary pages",()=>{
 const first={page:0,view:"planner",scope:"management",range:{from:"2026-11-01",to:"2026-12-01"},totalEvents:41,planningRevision:3,deadlineRevision:1,today:"2026-11-28"};
 assert.equal(sameSummaryScope(first,{...first,page:1},1),true);
 for(const patch of [{page:2},{planningRevision:4},{deadlineRevision:2},{totalEvents:42},{view:"finance"},{scope:"assigned"},{today:"2026-11-29"},{range:{...first.range,to:"2026-12-02"}}])assert.equal(sameSummaryScope(first,{...first,page:1,...patch},1),false);
});
test("current page filters distinguish overdue, review and absent deadlines",()=>{
 const t={overdue:true,dueToday:false,status:"Needs review",dueDate:"2026-11-27"};
 assert.equal(taskMatchesStatus(t,"all"),true);assert.equal(taskMatchesStatus(t,"overdue"),true);assert.equal(taskMatchesStatus(t,"review"),true);
 assert.equal(taskMatchesStatus(t,"today"),false);assert.equal(taskMatchesStatus(t,"no-deadline"),false);assert.equal(taskMatchesStatus({dueDate:null},"no-deadline"),true);
});
test("summary shares the task access gate and UI clearly labels bounded live aggregation",()=>{
 const api=readFileSync(new URL("../ops-core.mjs",import.meta.url),"utf8"),ui=readFileSync(new URL("../public/operations-workspaces.mjs",import.meta.url),"utf8");
 const route=api.slice(api.indexOf('if(path==="/api/ops/tasks")'),api.indexOf("const venueMailPath"));
 assert.ok(route.includes("taskEventScope(rec.data.events,access.role,session)"));
 assert.ok(route.includes('u.searchParams.get("summary")==="1"'));
 assert.ok(route.includes("planningRevision:rec.revision,deadlineRevision:settings.revision"));
 assert.ok(ui.includes("nextPage<25"));assert.ok(ui.includes("Partial totals — narrow date range"));assert.ok(ui.includes("Live records may change during calculation"));
});
