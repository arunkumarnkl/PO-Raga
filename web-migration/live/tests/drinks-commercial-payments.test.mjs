import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {drinksPaymentSummary,readDrinksReceivables,recordDrinksPayment,recordDrinksRefund,projectDrinksPaymentTasks} from "../drinks-commercial-payments.mjs";
test("partial payments use the existing ledger once and close automatic follow-up on settlement",async()=>{
 const sql=new DatabaseSync(":memory:");
 try{
  sql.exec("PRAGMA foreign_keys=ON; CREATE TABLE auth_users(id TEXT PRIMARY KEY); CREATE TABLE weekly_planning_state(singleton INTEGER PRIMARY KEY,payload TEXT NOT NULL,revision INTEGER,updated_by TEXT);");
  const root=new URL("../migrations/",import.meta.url);
  for(const f of ["0019_ops_kitchen_event_finance.sql","20261127c_drinks_package_master.sql","20261212_drinks_commercial.sql","20261212e_drinks_payments.sql","20261212f_drinks_pax_sync.sql","20261212g_drinks_refunds.sql"])sql.exec(readFileSync(new URL(f,root),"utf8"));
  const db={prepare(query){return {bind(...args){return {all:async()=>({results:sql.prepare(query).all(...args)}),first:async()=>sql.prepare(query).get(...args),execute:()=>sql.prepare(query).run(...args)}}}},async batch(statements){sql.exec("BEGIN");try{const result=statements.map(s=>s.execute());sql.exec("COMMIT");return result;}catch(e){sql.exec("ROLLBACK");throw e;}}};
  const commercialId="00000000-0000-4000-8000-000000000001",eventId="evt";
  const payload=JSON.stringify({labels:{package:"Gold"},terms:{pax:100},amounts:{netPence:100000,vatPence:20000,grossPence:120000}});
  sql.prepare("INSERT INTO ops_drinks_commercial(id,event_id,scope_type,scope_slot,package_id,classification,status,payload,updated_by) VALUES(?,?,'alcohol','shared','gold','add-on','Confirmed',?,'p')").run(commercialId,eventId,payload);
  const request={eventId,commercialId,expectedRevision:1,amountPence:50000,entryDate:"2026-12-12",reference:"BANK-1",actor:{id:"f",role:"Finance"}};
  await recordDrinksPayment(db,request);
  let rows=await readDrinksReceivables(db,[eventId]);
  assert.equal(rows[0].paidPence,50000);assert.equal(rows[0].outstandingPence,70000);assert.equal(rows[0].paymentStatus,"Part paid");
  assert.equal(projectDrinksPaymentTasks({id:eventId,date:"2026-12-20"},rows).length,1);
  await assert.rejects(recordDrinksPayment(db,request),/DRINKS_PAYMENT_CONFLICT_OR_EXCESS/);
  await assert.rejects(recordDrinksPayment(db,{...request,reference:"BANK-2",amountPence:70001}),/DRINKS_PAYMENT_CONFLICT_OR_EXCESS/);
  await assert.rejects(recordDrinksPayment(db,{...request,reference:"BANK-2",expectedRevision:2}),/DRINKS_PAYMENT_CONFLICT_OR_EXCESS/);
  await assert.rejects(recordDrinksPayment(db,{...request,eventId:"other",reference:"BANK-2"}),/DRINKS_PAYMENT_CONFLICT_OR_EXCESS/);
  await assert.rejects(recordDrinksPayment(db,{...request,actor:{id:"p",role:"Planner"}}),/FINANCE_ROLE_REQUIRED/);
  assert.equal(sql.prepare("SELECT count(*) AS n FROM ops_finance_ledger").get().n,1);
  await recordDrinksPayment(db,{...request,reference:"BANK-2",amountPence:70000});
  rows=await readDrinksReceivables(db,[eventId]);
  assert.equal(rows[0].outstandingPence,0);assert.equal(rows[0].paymentStatus,"Paid");
  assert.deepEqual(projectDrinksPaymentTasks({id:eventId},rows),[]);
  assert.equal(sql.prepare("SELECT sum(amount_pence) AS n FROM ops_finance_ledger").get().n,120000);
  assert.throws(()=>sql.exec("DELETE FROM ops_finance_ledger"),/DRINKS_PAYMENT_IMMUTABLE/);
  sql.prepare("UPDATE ops_drinks_commercial SET payload=?,revision=2 WHERE id=?").run(JSON.stringify({labels:{package:"Gold"},terms:{pax:80},amounts:{netPence:80000,vatPence:16000,grossPence:96000}}),commercialId);
  rows=await readDrinksReceivables(db,[eventId]);assert.equal(rows[0].overpaidPence,24000);assert.equal(projectDrinksPaymentTasks({id:eventId},rows)[0].status,"Needs review");
  const original=sql.prepare("SELECT id FROM ops_finance_ledger WHERE reference='BANK-1'").get();
  const refund={...request,ledgerId:original.id,expectedRevision:2,amountPence:24000,reference:"REFUND-1",reason:"Guest reduction"};
  await assert.rejects(recordDrinksRefund(db,{...refund,amountPence:24001}),/DRINKS_REFUND_CONFLICT_OR_EXCESS/);
  await recordDrinksRefund(db,refund);
  rows=await readDrinksReceivables(db,[eventId]);assert.equal(rows[0].refundedPence,24000);assert.equal(rows[0].paidPence,96000);assert.equal(rows[0].overpaidPence,0);assert.deepEqual(projectDrinksPaymentTasks({id:eventId},rows),[]);
  assert.throws(()=>sql.exec("DELETE FROM ops_drinks_payment_refund"),/DRINKS_PAYMENT_IMMUTABLE/);
 }finally{sql.close();}
});
test("provisional amounts are not collectible",()=>{
 const row={id:"c",event_id:"e",status:"Provisional",revision:1,paid_pence:0,payload:JSON.stringify({labels:{package:"Gold"},terms:{pax:10},amounts:{netPence:1000,vatPence:200,grossPence:1200}})};
 assert.equal(drinksPaymentSummary(row).provisionalPence,1200);
 assert.equal(drinksPaymentSummary(row).outstandingPence,0);
});
