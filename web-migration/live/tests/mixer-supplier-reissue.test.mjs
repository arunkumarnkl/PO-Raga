import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {mixerSupplierReissuePlan,mixerReissueHeld} from "../mixer-supplier-reissue.mjs";
const snapshot=lines=>({reference:"PO-1",logistics:{},lines});
const key=(source,id)=>JSON.stringify([source,id]);
const vendor=(id)=>({id,name:"Supplier "+id,mailGroup:id+"@example.test"});
const prior=(id,lines)=>({to:vendor(id).mailGroup,snapshot:snapshot(lines),dispatchKey:"old-"+id});
test("Reissue plans full replacements, new routes and cancellation of removed supplier routes",()=>{
 const history=new Map([[key("vendor:1","1"),prior("1",["Old 2 cases"])],[key("vendor:2","2"),prior("2",["Removed 4 cases"])]]);
 const args={activeSources:["vendor:1","vendor:3","Unit"],defaults:{},vendors:["1","2","3"].map(vendor),history,pending:new Set(),buildCurrent:s=>snapshot([s+" 6 cases"])};
 const result=mixerSupplierReissuePlan(args);
 assert.deepEqual(result.blockers,[]);
 assert.deepEqual(result.tasks.map(t=>[t.vendorId,t.type]),[["1","Revised"],["2","Cancellation"],["3","New"]]);
 assert.deepEqual(result.tasks[0].removed,["Old 2 cases"]);
 for(const t of result.tasks)history.set(t.key,{to:t.to,snapshot:t.next,dispatchKey:"new"});
 assert.deepEqual(mixerSupplierReissuePlan(args).tasks,[]);
});
test("Ambiguous routes, changed recipients, pending messages and offline history block controlled reissue",()=>{
 const args={activeSources:["vendor:1","Supplier"],defaults:{Supplier:"1"},vendors:[vendor("1")],history:new Map([[key("vendor:1","1"),{...prior("1",["Old"]),to:"changed@example.test"}]]),pending:new Set(["old-pending"]),offline:true,legacy:true,buildCurrent:()=>snapshot(["New"])};
 const r=mixerSupplierReissuePlan(args);
 assert.equal(r.tasks.length,0);assert.ok(r.blockers.length>=4);
});
test("Completion cannot bypass a pending dispatch and remains immutable across later PO revisions",async()=>{
 const sql=new DatabaseSync(":memory:");
 try{
 sql.exec(`CREATE TABLE ops_mixer_linked_release(request_id TEXT PRIMARY KEY,event_id TEXT,next_stamp TEXT);
 CREATE TABLE ops_mixer_po_proposal(request_id TEXT,order_id TEXT,order_revision INTEGER);
 CREATE TABLE po_orders(id TEXT PRIMARY KEY,revision INTEGER,status TEXT,plan_json TEXT);
 CREATE TABLE weekly_planning_po_links(order_id TEXT,event_id TEXT,input_stamp TEXT);
 CREATE TABLE po_mail_dispatch(dispatch_key TEXT,state TEXT);
 CREATE TABLE ops_supplier_mail_snapshots(dispatch_key TEXT,order_id TEXT,order_kind TEXT);
 INSERT INTO ops_mixer_linked_release VALUES('r','evt','stamp');
 INSERT INTO ops_mixer_po_proposal VALUES('r','po',3);
 INSERT INTO po_orders VALUES('po',4,'Draft','{"mixerReissuePending":"r"}');
 INSERT INTO weekly_planning_po_links VALUES('po','evt','stamp');
 INSERT INTO po_mail_dispatch VALUES('d','pending');
 INSERT INTO ops_supplier_mail_snapshots VALUES('d','po','Drinks');`);
 sql.exec(readFileSync(new URL("../migrations/20261216j_mixer_reissue_completion.sql",import.meta.url),"utf8"));
 const db={prepare(q){return {bind(...args){return {first:async()=>sql.prepare(q).get(...args)}}}}};
 const record={id:"po",revision:4,plan_json:'{"mixerReissuePending":"r"}'};
 assert.equal(await mixerReissueHeld(db,record),true);
 const insert=sql.prepare("INSERT INTO ops_mixer_reissue_completion(request_id,order_id,order_revision,evidence,reviewed_by) VALUES('r','po',4,'Confirmed offline review','planner')");
 assert.throws(()=>insert.run(),/MIXER_SUPPLIER_REISSUE_REVIEW_REQUIRED/);
 sql.exec("UPDATE po_mail_dispatch SET state='submitted'");
 insert.run();
 assert.equal(await mixerReissueHeld(db,record),false);
 assert.equal(await mixerReissueHeld(db,{...record,revision:5}),false);
 assert.throws(()=>sql.exec("DELETE FROM ops_mixer_reissue_completion"),/MIXER_REISSUE_COMPLETION_IMMUTABLE/);
 }finally{sql.close();}
});
