import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {publicRemovalPreview,archiveEventRemoval,inspectEventRemoval,restoreEventRemoval} from "../event-removal.mjs";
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
test("selectively archives draft records and restores without deleting PO or private file objects",async()=>{
 const f=fixture(),p=await f.preview();
 assert.deepEqual(p.choices.map(x=>x.key),["sheet","files","menu","po"]);assert.deepEqual(p.blockers,[]);
 const result=await f.apply(["sheet","menu","po"],p);
 assert.equal(result.revision,3);assert.equal(f.state().data.events.length,0);
 assert.equal(f.row("ops_event_sheet"),undefined);
 assert.equal(f.row("ms_events").status,"archived");assert.equal(f.row("po_orders").status,"Cancelled");
 assert.equal(f.row("weekly_planning_po_links").order_id,"po1");
 const arc=f.archive();assert.deepEqual(JSON.parse(JSON.parse(arc.sheet_json).payload),f.payload);
 const restored=await restoreEventRemoval(f.db,f.state(),arc,"actor");
 assert.equal(restored.revision,4);assert.deepEqual(f.state().data.events,[f.event]);
 assert.equal(f.row("ops_event_sheet").revision,5);assert.deepEqual(JSON.parse(f.row("ops_event_sheet").payload),f.payload);
 assert.equal(f.row("ms_events").status,"draft");assert.equal(f.row("ms_events").revision,5);
 assert.equal(f.row("po_orders").status,"Draft");assert.equal(f.row("po_orders").revision,7);
 assert.equal(f.sqlite.prepare("SELECT count(*) AS n FROM ops_operations_audit").get().n,2);
 assert.equal(f.archive(),undefined);
 await assert.rejects(restoreEventRemoval(f.db,f.state(),arc,"actor"),/EVENT_RESTORE_NUMBER_IN_USE/);
});
test("unselected records remain unchanged; file-only removal restores exact references",async()=>{
 const f=fixture(),before=["ms_events","po_orders","weekly_planning_po_links"].map(f.row);
 await f.apply(["files"]);
 assert.deepEqual(JSON.parse(f.row("ops_event_sheet").payload),{floorAttachments:[],note:"Original"});
 assert.deepEqual(["ms_events","po_orders","weekly_planning_po_links"].map(f.row),before);
 await restoreEventRemoval(f.db,f.state(),f.archive(),"actor");
 assert.deepEqual(JSON.parse(f.row("ops_event_sheet").payload),f.payload);
 assert.equal(f.row("ops_event_sheet").revision,6);
});
test("unselected sheet, menu and PO remain byte-for-byte identical after event-only archive and restore",async()=>{
 const f=fixture(),tables=["ops_event_sheet","ms_events","po_orders","weekly_planning_po_links"],before=tables.map(f.row);
 await f.apply([]);assert.deepEqual(tables.map(f.row),before);
 await restoreEventRemoval(f.db,f.state(),f.archive(),"actor");assert.deepEqual(tables.map(f.row),before);
});
for(const [name,sql] of [["approved sheet","UPDATE ops_event_sheet SET status='Client Approved'"],["finance","INSERT INTO ops_finance_ledger VALUES('e1')"],["client submission","INSERT INTO ms_design_submissions VALUES('unified-draft:e1')"],["supplier issue","INSERT INTO po_supplier_mail VALUES('po1')"],["release","UPDATE ops_event_section_release SET state='released'"],["unmatched PO","INSERT INTO po_orders VALUES('po2','Draft',1,'{\"planningEventId\":\"e1\"}','{}','RAG-2',0)"]]){
 test("blocks "+name+" instead of silently removing evidence",async()=>{
  const f=fixture();f.sqlite.exec(sql);
  const info=await f.preview();assert.ok(info.blockers.length);await assert.rejects(f.apply([],info),/EVENT_REMOVAL_PROTECTED/);
  assert.equal(f.archive(),undefined);assert.equal(f.state().revision,2);
 });
}
test("a dependency added after preview prevents every archive write",async()=>{
 const f=fixture(),info=await f.preview();
 f.sqlite.exec("INSERT INTO ops_finance_ledger VALUES('e1')");
 await assert.rejects(f.apply(["sheet","menu","po"],info),/EVENT_REMOVAL_PREVIEW_CHANGED/);
 assert.equal(f.archive(),undefined);assert.equal(f.state().revision,2);assert.equal(f.row("ops_event_sheet").status,"Draft");
 assert.equal(f.row("ms_events").status,"draft");assert.equal(f.row("po_orders").status,"Draft");
});
test("new linked schema is protected without adding a manual cascade",async()=>{
 const f=fixture();f.sqlite.exec("CREATE TABLE future_table(planning_event_id TEXT); INSERT INTO future_table VALUES('e1')");
 assert.ok((await f.preview()).blockers.length);
});
test("stale revision and mutually exclusive options cannot remove the event",async()=>{
 const f=fixture(),p=await f.preview();
 await assert.rejects(f.apply(["sheet","files"],p),/INVALID_EVENT_REMOVAL_SELECTION/);
 f.sqlite.exec("UPDATE weekly_planning_state SET revision=3");
 await assert.rejects(f.apply(["sheet"],p),/EVENT_REMOVAL_PREVIEW_CHANGED/);
 assert.equal(f.archive(),undefined);assert.ok(f.row("ops_event_sheet"));
});
test("changed linked draft prevents restoration without partial writes",async()=>{
 const f=fixture();await f.apply(["menu","po"]);
 const arc=f.archive();f.sqlite.exec("UPDATE ms_events SET revision=revision+1");
 await assert.rejects(restoreEventRemoval(f.db,f.state(),arc,"actor"),/EVENT_RESTORE_CONFLICT/);
 assert.equal(f.archive().restored_at,null);assert.equal(f.state().revision,3);assert.equal(f.row("po_orders").status,"Cancelled");
});

