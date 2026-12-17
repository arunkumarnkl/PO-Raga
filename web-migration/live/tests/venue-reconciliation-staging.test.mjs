import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {DatabaseSync} from "node:sqlite";
const read=path=>fs.readFileSync(new URL(path,import.meta.url),"utf8");
const repair=read("../scripts/reconcile-venues-staging.sql");
const verify=read("../scripts/verify-reconciled-venues.sql");
const fixed=JSON.parse(read("../../../database/venue.json")).rows;
const legacyLabels={32:"Elite",61:"Premium",62:"Premium",63:"Elite",64:"Premium",65:"Premium",66:"Premium",67:"Elite",68:"Premium",69:"Elite",70:"Elite"};
const original=fixed.map((row,i)=>Object.hasOwn(legacyLabels,i)?[i===32?32:"32",row[1],legacyLabels[i],...row.slice(3)]:row);
function fixture(){
 const db=new DatabaseSync(":memory:");
 db.exec(`
 CREATE TABLE po_master_snapshots(dataset,payload,row_count,revision,imported_at);
 CREATE TABLE weekly_planning_state(payload);
 CREATE TABLE ops_routing_rules(venue_id);
 CREATE TABLE ops_event_sheet(payload);
 CREATE TABLE ms_events(event_json);
 CREATE TABLE po_orders(plan_json,snapshot_json);
 CREATE TABLE po_order_revisions(plan_json,snapshot_json);
 CREATE TABLE cclg_orders(payload);
 CREATE TABLE ops_event_removal_archive(event_json,sheet_json,venue_json);
 `);
 db.prepare("INSERT INTO po_master_snapshots VALUES ('venue',?,70,7,'old')").run(JSON.stringify(original));
 db.prepare("INSERT INTO weekly_planning_state VALUES (?)").run(JSON.stringify({events:[],venueProfiles:{},venueArchive:{},temporaryVenues:[]}));
 return db;
}
test("staging repair matches the source, preserves other cells and refuses a repeat",()=>{
 const db=fixture();
 try{db.exec(repair);
  const row=db.prepare("SELECT payload,revision FROM po_master_snapshots").get();
  assert.deepEqual(JSON.parse(row.payload),fixed);
  assert.equal(row.revision,8);
  assert.equal(db.prepare(verify).get().reconciliation_passed,1);
  db.exec(repair);
  assert.equal(db.prepare("SELECT revision FROM po_master_snapshots").get().revision,8);
 }finally{db.close();}
});
test("staging repair refuses existing shared or destination IDs and changed master identities",()=>{
 const cases=[
  ["UPDATE weekly_planning_state SET payload=?",JSON.stringify({events:[{venueId:"32"}]})],
  ["UPDATE weekly_planning_state SET payload=?",JSON.stringify({venueProfiles:{"32":{band:"Premium"}}})],
  ["INSERT INTO ops_routing_rules VALUES (?)","69"],
  ["INSERT INTO ops_event_removal_archive VALUES (?,NULL,NULL)",JSON.stringify({venueId:"32"})],
  ["INSERT INTO po_order_revisions VALUES (?,'{}')",JSON.stringify({venueId:"32"})],
  ["UPDATE po_master_snapshots SET payload=json_set(payload,'$[69][1]',?)","Unexpected venue"]
 ];
 for(const [sql,param] of cases){
  const db=fixture();
  try{db.prepare(sql).run(param);db.exec(repair);
   assert.equal(db.prepare("SELECT revision FROM po_master_snapshots").get().revision,7,sql);
   assert.equal(db.prepare(verify).get().reconciliation_passed,0,sql);
  }finally{db.close();}
 }
});
