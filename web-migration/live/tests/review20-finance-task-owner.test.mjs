import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {cleanFinanceOwner,financeOwnerView,assignFinanceTask,financeTaskOwners} from "../finance-task-owner.mjs";
import {summariseTaskPage} from "../public/task-overview-summary.mjs";
const input={action:"assign",id:"12345678-1234-4234-8234-123456789012",expectedRevision:1,assigneeUserId:"u1"};
test("named assignment accepts explicit owner or team reset, not invalid revisions",()=>{
 assert.ok(cleanFinanceOwner(input));assert.ok(cleanFinanceOwner({...input,assigneeUserId:null}));
 for(const v of [{...input,expectedRevision:0},{...input,assigneeUserId:""},{...input,extra:1}])assert.equal(cleanFinanceOwner(v),null);
});
test("unavailable accounts require review rather than silently losing responsibility",()=>{
 const owners=[{id:"u1",username:"finance1"}];
 assert.equal(financeOwnerView({assignee_user_id:"u1"},owners).assigneeName,"finance1");
 assert.equal(financeOwnerView({assignee_user_id:"u2"},owners).assignmentNeedsReview,true);
 assert.equal(financeOwnerView({},owners).assignmentNeedsReview,false);
 const summary=summariseTaskPage([{owner:"Finance",...financeOwnerView({assignee_user_id:"u1"},owners)},{owner:"Finance",...financeOwnerView({assignee_user_id:"u2"},owners)},{owner:"Finance"}]);
 assert.equal(summary.owners.length,3);assert.equal(summary.counts.open,3);
});
test("assignment verifies active Finance role and current task/planning revision at write time",async()=>{
 const calls=[];const db={prepare(sql){calls.push(sql);return {all:async()=>({results:[]}),bind(...args){return {sql,args}}}},async batch(rows){calls.push(rows);return [{meta:{changes:0}}]}};
 await financeTaskOwners(db);assert.ok(calls[0].includes("u.role='Bartenders' AND a.finance=1"));assert.ok(calls[0].includes("auth_user_deletions"));
 assert.equal((await assignFinanceTask(db,{eventId:"e1",input,planningRevision:5,actor:"admin"})).error,"OWNER_OR_REVISION_CHANGED");
 assert.ok(calls[1].includes("status='pending'"));assert.ok(calls[1].includes("weekly_planning_state WHERE singleton=1 AND revision=?"));assert.ok(calls[1].includes("auth_user_deletions"));
 assert.ok(calls[3].includes("WHERE changes()=1")||calls.some(s=>typeof s==="string"&&s.includes("WHERE changes()=1")));
});
test("assignment remains behind Finance gate and is not exposed through planner task reads",()=>{
 const api=readFileSync(new URL("../ops-core.mjs",import.meta.url),"utf8"),store=readFileSync(new URL("../event-custom-tasks.mjs",import.meta.url),"utf8");
 const route=api.slice(api.indexOf("const financeCustomTaskPath"),api.indexOf("const customTaskPath"));
 assert.ok(route.includes("!isFinance(access)"));assert.ok(route.includes("assignFinanceTask"));assert.ok(store.includes('scope==="finance"?",assignee_user_id,created_at,deadline_mode":""'));
});
