import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {DEFAULT_TASK_DEADLINES,taskDeadline} from "../task-deadline-settings.mjs";
import {ownerDeadlineKeys,cleanOwnerDeadline,effectiveOwnerDeadlines,readOwnerDeadlines,writeOwnerDeadline} from "../task-owner-deadlines.mjs";
import {applyDeadlineOverride} from "../task-deadline-overrides.mjs";
const input={scope:"planner",subject:"p1",revision:0,rules:{food:{basis:"event",days:7},approval:null}};
test("owner overrides accept only applicable rules, with explicit inheritance and no deadline",()=>{
 assert.deepEqual(cleanOwnerDeadline(input),input);
 for(const bad of [{...input,rules:{"extra-review":null}},{...input,rules:{food:{basis:"event",days:366}}},{...input,scope:"role",subject:"GM"}])assert.equal(cleanOwnerDeadline(bad),null);
 assert.deepEqual(cleanOwnerDeadline({...input,rules:{}}).rules,{});
 assert.deepEqual(ownerDeadlineKeys("role","Finance"),["extra-review","extra-invoice"]);
});
test("assigned owner rather than current viewer determines deadlines; event override has precedence",()=>{
 const role={food:{basis:"event",days:14},approval:{basis:"event",days:3}},rules=effectiveOwnerDeadlines(DEFAULT_TASK_DEADLINES,role,input.rules,"Planner");
 assert.equal(rules.food.days,7);assert.equal(rules.approval,null);
 assert.equal(effectiveOwnerDeadlines(DEFAULT_TASK_DEADLINES,role,{},"Planner").food.days,14);
 const task=taskDeadline({key:"food",eventDate:"2026-12-10"},rules,"2026-11-28");
 assert.equal(task.dueDate,"2026-12-03");
 assert.equal(applyDeadlineOverride(task,{mode:"fixed",due_date:"2026-12-02",revision:1},"2026-11-28").dueDate,"2026-12-02");
 assert.equal(effectiveOwnerDeadlines(DEFAULT_TASK_DEADLINES,role,input.rules,"Finance").food,DEFAULT_TASK_DEADLINES.food);
});
test("bulk reads are restricted to owner role rules and visible assigned contacts",async()=>{
 const calls=[];const db={prepare(sql){return {bind(...args){calls.push({sql,args});return {all:async()=>({results:[{scope:"planner",subject:"p1",revision:1,rules:JSON.stringify(input.rules)}]})}}}}};
 const result=await readOwnerDeadlines(db,["p1","p1",null]);assert.deepEqual(calls[0].args,["p1"]);
 assert.ok(calls[0].sql.includes("scope='planner' AND subject IN"));
 assert.deepEqual(result.get(JSON.stringify(["planner","p1"])),input.rules);
});
test("owner settings use revision checked write and audit",async()=>{
 const statements=[];const db={prepare(sql){return {bind(...args){return {sql,args}}}},async batch(rows){statements.push(...rows);return [{meta:{changes:0}}]}};
 assert.equal((await writeOwnerDeadline(db,input,"admin")).error,"REVISION_CONFLICT");
 assert.ok(statements[0].sql.includes("ops_task_owner_deadline.revision=?"));assert.ok(statements[1].sql.includes("WHERE changes()=1"));
});
test("only administrators configure owner rules and task projection uses assignment",()=>{
 const src=readFileSync(new URL("../ops-core.mjs",import.meta.url),"utf8");
 const route=src.slice(src.indexOf('if(path==="/api/ops/task-owner-deadlines")'),src.indexOf('if(path==="/api/ops/task-view-preferences")'));
 assert.ok(route.includes('session.role!=="Admin"||access.role!=="OPM"'));
 assert.ok(route.includes("lookup.contacts.some"));
 assert.ok(src.includes('visible.map(e=>e.plannerId)'));
 assert.ok(src.includes('JSON.stringify(["planner",e.plannerId])'));
 assert.ok(src.includes("taskDeadline(task,rules,today"));
});
