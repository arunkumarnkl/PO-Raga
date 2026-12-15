import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {readMixerReceivables,recordMixerPayment,readMixerPayments} from "../drinks-mixer-payments.mjs";

test("Activated mixer receipts use one ledger, prevent duplicate or excess payments, and reject stale PAX",async()=>{
 const sql=new DatabaseSync(":memory:");
 try{
 sql.exec(`CREATE TABLE weekly_planning_state(singleton INTEGER,revision INTEGER,payload TEXT);
 CREATE TABLE weekly_planning_po_links(event_id TEXT);
 CREATE TABLE ops_finance_extras(id TEXT PRIMARY KEY,event_id TEXT,category TEXT,description TEXT,quantity INTEGER,units INTEGER,unit_cost_pence INTEGER,unit_sale_pence INTEGER,vat_basis_points INTEGER,client_status TEXT,note TEXT,created_by TEXT,updated_by TEXT,operational_key TEXT DEFAULT '',operational_target TEXT DEFAULT '',billing_status TEXT DEFAULT 'Unbilled',revision INTEGER DEFAULT 1,updated_at INTEGER DEFAULT 0);
 CREATE TABLE ops_finance_ledger(id TEXT PRIMARY KEY,event_id TEXT,entry_type TEXT,amount_pence INTEGER,entry_date TEXT,reference TEXT,description TEXT,created_by TEXT,created_at INTEGER DEFAULT 0);
 CREATE TABLE ops_drinks_payment_allocation(ledger_id TEXT PRIMARY KEY);
 CREATE TABLE ops_drinks_payment_refund(reference TEXT);
 CREATE TABLE ops_operations_audit(id TEXT PRIMARY KEY,event_id TEXT,record_type TEXT,record_id TEXT,action TEXT,payload TEXT,actor_id TEXT);
 INSERT INTO weekly_planning_state VALUES(1,1,'{"events":[{"id":"event-1"}]}');`);
 for(const name of ["20261214_mixer_upgrade_drafts.sql","20261215_mixer_activation.sql","20261216_mixer_payments.sql"])sql.exec(readFileSync(new URL("../migrations/"+name,import.meta.url),"utf8"));
 const db={prepare(query){return {bind(...args){return {all:async()=>({results:sql.prepare(query).all(...args)}),first:async()=>sql.prepare(query).get(...args),execute:()=>sql.prepare(query).run(...args)}}}},async batch(statements){sql.exec("BEGIN");try{const result=statements.map(s=>s.execute());sql.exec("COMMIT");return result;}catch(e){sql.exec("ROLLBACK");throw e;}}};
 const extraId="00000000-0000-4000-8000-000000000001",eventId="event-1",sessions=[{name:"Reception",pax:100},{name:"Dinner",pax:120}];
 const quote={format:"Canned",packageId:"gold",approvalRequired:true,pax:120,grossPence:36000,netPence:30000,vatPence:6000,vatBasisPoints:2000,sessions};
 const activation={revision:2,draftRevision:1,masterRevision:1,quote};
 const request={eventId,commercialId:"mixer:"+extraId,expectedRevision:2,amountPence:10000,entryDate:"2026-12-15",reference:"MIX-1",actor:{id:"finance",role:"Finance"}};
 sql.prepare("INSERT INTO ops_mixer_upgrade_draft(event_id,finance_extra_id,revision,status,payload,evidence,updated_by) VALUES(?,?,?,?,?,?,?)").run(eventId,extraId,2,"Client accepted",JSON.stringify({quote,masterRevision:1,draftRevision:1}),"Client email","planner");
 assert.deepEqual(await readMixerReceivables(db,[eventId]),[]);
 await assert.rejects(recordMixerPayment(db,request),/DRINKS_PAYMENT_CONFLICT_OR_EXCESS/);
 const event={id:eventId,sessions,approvedDrinksPackages:{draftRevision:1,masterRevision:1,mixerActivation:activation}};
 sql.prepare("UPDATE weekly_planning_state SET payload=?,revision=2").run(JSON.stringify({events:[event]}));
 sql.prepare("INSERT INTO ops_mixer_upgrade_activation(event_id,mixer_revision,payload,approved_by) VALUES(?,?,?,?)").run(eventId,2,JSON.stringify(activation),"planner");
 let [r]=await readMixerReceivables(db,[eventId]);assert.equal(r.outstandingPence,36000);assert.equal(r.syncStatus,"Current");
 await recordMixerPayment(db,request);
 [r]=await readMixerReceivables(db,[eventId]);assert.equal(r.paidPence,10000);assert.equal(r.outstandingPence,26000);
 await assert.rejects(recordMixerPayment(db,request),/DRINKS_PAYMENT_CONFLICT_OR_EXCESS/);
 await assert.rejects(recordMixerPayment(db,{...request,reference:"MIX-2",amountPence:26001}),/DRINKS_PAYMENT_CONFLICT_OR_EXCESS/);
 await assert.rejects(recordMixerPayment(db,{...request,reference:"MIX-2",expectedRevision:1}),/DRINKS_PAYMENT_CONFLICT_OR_EXCESS/);
 await assert.rejects(recordMixerPayment(db,{...request,eventId:"other",reference:"MIX-2"}),/DRINKS_PAYMENT_CONFLICT_OR_EXCESS/);
 await assert.rejects(recordMixerPayment(db,{...request,actor:{id:"planner",role:"Planner"}}),/FINANCE_ROLE_REQUIRED/);
 sql.prepare("UPDATE weekly_planning_state SET payload=?").run(JSON.stringify({events:[{...event,sessions:[{name:"Reception",pax:101},sessions[1]]}]}));
 [r]=await readMixerReceivables(db,[eventId]);assert.equal(r.syncStatus,"Needs review");
 await assert.rejects(recordMixerPayment(db,{...request,reference:"MIX-2"}),/DRINKS_PAYMENT_CONFLICT_OR_EXCESS/);
 sql.prepare("UPDATE weekly_planning_state SET payload=?").run(JSON.stringify({events:[event]}));
 await recordMixerPayment(db,{...request,reference:"MIX-2",amountPence:26000});
 [r]=await readMixerReceivables(db,[eventId]);assert.equal(r.paymentStatus,"Paid");assert.equal(r.outstandingPence,0);
 assert.equal((await readMixerPayments(db,eventId)).length,2);
 assert.equal(sql.prepare("SELECT sum(amount_pence) n FROM ops_finance_ledger").get().n,36000);
 assert.equal(sql.prepare("SELECT count(*) n FROM ops_finance_extras").get().n,1);
 assert.throws(()=>sql.exec("DELETE FROM ops_finance_ledger"),/DRINKS_PAYMENT_IMMUTABLE/);
 }finally{sql.close();}
});
