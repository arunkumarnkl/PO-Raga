import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {DatabaseSync} from "node:sqlite";
const read=path=>fs.readFileSync(new URL(path,import.meta.url),"utf8");
const repair=read("../scripts/reconcile-venues-production.sql");
const verify=read("../scripts/verify-production-venue-reconciliation.sql");
const fixed=JSON.parse(read("../../../database/venue.json")).rows;
const labels={32:"Elite",61:"Premium",62:"Premium",63:"Elite",64:"Premium",65:"Premium",66:"Premium",67:"Elite",68:"Premium",69:"Elite",70:"Elite"};
const original=fixed.map((row,i)=>Object.hasOwn(labels,i)?[i===32?32:"32",row[1],labels[i],...row.slice(3)]:row);
const event={id:"test-event-1",date:"2026-12-16",no:"1",venueId:"32",hall:"",sessions:[{name:"Dinner",pax:100}]};
const profile={band:"Premium",halls:[],facilities:{CCLG:{status:"Provided"}}};
const state={events:[{id:"other-event",venueId:"1"},event],venueProfiles:{"32":profile,"1":{band:"Regular",halls:["Hall"]}},venueArchive:{},temporaryVenues:[],plans:[{id:"week"}]};
const sheet={eventInfo:{venueId:"32",venueName:"",hall:"",sessions:[{name:"Dinner",pax:100}]},note:"keep"};
function fixture(){
 const db=new DatabaseSync(":memory:");
 db.exec(`
 CREATE TABLE po_master_snapshots(dataset PRIMARY KEY,payload,row_count,revision,imported_at);
 CREATE TABLE weekly_planning_state(singleton PRIMARY KEY,payload,revision,updated_at);
 CREATE TABLE ops_routing_rules(venue_id);
 CREATE TABLE ops_event_sheet(event_id PRIMARY KEY,payload,revision,status,planner_approved_at,client_approved_at,updated_at);
 CREATE TABLE ms_events(planning_event_id,event_json);
 CREATE TABLE weekly_planning_po_links(event_id,order_id);
 CREATE TABLE po_orders(plan_json,snapshot_json);
 CREATE TABLE po_order_revisions(plan_json,snapshot_json);
 CREATE TABLE cclg_orders(payload);
 CREATE TABLE po_master_audit(audit_id PRIMARY KEY,dataset,operation,record_key,actor_id,before_json,after_json,revision,changed_at);
 `);
 db.prepare("INSERT INTO po_master_snapshots VALUES ('venue',?,70,7,'old')").run(JSON.stringify(original));
 db.prepare("INSERT INTO weekly_planning_state VALUES (1,?,8,0)").run(JSON.stringify(state));
 db.prepare("INSERT INTO ops_event_sheet VALUES ('test-event-1',?,9,'Draft',NULL,NULL,0)").run(JSON.stringify(sheet));
 return db;
}
function atomic(db){
 db.exec("BEGIN");
 try{db.exec(repair);db.exec("COMMIT");}
 catch(e){db.exec("ROLLBACK");throw e;}
}
function snapshot(db){return ["po_master_snapshots","weekly_planning_state","ops_event_sheet","po_master_audit"].map(table=>db.prepare("SELECT * FROM "+table).all());}
test("production repair preserves the test event and sheet, changes only confirmed IDs and removes only ambiguous profile",()=>{
 const db=fixture();
 try{atomic(db);
  const master=db.prepare("SELECT payload,revision FROM po_master_snapshots").get();
  assert.deepEqual(JSON.parse(master.payload),fixed);assert.equal(master.revision,8);
  const planning=db.prepare("SELECT payload,revision FROM weekly_planning_state").get();
  const expected=structuredClone(state);expected.events[1].venueId="69";delete expected.venueProfiles["32"];
  assert.deepEqual(JSON.parse(planning.payload),expected);assert.equal(planning.revision,9);
  const saved=db.prepare("SELECT payload,revision FROM ops_event_sheet").get();
  assert.deepEqual(JSON.parse(saved.payload),{...sheet,eventInfo:{...sheet.eventInfo,venueId:"69",venueName:"Four Seasons"}});
  assert.equal(saved.revision,10);
  assert.equal(db.prepare(verify).get().reconciliation_passed,1);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM po_master_audit").get().n,1);
  const after=snapshot(db);assert.throws(()=>atomic(db),/constraint/i);assert.deepEqual(snapshot(db),after);
 }finally{db.close();}
});
test("production guard refuses unconfirmed records, approved sheets, linked POs, ambiguous destinations and drift",()=>{
 const checks=[
  ["UPDATE weekly_planning_state SET payload=json_set(payload,'$.events[1].date',?)","2026-12-17"],
  ["UPDATE weekly_planning_state SET payload=json_set(payload,'$.venueProfiles.32.band',?)","Regular"],
  ["UPDATE ops_event_sheet SET status=?","Final"],
  ["INSERT INTO weekly_planning_po_links VALUES (?,'p1')","test-event-1"],
  ["INSERT INTO ops_routing_rules VALUES (?)","69"],
  ["UPDATE po_master_snapshots SET payload=json_set(payload,'$[69][1]',?)","Unexpected"],
  ["INSERT INTO po_order_revisions VALUES (?,'{}')",JSON.stringify({venueId:"32"})]
 ];
 for(const [statement,param] of checks){const db=fixture();try{
  db.prepare(statement).run(param);const before=snapshot(db);assert.throws(()=>atomic(db),/constraint/i,statement);assert.deepEqual(snapshot(db),before);
 }finally{db.close();}}
});
