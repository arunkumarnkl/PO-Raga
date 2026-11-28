import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {TASK_DEADLINE_KEYS,DEFAULT_TASK_DEADLINES,cleanTaskDeadlineRules,taskDeadline,readTaskDeadlines,writeTaskDeadlines} from "../task-deadline-settings.mjs";
test("unspecified deadlines remain blank and rules reject invalid offsets or bases",()=>{
 assert.equal(DEFAULT_TASK_DEADLINES.approval,null);
 assert.deepEqual(DEFAULT_TASK_DEADLINES.staffing,{basis:"week-friday",days:0});
 assert.equal(Object.keys(DEFAULT_TASK_DEADLINES).length,TASK_DEADLINE_KEYS.length);
 for(const raw of [{food:{basis:"event",days:-1}},{food:{basis:"event",days:366}},{food:{basis:"week-friday",days:0}},{"extra-review":{basis:"event",days:1}},{unknown:null}])assert.equal(cleanTaskDeadlineRules(raw),null);
});
test("event-relative deadlines follow changed event date and distinguish overdue from due today",()=>{
 const rules=cleanTaskDeadlineRules({food:{basis:"event",days:7}}),task={key:"food:meal:Dinner",eventDate:"2026-12-05"};
 const first=taskDeadline(task,rules,"2026-11-29");
 assert.equal(first.dueDate,"2026-11-28");assert.equal(first.overdue,true);
 assert.equal(taskDeadline(task,rules,"2026-11-28").dueToday,true);
 const moved=taskDeadline({...task,eventDate:"2026-12-12"},rules,"2026-11-29");
 assert.equal(moved.dueDate,"2026-12-05");assert.equal(moved.overdue,false);
 assert.equal(taskDeadline({key:"approval"},rules,"2026-11-29").dueDate,null);
});
test("staffing uses actual operational week and never guesses missing date",()=>{
 const task={key:"staffing",eventDate:"2026-12-05"};
 assert.equal(taskDeadline(task,DEFAULT_TASK_DEADLINES,"2026-11-28",{operationalWeekStart:"2026-11-30"}).dueDate,"2026-11-27");
 assert.equal(taskDeadline(task,DEFAULT_TASK_DEADLINES,"2026-11-28",{operationalWeekStart:"2026-12-02"}).dueDate,"2026-11-27");
 assert.equal(taskDeadline(task,DEFAULT_TASK_DEADLINES,"2026-11-28",{operationalWeekStart:"2026-12-04"}).dueDate,"2026-11-27");
 assert.equal(taskDeadline(task,DEFAULT_TASK_DEADLINES,"2026-11-28").dueDate,null);
});
test("finance submission deadlines need genuine recorded submission date",()=>{
 const rules=cleanTaskDeadlineRules({"extra-review":{basis:"submission",days:2}});
 const task={key:"extra-review:x",eventDate:"2026-12-05"};
 assert.equal(taskDeadline(task,rules,"2026-11-28").dueDate,null);
 assert.equal(taskDeadline(task,rules,"2026-11-28",{submissionDate:"2026-11-26"}).dueToday,true);
});
test("settings use guarded revision writes and audit",async()=>{
 const statements=[];const db={prepare(sql){return {bind(...args){return {sql,args}},first:async()=>null}},async batch(rows){statements.push(...rows);return [{meta:{changes:0}}]}};
 assert.equal((await readTaskDeadlines(db)).revision,0);
 const result=await writeTaskDeadlines(db,{revision:0,rules:DEFAULT_TASK_DEADLINES},"admin");
 assert.equal(result.error,"REVISION_CONFLICT");
 assert.ok(statements[0].sql.includes("ops_task_deadline_settings.revision=?"));
 assert.ok(statements[1].sql.includes("WHERE changes()=1"));
 assert.equal((await writeTaskDeadlines(db,{revision:1,rules:{food:null}},"admin")).error,"INVALID_TASK_DEADLINES");
});
test("deadline API is restricted and task calculation uses stored plan start",()=>{
 const src=readFileSync(new URL("../ops-core.mjs",import.meta.url),"utf8");
 const route=src.slice(src.indexOf('if(path==="/api/ops/task-deadlines")'),src.indexOf('if(path==="/api/ops/tasks")'));
 assert.ok(route.includes('session.role!=="Admin"||access.role!=="OPM"'));
 assert.ok(src.includes('method!=="GET"&&!csrfOkay(request,session)'));
 assert.ok(src.includes("operationalWeekStart:plan?.start"));
 assert.ok(src.includes("overdueOnPage:tasks.filter(t=>t.overdue).length"));
});