test("Restricted table-valued pragmas still detect new linked tables and fail closed on incomplete metadata",async()=>{
 const f=fixture(),prepare=f.db.prepare.bind(f.db);
 f.sqlite.exec("CREATE TABLE _cf_KV(key TEXT,value BLOB)");
 f.db.prepare=sql=>{if(sql.includes("_cf_KV")&&sql.startsWith("PRAGMA"))throw Error("D1 internal table access");if(sql.includes("JOIN pragma_table_info"))throw Error("not authorized");return prepare(sql);};
 f.db.batch=statements=>Promise.all(statements.map(s=>s.all()));
 assert.equal((await f.preview()).blockers.length,0);
 f.sqlite.exec("CREATE TABLE new_links(event_id TEXT); INSERT INTO new_links VALUES('e1')");
 assert.ok((await f.preview()).blockers.length);
 f.db.batch=async()=>[];
 await assert.rejects(f.preview(),/EVENT_REMOVAL_SCHEMA_REVIEW/);
});

test("Large dependency list still checks the last linked table",async()=>{
 const f=fixture();
 for(let i=0;i<90;i++)f.sqlite.exec("CREATE TABLE extra_"+i+"(event_id TEXT)");
 const p=await f.preview();
 assert.deepEqual(p.blockers,[]);
 assert.doesNotMatch(p.dependencies,/UNION ALL/);
 f.sqlite.prepare("INSERT INTO extra_89 VALUES(?)").run(f.event.id);
 assert.ok((await f.preview()).blockers.length);
});
test("Cleared Kitchen draft remains intact through archive and restore, but staffing evidence still blocks",async()=>{
 const f=fixture(),empty='{"rows":[],"legacyAcknowledged":false}';
 f.sqlite.exec("CREATE TABLE r22_staffing_plans(event_id TEXT,department TEXT,status TEXT,payload TEXT)");
 f.sqlite.prepare("INSERT INTO r22_staffing_plans VALUES('e1','kitchen','draft',?)").run(empty);
 const p=await f.preview();
 assert.deepEqual(p.blockers,[]);
 for(const value of [null,'{}','{"rows":[{}],"legacyAcknowledged":false}','{"rows":[],"legacyAcknowledged":true}','{"rows":[],"legacyAcknowledged":false,"other":1}']){
  f.sqlite.prepare("UPDATE r22_staffing_plans SET payload=?").run(value);
  assert.ok((await f.preview()).blockers.length);
 }
 f.sqlite.prepare("UPDATE r22_staffing_plans SET payload=?,status='confirmed'").run(empty);
 assert.ok((await f.preview()).blockers.length);
 await assert.rejects(f.apply([],p));
 assert.equal(f.state().data.events.length,1);
 f.sqlite.exec("UPDATE r22_staffing_plans SET status='draft'");
 await f.apply([]);
 assert.equal(f.row("r22_staffing_plans").payload,empty);
 await restoreEventRemoval(f.db,f.state(),f.archive(),"actor");
 assert.equal(f.row("r22_staffing_plans").payload,empty);
});
test("explicit different-day restore retains both IDs, draft revision and linked order",async()=>{
 const f=fixture(),before=f.row("ops_event_sheet"),po=f.row("po_orders");
 const other={...f.event,id:"other",date:"2026-12-20"};
 f.rec.data.events.push(other);
 await f.apply([]);
 const arc=f.archive();
 await assert.rejects(restoreEventRemoval(f.db,f.state(),arc,"actor"),/EVENT_RESTORE_NUMBER_IN_USE/);
 await restoreEventRemoval(f.db,f.state(),arc,"actor",{keepDifferentDateNumber:true});
 assert.deepEqual(f.state().data.events,[other,f.event]);
 assert.deepEqual(f.row("ops_event_sheet"),before);
 assert.deepEqual(f.row("po_orders"),po);
 assert.equal(f.archive(),undefined);
});
test("different-day confirmation cannot override ID, date or invalid date conflicts",async()=>{
 for(const other of [{id:"other",date:"2026-12-21",no:" 1 "},{id:"other",date:""},{id:"other",date:"2026-02-31"},{id:"e1",date:"2026-12-22",no:"99"}]){
  const f=fixture();await f.apply([]);
  const rec=f.state();rec.data.events.push({...f.event,...other});
  await assert.rejects(restoreEventRemoval(f.db,rec,f.archive(),"actor",{keepDifferentDateNumber:true}),/EVENT_RESTORE_NUMBER_IN_USE/);
  assert.ok(f.archive());
 }
});

