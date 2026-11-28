import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {DatabaseSync} from "node:sqlite";
import {financeExtraPhase,financeExtraProjection,cleanFinanceExtraAssignment,cleanFinanceExtraRules,assignFinanceExtra} from "../finance-extra-tasks.mjs";
const id="12345678-1234-4234-8234-123456789012",row={id,revision:2,task_revision:1,client_status:"Draft",billing_status:"Unbilled",submitted_at:Date.parse("2026-07-01T23:30:00Z")/1000,accepted_at:null,assignee_user_id:"u1"},team={"extra-review":{basis:"submission",days:7},"extra-invoice":{basis:"submission",days:1}},users=new Map([["u1",{"extra-review":{basis:"submission",days:2}}]]),owners=[{id:"u1",username:"Finance A"}],task={key:"extra-review:"+id,status:"Pending"};
test("Finance extra phase and deadline use current owner and UK recorded source date",()=>{
 const projected=financeExtraProjection(task,row,team,users,owners,"2026-07-05");
 assert.equal(projected.dueDate,"2026-07-04");assert.equal(projected.overdue,true);assert.equal(projected.assigneeName,"Finance A");
 assert.equal(financeExtraProjection(task,{...row,assignee_user_id:null},team,users,owners,"2026-07-05").dueDate,"2026-07-09");
 const accepted={...row,client_status:"Accepted",accepted_at:Date.parse("2026-07-10T12:00:00Z")/1000};
 assert.equal(financeExtraPhase(accepted),"extra-invoice");
 assert.equal(financeExtraProjection({...task,key:"extra-invoice:"+id},accepted,team,users,owners,"2026-07-10").dueDate,"2026-07-11");
 assert.equal(financeExtraPhase({...accepted,billing_status:"Invoiced"}),null);
});
test("legacy source dates are not invented and removed owner requires review",()=>{
 const legacy=financeExtraProjection(task,{...row,submitted_at:null},team,users,owners,"2026-07-05");
 assert.equal(legacy.dueDate,null);assert.equal(legacy.deadlineSourceMissing,true);assert.equal(legacy.status,"Needs review");
 const removed=financeExtraProjection(task,row,team,users,[],"2026-07-05");
 assert.equal(removed.dueDate,null);assert.equal(removed.assignmentNeedsReview,true);assert.equal(removed.status,"Needs review");
});
test("assignment and personal rule validation only accept Finance task fields",()=>{
 assert.ok(cleanFinanceExtraAssignment({id,expectedRevision:0,extraRevision:2,assigneeUserId:null}));
 assert.equal(cleanFinanceExtraAssignment({id,expectedRevision:0,extraRevision:0,assigneeUserId:null}),null);
 assert.ok(cleanFinanceExtraRules({userId:"u1",revision:0,rules:{"extra-review":null}}));
 assert.equal(cleanFinanceExtraRules({userId:"u1",revision:0,rules:{food:null}}),null);
});
test("migration preserves legacy extra records and captures only new queue transitions",()=>{
 const db=new DatabaseSync(":memory:");
 try{
  db.exec("CREATE TABLE ops_finance_extras(id TEXT PRIMARY KEY,event_id TEXT,revision INTEGER,client_status TEXT,billing_status TEXT,category TEXT,description TEXT,quantity INTEGER,units INTEGER,unit_cost_pence INTEGER,unit_sale_pence INTEGER,vat_basis_points INTEGER,updated_by TEXT); INSERT INTO ops_finance_extras VALUES('legacy','e1',1,'Draft','Unbilled','Food','Old',1,1,20,40,2000,'planner');");
  const before=db.prepare("SELECT * FROM ops_finance_extras").all();
  db.exec(readFileSync(new URL("../migrations/20261128t_finance_extra_tasks.sql",import.meta.url),"utf8"));
  assert.deepEqual(db.prepare("SELECT * FROM ops_finance_extras").all(),before);
  assert.equal(db.prepare("SELECT count(*) AS n FROM ops_finance_extra_task").get().n,0);
  db.exec("INSERT INTO ops_finance_extras VALUES('new','e1',1,'Draft','Unbilled','Food','New',1,1,20,40,2000,'planner');");
  assert.ok(db.prepare("SELECT submitted_at FROM ops_finance_extra_task WHERE extra_id='new'").get().submitted_at>0);
  db.exec("UPDATE ops_finance_extra_task SET assignee_user_id='u1' WHERE extra_id='new'; UPDATE ops_finance_extras SET client_status='Accepted',revision=2 WHERE id='new';");
  const accepted=db.prepare("SELECT * FROM ops_finance_extra_task WHERE extra_id='new'").get();
  assert.ok(accepted.accepted_at>0);assert.equal(accepted.assignee_user_id,"u1");
  db.exec("UPDATE ops_finance_extras SET client_status='Accepted',revision=3 WHERE id='new';");
  assert.equal(db.prepare("SELECT revision FROM ops_finance_extra_task WHERE extra_id='new'").get().revision,accepted.revision);
 }finally{db.close();}
});
test("assignment write is guarded by source, planning and task revision and active account",async()=>{
 const calls=[],db={prepare(sql){return {bind(...args){return {sql,args}}}},async batch(rows){calls.push(rows);return [{meta:{changes:0}}]}};
 const result=await assignFinanceExtra(db,{eventId:"e1",input:{id,expectedRevision:0,extraRevision:2,assigneeUserId:"u1"},planningRevision:5,actor:"admin"});
 assert.equal(result.error,"EXTRA_OWNER_OR_REVISION_CHANGED");
 assert.ok(calls[0][0].sql.includes("e.revision=?"));assert.ok(calls[0][0].sql.includes("auth_user_deletions"));assert.ok(calls[0][0].sql.includes("weekly_planning_state WHERE singleton=1 AND revision=?"));assert.ok(calls[0][1].sql.includes("WHERE changes()=1"));
});
