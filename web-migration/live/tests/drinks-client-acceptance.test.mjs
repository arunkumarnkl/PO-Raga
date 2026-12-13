import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {commercialReceiptEvidence} from "../drinks-commercial-client.mjs";
test("client receipt evidence is derived only from accepted server quote",()=>{
 const model={drinks:{commercialQuote:{draftRevision:3,masterRevision:2,planningRevision:9,rows:[{id:"c",revision:1,grossPence:12000}],grossPence:12000}}};
 const empty={guestCounts:[]};
 assert.deepEqual(commercialReceiptEvidence(model,"accept",empty),{draftRevision:3,masterRevision:2,planningRevision:9,rows:[{id:"c",revision:1}],grossPence:12000});
 assert.equal(commercialReceiptEvidence(model,"changes",empty),null);
 assert.equal(commercialReceiptEvidence(model,"accept",{guestCounts:[{}]}),null);
 assert.equal(commercialReceiptEvidence(model,"accept",{...empty,drinks:{}}),null);
});
test("receipt trigger rejects stale commercial revisions and stores exact acceptance",()=>{
 const db=new DatabaseSync(":memory:");
 try{
  db.exec("PRAGMA foreign_keys=ON; CREATE TABLE ops_finance_extras(id TEXT PRIMARY KEY,event_id TEXT,category TEXT); CREATE TABLE weekly_planning_state(singleton INTEGER PRIMARY KEY,revision INTEGER); INSERT INTO weekly_planning_state VALUES(1,9); CREATE TABLE ms_design_submissions(id TEXT PRIMARY KEY,menu_event_id TEXT,design_json TEXT,status TEXT)");
  const root=new URL("../migrations/",import.meta.url);
  for(const f of ["20261127c_drinks_package_master.sql","20261212_drinks_commercial.sql","20261212d_drinks_client_acceptance.sql"])db.exec(readFileSync(new URL(f,root),"utf8"));
  db.exec("INSERT INTO ops_drinks_commercial(id,event_id,scope_type,scope_slot,package_id,classification,payload,updated_by) VALUES('c','evt','alcohol','shared','gold','add-on','{}','planner')");
  db.prepare("INSERT INTO ops_drinks_package_requests VALUES('evt',?,3,'planner')").run(JSON.stringify({commercialWrite:{version:1,rows:[{id:"c"}]}}));
  const evidence={decision:"accept",commercialAcceptance:{draftRevision:3,masterRevision:0,planningRevision:9,rows:[{id:"c",revision:1}]}};
  const insert=db.prepare("INSERT INTO ms_design_submissions VALUES(?,'unified-draft:evt',?,'submitted')");
  assert.throws(()=>insert.run("unified-client-review:stale",JSON.stringify({...evidence,commercialAcceptance:{...evidence.commercialAcceptance,rows:[{id:"c",revision:2}]}})),/DRINKS_COMMERCIAL_STALE_CONTEXT/);
  assert.equal(db.prepare("SELECT count(*) AS n FROM ms_design_submissions").get().n,0);
  insert.run("unified-client-review:ok",JSON.stringify(evidence));
  assert.equal(db.prepare("SELECT accepted_revision FROM ops_drinks_commercial_acceptance").get().accepted_revision,1);
  assert.equal(db.prepare("SELECT status FROM ops_drinks_commercial").get().status,"Provisional");
  assert.equal(db.prepare("SELECT evidence_ref FROM ops_drinks_commercial_acceptance").get().evidence_ref,"unified-client-review:ok");
 }finally{db.close()}
});