import {expireEventBin,currentBin} from "../event-removal.mjs";
function binFixture(){
 const f=fixture();
 f.sqlite.exec(`CREATE TABLE ops_finance_extras(id TEXT PRIMARY KEY,event_id TEXT,client_status TEXT,billing_status TEXT,operational_key TEXT,revision INTEGER,amount INTEGER,description TEXT);
 INSERT INTO ops_finance_extras VALUES ('ex','e1','Draft','Unbilled','',1,3300,'Sample'),('ey','e1','Draft','Unbilled','',1,7900,'Another');`);
 f.event.linen={lines:{cloth:10}};
 f.event.ice={lines:{bag:1}};
 f.sqlite.prepare("UPDATE weekly_planning_state SET payload=?").run(JSON.stringify(f.rec.data));
 f.inspect=()=>inspectEventRemoval(f.db,f.rec,f.event,true);
 f.move=async(selected,preview)=>{preview??=await f.inspect();return archiveEventRemoval(f.db,f.rec,f.event,preview,{revision:2,token:preview.token,selected,keepEvent:true,confirm:true},"actor");};
 return f;
}
test("selective removal and restoration preserve the planning row, unrelated equipment and later edits",async()=>{
 const f=binFixture(),p=await f.inspect();
 assert.deepEqual(p.blockers,[]);
 assert.ok(p.choices.some(c=>c.key==="finance"));
 await f.move(["linen","finance","sheet","po"]);
 const live=f.state();
 assert.equal(live.data.events[0].linen,undefined);
 assert.equal(live.data.events[0].ice.lines.bag,1);
 assert.equal(f.row("ops_finance_extras"),undefined);
 assert.equal(f.row("ops_event_sheet"),undefined);
 assert.equal(f.row("po_orders").status,"Cancelled");
 assert.equal(f.row("ms_events").status,"draft");
 live.data.events[0].notes="later";
 const restored=await restoreEventRemoval(f.db,live,f.archive(),"actor");
 assert.equal(restored.data.events[0].notes,"later");
 assert.equal(restored.data.events[0].linen.lines.cloth,10);
 assert.equal(f.row("po_orders").status,"Draft");
 assert.equal(f.row("ops_event_sheet").payload,JSON.stringify(f.payload));
 assert.equal(f.sqlite.prepare("SELECT sum(amount) n FROM ops_finance_extras").get().n,11200);
});
test("protected and changed finance rows cannot be moved",async()=>{
 for(const set of ["client_status='Sent'","billing_status='Invoiced'","operational_key='stock'","revision=2"]){
  const f=binFixture(),preview=await f.inspect();
  f.sqlite.exec("UPDATE ops_finance_extras SET "+set);
  await assert.rejects(f.move(["finance"],preview));
  assert.equal(f.archive(),undefined);
  assert.equal(f.state().revision,2);
  if(set!=="revision=2")assert.ok((await f.inspect()).blockers.length);
 }
});
test("thirty day boundary rejects restoration and clears expired recovery data only",async()=>{
 const f=binFixture();await f.move(["linen"]);
 const count=()=>f.sqlite.prepare("SELECT count(*) n FROM ops_event_removal_archive WHERE "+currentBin).get().n;
 assert.equal(count(),1);
 f.sqlite.exec("UPDATE ops_event_removal_archive SET removed_at=unixepoch()-2592000");
 assert.equal(count(),0);
 await assert.rejects(restoreEventRemoval(f.db,f.state(),f.archive(),"actor"),/EXPIRED/);
 await expireEventBin(f.db);assert.equal(f.archive(),undefined);
 assert.equal(f.row("ops_finance_extras").amount,3300);
 assert.ok(f.row("ops_operations_audit"));
});
test("partial restoration never overwrites replacement equipment",async()=>{
 const f=binFixture();await f.move(["ice"]);
 const live=f.state();live.data.events[0].ice={lines:{bag:12}};
 await assert.rejects(restoreEventRemoval(f.db,live,f.archive(),"actor"),/CONFLICT/);
 assert.ok(f.archive());
});
test("Reset planning rows survive recycling and later changes block stale removal",async()=>{
 const f=fixture();
 f.sqlite.exec(`CREATE TABLE ops_event_task_deadline_override(event_id,mode,due_date,days_before);
 INSERT INTO ops_event_task_deadline_override VALUES('e1','inherit',NULL,NULL);
 CREATE TABLE ops_event_venue_visit(event_id,status,visit_date,visit_time,note,evidence);
 INSERT INTO ops_event_venue_visit VALUES('e1','not-required',NULL,'','','');
 CREATE TABLE ops_portfolio_event_tasks(event_id,status,assigned_user_id,note,completed_by,completed_at,reviewed_by,reviewed_at);
 INSERT INTO ops_portfolio_event_tasks VALUES('e1','Not started',NULL,'',NULL,NULL,NULL,NULL);`);
 const p=await f.preview();
 assert.deepEqual(p.blockers,[]);
 for(const [table,change,label] of [["ops_event_task_deadline_override","mode='fixed'","Task deadlines"],["ops_event_venue_visit","note='Booked'","Venue visit"],["ops_portfolio_event_tasks","assigned_user_id='staff'","Portfolio tasks"]]){
  f.sqlite.exec("SAVEPOINT changed; UPDATE "+table+" SET "+change);
  assert.ok((await f.preview()).blockers[0].startsWith(label));
  f.sqlite.exec("ROLLBACK TO changed; RELEASE changed");
 }
 await f.apply([]);
 await restoreEventRemoval(f.db,f.state(),f.archive(),"actor");
 assert.equal(f.row("ops_event_task_deadline_override").mode,"inherit");
});
function portalFixture(){
 const f=fixture();
 f.sqlite.exec(`
 INSERT INTO ms_client_links VALUES('a','unified-draft:e1',NULL),('b','unified-draft:e1',NULL),('c','other',NULL);
 CREATE TABLE ops_drinks_package_requests(event_id TEXT PRIMARY KEY,payload TEXT,revision INTEGER);
 INSERT INTO ops_drinks_package_requests VALUES('e1','{"status":"Draft"}',1);`);
 return f;
}
test("recycle retains drinks draft and revokes only this menu's links, even after restore",async()=>{
 const f=portalFixture();
 assert.deepEqual((await f.preview()).blockers,[]);
 await f.apply(["menu"]);
 const active=()=>f.sqlite.prepare("SELECT id FROM ms_client_links WHERE revoked_at IS NULL").all().map(x=>x.id);
 assert.deepEqual(active(),["c"]);
 await restoreEventRemoval(f.db,f.state(),f.archive(),"actor");
 assert.deepEqual(active(),["c"]);
 assert.equal(f.row("ops_drinks_package_requests").payload,'{"status":"Draft"}');
});
test("non-draft drinks and late client invitations block stale removal",async()=>{
 for(const change of [`UPDATE ops_drinks_package_requests SET payload='{"status":"Approved"}'`,`INSERT INTO ms_client_links VALUES('new','unified-draft:e1',NULL)`]){
  const f=portalFixture(),preview=await f.preview();
  f.sqlite.exec(change);
  if(change.startsWith("UPDATE"))assert.ok((await f.preview()).blockers.length);
  await assert.rejects(f.apply([],preview),/PREVIEW_CHANGED/);
  assert.equal(f.archive(),undefined);
  assert.equal(f.row("ms_client_links").revoked_at,null);
 }
});
test("whole-event removal retains approvals, submissions, package and issued PO through recovery",async()=>{
 const f=portalFixture();
 f.event.approvedDrinksPackages={lunch:"Gold",dinner:"Premium"};
 f.sqlite.exec(`UPDATE ops_event_sheet SET status='Client Approved',client_approved_at=123;
 UPDATE ops_drinks_package_requests SET payload='{"status":"Approved","package":"Gold"}';
 UPDATE po_orders SET status='Issued';
 UPDATE ms_events SET status='approved';
 INSERT INTO ms_design_submissions VALUES('unified-draft:e1');
 INSERT INTO po_supplier_mail VALUES('po1');
 INSERT INTO ops_finance_ledger VALUES('e1');`);
 const info=await f.preview(),p=publicRemovalPreview(info);
 assert.equal(p.wholeOnly,true);assert.deepEqual(p.blockers,[]);assert.deepEqual(p.choices,[]);
 const input={revision:p.revision,token:p.token,selected:[],keepEvent:false,confirm:true};
 const move=x=>archiveEventRemoval(f.db,f.rec,f.event,info,{...input,...x},"actor");
 await assert.rejects(move({keepEvent:true}),/PROTECTED/);
 await assert.rejects(move({selected:["sheet"]}),/PROTECTED/);
 info.blockers.push("Permission required");
 await assert.rejects(move({}),/PROTECTED/);info.blockers.pop();
 const tables=["ops_event_sheet","ops_drinks_package_requests","po_orders","ms_events","ms_design_submissions","po_supplier_mail","ops_finance_ledger"];
 const before=tables.map(f.row);
 await move({});
 assert.deepEqual(f.state().data.events,[]);assert.deepEqual(tables.map(f.row),before);
 assert.ok(f.row("ms_client_links").revoked_at);
 await restoreEventRemoval(f.db,f.state(),f.archive(),"actor");
 assert.deepEqual(f.state().data.events,[f.event]);assert.deepEqual(tables.map(f.row),before);
});

