import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {publicRemovalPreview,archiveEventRemoval,inspectEventRemoval,restoreEventRemoval} from "../event-removal.mjs";
import {canRemoveConfirmed,changeConfirmedSale,confirmedSaleUpdate} from "../sales-confirmed-removal.mjs";
const migration=readFileSync(new URL("../migrations/20261217_event_removal_archive.sql",import.meta.url),"utf8");
function fixture(){
 const sqlite=new DatabaseSync(":memory:");
 sqlite.exec(`
 CREATE TABLE weekly_planning_state(singleton INTEGER PRIMARY KEY,revision INTEGER,payload TEXT,updated_by TEXT,updated_at INTEGER);
 CREATE TABLE ops_event_sheet(event_id TEXT PRIMARY KEY,revision INTEGER,status TEXT,payload TEXT,planner_approved_at INTEGER,client_approved_at INTEGER,updated_by TEXT,updated_at INTEGER DEFAULT (unixepoch()));
 CREATE TABLE ms_events(id TEXT PRIMARY KEY,planning_event_id TEXT,status TEXT,revision INTEGER,event_json TEXT,updated_at INTEGER);
 CREATE TABLE po_orders(id TEXT PRIMARY KEY,status TEXT,revision INTEGER,plan_json TEXT,snapshot_json TEXT,po_number TEXT,updated_at INTEGER);
 CREATE TABLE weekly_planning_po_links(event_id TEXT PRIMARY KEY,order_id TEXT,input_stamp TEXT);
 CREATE TABLE ops_event_section_release(event_id TEXT,state TEXT);
 CREATE TABLE ops_operations_audit(id TEXT PRIMARY KEY,event_id TEXT,record_type TEXT,record_id TEXT,action TEXT,payload TEXT,actor_id TEXT);
 CREATE TABLE ops_finance_ledger(event_id TEXT);
 CREATE TABLE ms_client_links(id TEXT PRIMARY KEY,menu_event_id TEXT,revoked_at TEXT); CREATE TABLE ms_design_submissions(menu_event_id TEXT);
 CREATE TABLE po_supplier_mail(order_id TEXT);
 `+migration);
 const db={
  prepare(sql){let args=[];return {bind(...x){args=x;return this;},async first(){return sqlite.prepare(sql).get(...args)||null;},async all(){return {results:sqlite.prepare(sql).all(...args)};},async run(){return {meta:{changes:Number(sqlite.prepare(sql).run(...args).changes)}};}};},
  async batch(statements){sqlite.exec("BEGIN");try{const results=[];for(const s of statements)results.push(await s.run());sqlite.exec("COMMIT");return results;}catch(e){sqlite.exec("ROLLBACK");throw e;}}
 };
 const event={id:"e1",no:"1",date:"2026-12-21",planId:"p1",venueId:"v1",plannerId:"planner",dispatch:"To prepare"};
 const rec={revision:2,data:{events:[event],plans:[{id:"p1"}],temporaryVenues:[{id:"v1"}],venueProfiles:{v1:{name:"Temporary"}}}};
 sqlite.prepare("INSERT INTO weekly_planning_state VALUES(1,2,?,'actor',0)").run(JSON.stringify(rec.data));
 const payload={floorAttachments:[{id:"file",name:"hall.png"}],note:"Original"};
 sqlite.prepare("INSERT INTO ops_event_sheet VALUES('e1',4,'Draft',?,NULL,NULL,'actor',0)").run(JSON.stringify(payload));
 sqlite.prepare("INSERT INTO ms_events VALUES('unified-draft:e1','e1','draft',3,?,0)").run(JSON.stringify({kind:"po-raga-unified-designer-draft-v1"}));
 sqlite.prepare("INSERT INTO po_orders VALUES('po1','Draft',7,?,'{}','RAG-1',0)").run(JSON.stringify({planningEventId:"e1"}));
 sqlite.exec("INSERT INTO weekly_planning_po_links VALUES('e1','po1','stamp'); INSERT INTO ops_event_section_release VALUES('e1','review');");
 const preview=()=>inspectEventRemoval(db,rec,event);
 const apply=async(selected,info)=>{info||=await preview();return archiveEventRemoval(db,rec,event,info,{revision:rec.revision,token:info.token,selected,confirm:true},"actor");};
 const archive=()=>sqlite.prepare("SELECT * FROM ops_event_removal_archive WHERE restored_at IS NULL").get();
 const state=()=>{const r=sqlite.prepare("SELECT payload,revision FROM weekly_planning_state").get();return {data:JSON.parse(r.payload),revision:r.revision};};
 const row=(table)=>sqlite.prepare("SELECT * FROM "+table).get();
 return {sqlite,db,event,rec,preview,apply,archive,state,row,payload};
}

