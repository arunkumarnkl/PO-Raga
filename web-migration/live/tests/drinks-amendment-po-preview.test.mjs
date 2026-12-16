import test from "node:test";
import assert from "node:assert/strict";
import {amendmentProcurementDiff,mixerPOReviewDigest} from "../drinks-amendment-po-preview.mjs";
const row=(id,ingredient,source,quantity,unit="Case")=>({id,ingredient,source,quantity,unit});
test("Mixer replacement shows removed supplier SKU and new supplier and warehouse demand without duplicating existing rows",()=>{
 const before={order:[row("1","Regular mixer","Supplier A",8),row("2","Water","Unit",3)]};
 const after={order:[row("3","Premium mixer","Supplier B",4),row("3","Premium mixer","Supplier B",2),row("2","Water","Unit",3),row("3","Premium mixer","Unit",1)]};
 const original=JSON.stringify(before),proposed=JSON.stringify(after),diff=amendmentProcurementDiff(before,after);
 assert.deepEqual(diff.map(x=>[x.product,x.source,x.previous,x.proposed]),[["1","Supplier A",8,0],["3","Supplier B",0,6],["3","Unit",0,1]]);
 assert.equal(JSON.stringify(before),original);assert.equal(JSON.stringify(after),proposed);
});
test("Procurement comparison distinguishes purchase units and supplier offers and fails closed on invalid demand",()=>{
 const a=row("1","Mixer","Supplier A",2),b={...a,unit:"Bottle"};
 assert.equal(amendmentProcurementDiff({order:[a]},{order:[b]}).length,2);
 assert.deepEqual(amendmentProcurementDiff({order:[a]},{order:[{...a}]}),[]);
 assert.throws(()=>amendmentProcurementDiff({order:[a]},{order:[{...a,quantity:-1}]}),/MIXER_AMENDMENT_PO_REVIEW_REQUIRED/);
 assert.throws(()=>amendmentProcurementDiff({}, {order:[]}),/MIXER_AMENDMENT_PO_REVIEW_REQUIRED/);
});

test("PO review digest binds the exact saved order, quote and proposed calculation",async()=>{
 const basis={requestId:"r",eventId:"evt",record:{id:"po",revision:4,plan_json:"{}",snapshot_json:"{}"},quotePayload:"{}",proposedPlan:"{}",proposedSnapshot:'{"order":[]}',changesJSON:"[]"};
 const hash=await mixerPOReviewDigest(basis);
 assert.match(hash,/^[a-f0-9]{64}$/);
 assert.equal(await mixerPOReviewDigest(structuredClone(basis)),hash);
 for(const changed of [{requestId:"other"},{eventId:"other"},{record:{...basis.record,revision:5}},{record:{...basis.record,snapshot_json:'{"order":[]}' }},{quotePayload:'{"next":{}}'},{proposedPlan:'{"changed":true}'},{proposedSnapshot:'{"order":[1]}'},{changesJSON:'[1]'}])assert.notEqual(await mixerPOReviewDigest({...basis,...changed}),hash);
});

test("Database rejects unaccepted or stale reviewed proposals and preserves the original PO",async()=>{
 const {DatabaseSync}=await import("node:sqlite"),{readFileSync}=await import("node:fs");
 const sql=new DatabaseSync(":memory:");
 try{
 sql.exec(`CREATE TABLE ops_drinks_amendment_request(id TEXT PRIMARY KEY,event_id TEXT,basis TEXT);
 CREATE TABLE ops_drinks_amendment_quote(request_id TEXT PRIMARY KEY,event_id TEXT,payload TEXT);
 CREATE TABLE ops_drinks_amendment_acceptance(request_id TEXT PRIMARY KEY,quote_payload TEXT);
 CREATE TABLE weekly_planning_po_links(event_id TEXT,order_id TEXT,input_stamp TEXT);
 CREATE TABLE po_orders(id TEXT PRIMARY KEY,revision INTEGER,status TEXT,plan_json TEXT,snapshot_json TEXT);
 CREATE TABLE weekly_planning_state(singleton INTEGER,revision INTEGER);
 CREATE TABLE ops_mixer_amendment_release(request_id TEXT);
 CREATE TABLE ops_mixer_replacement_release(request_id TEXT);
 INSERT INTO ops_drinks_amendment_request VALUES('r','evt','{"planningRevision":7}');
 INSERT INTO ops_drinks_amendment_quote VALUES('r','evt','{"next":{"format":"Canned"}}');
 INSERT INTO weekly_planning_po_links VALUES('evt','po','stamp');
 INSERT INTO po_orders VALUES('po',4,'Draft','{}','{}');
 INSERT INTO weekly_planning_state VALUES(1,7);`);
 sql.exec(readFileSync(new URL("../migrations/20261216h_mixer_po_proposal.sql",import.meta.url),"utf8"));
 const insert=sql.prepare("INSERT INTO ops_mixer_po_proposal(request_id,event_id,order_id,order_revision,quote_payload,prior_plan,prior_snapshot,proposed_plan,proposed_snapshot,changes_json,review_digest,reviewed_by) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)");
 const args=["r","evt","po",4,'{"next":{"format":"Canned"}}',"{}","{}",'{"planningEventId":"evt","planningInputStamp":"stamp","packagePolicy":{"premiumMixerUpgrade":{"format":"Canned"}}}',"{}","[]","a".repeat(64),"planner"];
 assert.throws(()=>insert.run(...args),/MIXER_AMENDMENT_PO_REVIEW_REQUIRED/);
 sql.exec("INSERT INTO ops_drinks_amendment_acceptance SELECT request_id,payload FROM ops_drinks_amendment_quote; UPDATE po_orders SET revision=5;");
 assert.throws(()=>insert.run(...args),/MIXER_AMENDMENT_PO_REVIEW_REQUIRED/);
 sql.exec("UPDATE po_orders SET revision=4;");
 insert.run(...args);
 assert.equal(sql.prepare("SELECT revision FROM po_orders").get().revision,4);
 assert.equal(sql.prepare("SELECT plan_json FROM po_orders").get().plan_json,"{}");
 assert.throws(()=>sql.exec("DELETE FROM ops_mixer_po_proposal"),/MIXER_PO_PROPOSAL_IMMUTABLE/);
 assert.throws(()=>sql.exec("UPDATE ops_mixer_po_proposal SET reviewed_by='other'"),/MIXER_PO_PROPOSAL_IMMUTABLE/);
 }finally{sql.close();}
});
