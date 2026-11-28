import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {cleanDeadlineOverride,applyDeadlineOverride,readDeadlineOverrides,saveDeadlineOverride} from "../task-deadline-overrides.mjs";
const input={key:"food:meal:Dinner",expectedRevision:0,mode:"fixed",dueDate:"2026-12-01",daysBefore:null};
const task={key:input.key,eventDate:"2026-12-10",dueDate:"2026-12-03"};
test("overrides validate exact shape, dates, offsets and revision",()=>{
 assert.deepEqual(cleanDeadlineOverride(input),input);
 for(const v of [{...input,dueDate:"2026-02-30"},{...input,daysBefore:3},{...input,extra:1},{...input,expectedRevision:-1},{...input,mode:"relative",dueDate:null,daysBefore:366}])assert.equal(cleanDeadlineOverride(v),null);
 assert.ok(cleanDeadlineOverride({...input,mode:"inherit",dueDate:null}));
 assert.ok(cleanDeadlineOverride({...input,mode:"none",dueDate:null}));
});
test("fixed dates remain fixed while relative deadlines follow event moves",()=>{
 const relative={revision:1,mode:"relative",days_before:5};
 const a=applyDeadlineOverride(task,relative,"2026-12-06",true);
 assert.equal(a.dueDate,"2026-12-05");assert.equal(a.overdue,true);assert.equal(a.canEditDeadline,true);
 assert.equal(applyDeadlineOverride({...task,eventDate:"2026-12-20"},relative,"2026-12-06").dueDate,"2026-12-15");
 const fixed={revision:1,mode:"fixed",due_date:"2026-12-01"};
 assert.equal(applyDeadlineOverride({...task,eventDate:"2026-12-20"},fixed,"2026-12-01").dueToday,true);
 assert.equal(applyDeadlineOverride(task,{mode:"none"},"2026-12-10").dueDate,null);
 const reset=applyDeadlineOverride(task,{mode:"inherit",revision:4},"2026-12-03");
 assert.equal(reset.deadlineOverride.revision,4);assert.equal(reset.dueDate,task.dueDate);assert.equal(reset.canEditDeadline,false);
});
test("reads use only supplied event IDs and stable event-task identity",async()=>{
 const calls=[];const db={prepare(sql){calls.push(sql);return {bind(...args){calls.push(args);return {all:async()=>({results:[{event_id:"e1",task_key:input.key,revision:1}]})}}}}};
 assert.equal((await readDeadlineOverrides(db,[])).size,0);assert.equal(calls.length,0);
 const rows=await readDeadlineOverrides(db,["e1"]);assert.equal(rows.get(JSON.stringify(["e1",input.key])).revision,1);assert.deepEqual(calls[1],["e1"]);
});
test("revision conflict does not report a successful override write",async()=>{
 const statements=[];const db={prepare(sql){return {bind(...args){return {sql,args}}}},async batch(rows){statements.push(...rows);return [{meta:{changes:0}}]}};
 const result=await saveDeadlineOverride(db,{eventId:"e1",input,planningRevision:8,actor:"planner"});
 assert.equal(result.error,"REVISION_CONFLICT");
 assert.ok(statements[0].sql.includes("weekly_planning_state WHERE singleton=1 AND revision=?"));
 assert.ok(statements[0].sql.includes("ops_event_task_deadline_override.revision=?"));
 assert.ok(statements[1].sql.includes("WHERE changes()=1"));
});
test("write route requires current explicit planner assignment, edit permissions and a current task",()=>{
 const src=readFileSync(new URL("../ops-core.mjs",import.meta.url),"utf8");
 const route=src.slice(src.indexOf("const deadlineOverridePath"),src.indexOf('if(path==="/api/ops/tasks")'));
 assert.ok(route.includes('method!=="POST"'));
 assert.ok(route.includes("canPlannerEdit(session,access,found.event)"));
 assert.ok(route.includes("taskEventScope([found.event],access.role,session)"));
 assert.ok(route.includes("tasks.filter(t=>t.key===input.key).length!==1"));
 assert.ok(src.includes("readDeadlineOverrides(db,ids)"));
 assert.ok(src.includes("plannerView&&canPlannerEdit(session,access,e)"));
});
