import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {readCustomTasks,projectCustomTasks,saveCustomTask,cleanCustomTaskInput} from "../event-custom-tasks.mjs";
const id="12345678-1234-4234-8234-123456789012",event={id:"e1",date:"2026-12-01",plannerId:"p1"},row={event_id:"e1",id,revision:1,title:"Check invoice reference",status:"pending",due_date:"2026-11-27"};
const input={id,expectedRevision:0,action:"create",title:"Check invoice reference",note:"",dueDate:"2026-11-27"};
test("Finance tasks use distinct identifiers and never inherit planner assignment",()=>{
 const finance=projectCustomTasks(event,[row],"2026-11-28",true,"finance")[0],planner=projectCustomTasks(event,[row],"2026-11-28")[0];
 assert.equal(finance.owner,"Finance");assert.equal(finance.workspace,"finance");assert.equal(finance.plannerId,"");assert.equal(finance.overdue,true);
 assert.notEqual(finance.id,planner.id);assert.equal(planner.owner,"Planner");
});
test("task reads use only trusted scope-selected tables",async()=>{
 const statements=[];const db={prepare(sql){statements.push(sql);return {bind(){return {all:async()=>({results:[]})}}}}};
 await readCustomTasks(db,["e1"],{scope:"finance"});await readCustomTasks(db,["e1"]);
 assert.ok(statements[0].includes("FROM ops_finance_custom_task"));assert.ok(!statements[0].includes("ops_event_custom_task"));
 assert.ok(statements[1].includes("FROM ops_event_custom_task"));
 await assert.rejects(readCustomTasks(db,["e1"],{scope:"invalid"}),/INVALID_CUSTOM_TASK_SCOPE/);
});
test("Finance lifecycle writes and audit never touch planner task or ledger tables",async()=>{
 const calls=[];const db={prepare(sql){return {bind(...args){return {sql,args}}}},async batch(rows){calls.push(rows);return [{meta:{changes:1}}]}};
 for(const v of [input,{...input,action:"edit",expectedRevision:1},{id,expectedRevision:2,action:"complete",evidence:"Checked"},{id,expectedRevision:3,action:"reopen",evidence:"Needs correction"}]){
  assert.equal((await saveCustomTask(db,{eventId:event.id,input:v,planningRevision:5,actor:"finance",scope:"finance"})).ok,true);
 }
 for(const [write,audit] of calls){assert.ok(write.sql.includes("ops_finance_custom_task"));assert.ok(!write.sql.includes("ops_event_custom_task"));assert.ok(!write.sql.includes("ops_finance_ledger"));assert.ok(audit.args.includes("finance-custom-task"));assert.ok(write.sql.includes("weekly_planning_state WHERE singleton=1 AND revision=?"));}
 assert.equal(cleanCustomTaskInput({...input,scope:"finance"}),null);
});
test("Finance task endpoint and overview are isolated from the planner endpoint",()=>{
 const src=readFileSync(new URL("../ops-core.mjs",import.meta.url),"utf8");
 const route=src.slice(src.indexOf("const financeCustomTaskPath"),src.indexOf("const customTaskPath"));
 assert.ok(route.includes('!isFinance(access)||!permitted(session,"planning")'));
 assert.ok(route.includes('scope:"finance"'));
 assert.ok(src.includes('const custom=plannerView?await readCustomTasks(db,ids):[]'));
 assert.ok(src.includes('const financeCustom=financeView?await readCustomTasks(db,ids,{scope:"finance"}):[]'));
});