import {purgeEventBin} from "../event-removal.mjs";
test("single permanent removal requires explicit confirmation, matching snapshot and active timed archive",async()=>{
 const f=fixture();
 await f.apply(["sheet","menu","po"]);
 const row=f.archive(),rec=f.state(),input={revision:rec.revision,removedAt:row.removed_at,confirm:true};
 const purge=(patch={})=>purgeEventBin(f.db,rec,row,"actor",{...input,...patch});
 for(const patch of [{confirm:false},{revision:0},{removedAt:1}])await assert.rejects(purge(patch),/CONFLICT/);
 for(const change of ["restored_at=1","venue_json='{}'","removed_at=1"]){
  f.sqlite.exec("UPDATE ops_event_removal_archive SET "+change);
  await assert.rejects(purge(),/CONFLICT/);
  f.sqlite.prepare("UPDATE ops_event_removal_archive SET removed_at=?,venue_json=?,restored_at=NULL").run(row.removed_at,row.venue_json);
 }
 await purge();
 assert.equal(f.archive(),undefined);
 assert.deepEqual(f.state(),rec);
 assert.ok(f.row("po_orders"));
 await assert.rejects(purge(),/CONFLICT/);
 assert.equal(f.sqlite.prepare("SELECT count(*) n FROM ops_operations_audit WHERE action='purged'").get().n,1);
});
async function scoped(f,scope){
 const rec=f.state(),event=rec.data.events[0],info=await inspectEventRemoval(f.db,rec,event,false);
 const preview=publicRemovalPreview(info);
 const data=await archiveEventRemoval(f.db,rec,event,info,{revision:rec.revision,token:preview.token,scope,keepEvent:scope!=="event",selected:scope==="event"?[]:[scope],confirm:true},"actor");
 return f.sqlite.prepare("SELECT * FROM ops_event_removal_archive WHERE restored_at IS NULL AND json_extract(venue_json,'$.bin.scope')=?").get(scope);
}
for(const order of [["sheet","po"],["po","sheet"]])test("independent recovery in order "+order,async()=>{
 const f=fixture(),original=f.row("po_orders");
 const sheet=await scoped(f,"sheet");
 assert.equal(f.row("ops_event_sheet"),undefined);
 assert.equal(f.row("ms_events").status,"archived");
 assert.deepEqual(f.row("po_orders"),original);
 assert.equal(sheet.po_id,null);
 const po=await scoped(f,"po");
 assert.equal(f.row("po_orders").status,"Cancelled");
 assert.equal(po.sheet_json,null);
 for(const k of order)await restoreEventRemoval(f.db,f.state(),{sheet,po}[k],"actor");
 assert.equal(f.row("ops_event_sheet").payload,JSON.stringify(f.payload));
 assert.equal(f.row("ms_events").status,"draft");
 assert.equal(f.row("po_orders").status,"Draft");
 assert.deepEqual(f.state().data.events,[f.event]);
});
test("sheet scope archives multiple designs without changing issued or posted records",async()=>{
 const f=portalFixture();
 f.sqlite.exec("UPDATE ops_event_sheet SET status='Final',client_approved_at=123;INSERT INTO ms_events VALUES('design2','e1','approved',2,'{}',0);INSERT INTO po_supplier_mail VALUES('po1');INSERT INTO ops_finance_ledger VALUES('e1')");
 const before=f.row("po_orders"),row=await scoped(f,"sheet");
 assert.equal(f.sqlite.prepare("SELECT count(*) n FROM ms_events WHERE status='archived'").get().n,2);
 assert.deepEqual(f.row("po_orders"),before);
 assert.ok(f.row("ops_finance_ledger"));
 await restoreEventRemoval(f.db,f.state(),row,"actor");
 assert.equal(f.row("ops_event_sheet").client_approved_at,123);
 assert.equal(f.sqlite.prepare("SELECT status FROM ms_events WHERE id='design2'").get().status,'approved');
});
test("whole scope includes all draft items and restores them",async()=>{
 const f=fixture(),row=await scoped(f,"event");
 assert.equal(f.state().data.events.length,0);
 assert.equal(f.row("ms_events").status,"archived");
 assert.equal(f.row("po_orders").status,"Cancelled");
 assert.equal(f.row("ops_event_sheet"),undefined);
 await restoreEventRemoval(f.db,f.state(),row,"actor");
 assert.deepEqual(f.state().data.events,[f.event]);
});
test("sheet restore refuses to overwrite a replacement",async()=>{
 const f=fixture(),arc=await scoped(f,"sheet");
 f.sqlite.exec("INSERT INTO ops_event_sheet VALUES('e1',8,'Draft','{}',NULL,NULL,'actor',1)");
 await assert.rejects(restoreEventRemoval(f.db,f.state(),arc,"actor"),/CONFLICT/);
 assert.equal(f.row("ops_event_sheet").revision,8);
});