test("confirmed booking and multiple functions are recycled and restored together",async()=>{
 const f=fixture(),admin={role:"Admin"};
 f.sqlite.exec("CREATE TABLE sales_cases(id TEXT PRIMARY KEY,event_id TEXT,stage TEXT,rev INTEGER,updated TEXT,invitation TEXT,expires TEXT,data TEXT)");
 const second={...f.event,id:"e2",no:"2"};
 const state=f.state();state.data.events.push(second);
 f.sqlite.prepare("UPDATE weekly_planning_state SET payload=?").run(JSON.stringify(state.data));
 const row={id:"s1",event_id:"e1",stage:"Confirmed",rev:4,data:JSON.stringify({signature:{revision:2},planningIds:["e1","e2"]})};
 f.sqlite.prepare("INSERT INTO sales_cases VALUES(?,?,?,?,?,?,?,?)").run(row.id,row.event_id,row.stage,row.rev,"now","link","expiry",row.data);
 assert.equal(canRemoveConfirmed({role:"Standard user"}),false);
 await assert.rejects(changeConfirmedSale(f.db,row,"actor",{role:"Standard user"}),/permissions/);
 const ops=await changeConfirmedSale(f.db,row,"actor",admin);
 // A stale sales revision must roll back every planned event removal.
 f.sqlite.exec("UPDATE sales_cases SET rev=5");
 await assert.rejects(f.db.batch([...ops,...confirmedSaleUpdate(f.db,row,false,"now")]));
 assert.equal(f.state().data.events.length,2);assert.equal(f.archive(),undefined);
 f.sqlite.exec("UPDATE sales_cases SET rev=4");
 await f.db.batch([...ops,...confirmedSaleUpdate(f.db,row,false,"now")]);
 assert.equal(f.state().data.events.length,0);
 const deleted=f.sqlite.prepare("SELECT * FROM sales_cases").get();
 assert.equal(deleted.stage,"Deleted");assert.equal(deleted.invitation,null);
 assert.equal(f.sqlite.prepare("SELECT count(*) n FROM ops_event_removal_archive WHERE restored_at IS NULL").get().n,2);
 const back=await changeConfirmedSale(f.db,deleted,"actor",admin,{restore:true});
 await f.db.batch([...back,...confirmedSaleUpdate(f.db,deleted,true,"later")]);
 assert.equal(f.state().data.events.length,2);
 assert.equal(f.sqlite.prepare("SELECT stage FROM sales_cases").get().stage,"Confirmed");
});

test("missing Planning links do not block confirmed booking recycling or resurrect unrelated events",async()=>{
 const f=fixture(),admin={role:"Admin"};
 f.sqlite.exec("CREATE TABLE sales_cases(id TEXT PRIMARY KEY,event_id TEXT,stage TEXT,rev INTEGER,updated TEXT,invitation TEXT,expires TEXT,data TEXT)");
 const row={id:"s1",event_id:"e1",stage:"Confirmed",rev:4,data:JSON.stringify({signature:{revision:2},planningIds:["e1","e2"]})};
 f.sqlite.prepare("INSERT INTO sales_cases VALUES(?,?,?,?,?,?,?,?)").run(row.id,row.event_id,row.stage,row.rev,"now","link","expiry",row.data);
 f.sqlite.exec("INSERT INTO ms_events VALUES('orphan-menu','e2','draft',1,'{}',0); INSERT INTO ms_client_links VALUES('old-link','orphan-menu',NULL)");
 const ops=await changeConfirmedSale(f.db,row,"actor",admin);
 f.sqlite.exec("UPDATE weekly_planning_state SET revision=revision+1");
 await assert.rejects(f.db.batch([...ops,...confirmedSaleUpdate(f.db,row,false,"now")]));
 assert.equal(f.sqlite.prepare("SELECT revoked_at FROM ms_client_links WHERE id='old-link'").get().revoked_at,null);
 f.sqlite.exec("UPDATE weekly_planning_state SET revision=revision-1");
 await f.db.batch([...ops,...confirmedSaleUpdate(f.db,row,false,"now")]);
 const deleted=f.sqlite.prepare("SELECT * FROM sales_cases").get();
 assert.deepEqual(JSON.parse(deleted.data).confirmedRemoval,{version:1,removedIds:["e1"],missingIds:["e2"]});
 assert.equal(f.state().data.events.length,0);
 assert.ok(f.sqlite.prepare("SELECT revoked_at FROM ms_client_links WHERE id='old-link'").get().revoked_at);
 assert.equal(f.sqlite.prepare("SELECT count(*) n FROM ops_event_removal_archive WHERE event_id='e2'").get().n,0);
 const back=await changeConfirmedSale(f.db,deleted,"actor",admin,{restore:true});
 await f.db.batch([...back,...confirmedSaleUpdate(f.db,deleted,true,"later")]);
 assert.deepEqual(f.state().data.events.map(e=>e.id),["e1"]);
 assert.ok(f.sqlite.prepare("SELECT revoked_at FROM ms_client_links WHERE id='old-link'").get().revoked_at);
});
test("all missing Planning links can be recycled and restored without creating events",async()=>{
 const f=fixture(),admin={role:"Admin"};
 f.sqlite.exec("CREATE TABLE sales_cases(id TEXT PRIMARY KEY,event_id TEXT,stage TEXT,rev INTEGER,updated TEXT,invitation TEXT,expires TEXT,data TEXT)");
 const state=f.state();state.data.events=[];
 f.sqlite.prepare("UPDATE weekly_planning_state SET payload=?").run(JSON.stringify(state.data));
 const row={id:"s1",event_id:"e1",stage:"Confirmed",rev:4,data:JSON.stringify({planningIds:["e1"]})};
 f.sqlite.prepare("INSERT INTO sales_cases VALUES(?,?,?,?,?,?,?,?)").run(row.id,row.event_id,row.stage,row.rev,"now","link","expiry",row.data);
 await f.db.batch([...await changeConfirmedSale(f.db,row,"actor",admin),...confirmedSaleUpdate(f.db,row,false,"now")]);
 const deleted=f.sqlite.prepare("SELECT * FROM sales_cases").get();
 await f.db.batch([...await changeConfirmedSale(f.db,deleted,"actor",admin,{restore:true}),...confirmedSaleUpdate(f.db,deleted,true,"later")]);
 assert.equal(f.state().data.events.length,0);
 assert.equal(f.sqlite.prepare("SELECT stage FROM sales_cases").get().stage,"Confirmed");
});
