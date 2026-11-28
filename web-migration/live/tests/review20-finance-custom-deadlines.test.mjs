import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {cleanFinanceDeadlineRule,financeCustomDueDate,financeCustomDeadlineProjection,readFinanceDeadlineRule,saveFinanceDeadlineRule,setFinanceDeadlineMode} from "../finance-custom-deadlines.mjs";
const row={deadline_mode:"inherit",created_at:Date.parse("2026-07-01T23:30:00Z")/1000,assignee_user_id:"u1",due_date:"2026-12-01"},owners=[{id:"u1"}],rules={team:7,users:new Map([["u1",2]])};
const rule={scope:"user",subject:"u1",revision:0,mode:"relative",days:2};
test("Finance inherited deadlines use recorded UK creation day and owner precedence",()=>{
 assert.equal(financeCustomDueDate(row,rules,owners),"2026-07-04");
 assert.equal(financeCustomDueDate({...row,assignee_user_id:null},rules,owners),"2026-07-09");
 assert.equal(financeCustomDueDate(row,{team:7,users:new Map([["u1",null]])},owners),null);
 assert.equal(financeCustomDueDate(row,rules,[]),null);
 assert.equal(financeCustomDueDate({...row,created_at:null},rules,owners),null);
 assert.equal(financeCustomDeadlineProjection({},row,rules,owners,"2026-07-05").overdue,true);
});
test("existing fixed and blank dates remain unchanged until inheritance explicitly selected",()=>{
 assert.equal(financeCustomDueDate({...row,deadline_mode:"fixed"},rules,owners),"2026-12-01");
 assert.equal(financeCustomDueDate({...row,deadline_mode:"fixed",due_date:null},rules,owners),null);
 assert.equal(financeCustomDueDate({...row,deadline_mode:undefined},rules,owners),"2026-12-01");
});
test("rules distinguish inherit, none and relative dates",async()=>{
 assert.deepEqual(cleanFinanceDeadlineRule(rule),rule);
 for(const bad of [{...rule,days:366},{...rule,scope:"team",subject:"Finance",mode:"inherit",days:null},{...rule,mode:"none",days:1}])assert.equal(cleanFinanceDeadlineRule(bad),null);
 const db={prepare(){return {bind(){return {first:async()=>null}}}}};
 assert.equal((await readFinanceDeadlineRule(db,"user","u1")).mode,"inherit");
 assert.equal((await readFinanceDeadlineRule(db,"team","Finance")).mode,"none");
});
test("rule and mode writes are revision guarded, audited, and preserve manual date",async()=>{
 const calls=[],db={prepare(sql){return {bind(...args){return {sql,args}}}},async batch(rows){calls.push(rows);return [{meta:{changes:0}}]}};
 assert.equal((await saveFinanceDeadlineRule(db,rule,"admin")).error,"FINANCE_OWNER_OR_REVISION_CHANGED");
 assert.ok(calls[0][0].sql.includes("auth_user_deletions"));assert.ok(calls[0][1].sql.includes("WHERE changes()=1"));
 const input={action:"deadline-mode",id:"12345678-1234-4234-8234-123456789012",expectedRevision:1,mode:"inherit"};
 assert.equal((await setFinanceDeadlineMode(db,{eventId:"e1",input,planningRevision:5,actor:"finance"})).error,"REVISION_CONFLICT");
 assert.ok(calls[1][0].sql.includes("status='pending'"));assert.ok(!calls[1][0].sql.includes("due_date="));
});
test("individual rule configuration is administrator only and task mode stays Finance scoped",()=>{
 const api=readFileSync(new URL("../ops-core.mjs",import.meta.url),"utf8"),store=readFileSync(new URL("../event-custom-tasks.mjs",import.meta.url),"utf8");
 const route=api.slice(api.indexOf('if(path==="/api/ops/finance-custom-deadlines")'),api.indexOf('if(path==="/api/ops/task-owner-deadlines")'));
 assert.ok(route.includes('session.role!=="Admin"||access.role!=="OPM"'));
 assert.ok(route.includes("owners.some"));assert.ok(api.includes("financeCustomDeadlineProjection(t,row,financeDeadlineRules,financeOwners,today)"));
 assert.ok(store.includes("deadline_mode='fixed'"));
});