test("scoped whole event keeps issued and posted records in history and reverses visibility on restore",async()=>{
 const f=portalFixture();
 f.sqlite.exec("INSERT INTO po_supplier_mail VALUES('po1'); INSERT INTO ops_finance_ledger VALUES('e1')");
 const before=f.row("po_orders"),row=await scoped(f,"event");
 const sql=readFileSync(new URL("../po-history.mjs",import.meta.url),"utf8").match(/const recycledOrder="([^"]+)"/)[1];
 const active=()=>f.sqlite.prepare("SELECT count(*) n FROM po_orders WHERE NOT "+sql).get().n;
 assert.equal(active(),0);
 assert.deepEqual(f.row("po_orders"),before);
 assert.equal(f.row("ops_finance_ledger").event_id,"e1");
 await restoreEventRemoval(f.db,f.state(),row,"actor");
 assert.equal(active(),1);
});
test("single-order scope rejects cross-selection and sent orders",async()=>{
 const f=fixture(),p=await f.preview();
 await assert.rejects(archiveEventRemoval(f.db,f.rec,f.event,p,{scope:"po",selected:["po","sheet"],keepEvent:true,confirm:true,revision:2,token:p.token},"actor"),/SELECTION/);
 f.sqlite.exec("INSERT INTO po_supplier_mail VALUES('po1')");
 await assert.rejects(scoped(f,"po"),/SELECTION/);
 assert.equal(f.row("po_orders").status,"Draft");
});
