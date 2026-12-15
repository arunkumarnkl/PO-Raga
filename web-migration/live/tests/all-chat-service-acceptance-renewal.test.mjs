import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
test("Equal-price service draft revision can retain separate fresh immutable client evidence",()=>{
 const db=new DatabaseSync(":memory:");
 try{
  db.exec(`CREATE TABLE ops_drinks_package_requests(event_id TEXT PRIMARY KEY,revision INTEGER,payload TEXT);
 CREATE TABLE ops_drinks_commercial(id TEXT PRIMARY KEY,event_id TEXT,revision INTEGER,status TEXT);
 CREATE TABLE ops_event_sheet(event_id TEXT,status TEXT,planner_approved_at TEXT,client_approved_at TEXT);
 INSERT INTO ops_drinks_package_requests VALUES('e',1,'{"alcoholService":{"source":"client"},"commercialWrite":{"rows":[{"id":"c"}]}}');
 INSERT INTO ops_drinks_commercial VALUES('c','e',1,'Provisional');`);
  db.exec(readFileSync(new URL("../migrations/20261215_service_acceptance_renewal.sql",import.meta.url),"utf8"));
  const rows=JSON.stringify([{id:"c",revision:1}]);
  const insert=db.prepare("INSERT INTO ops_alcohol_service_acceptance(event_id,draft_revision,proof,rows_json,evidence_ref,recorded_by) VALUES('e',?,?,?,?,?)");
  insert.run(1,"proof1",rows,"client email 1","planner");
  db.exec("UPDATE ops_drinks_package_requests SET revision=2");
  assert.throws(()=>insert.run(1,"stale",rows,"old","planner"),/ALCOHOL_SERVICE_ACCEPTANCE_REQUIRED/);
  insert.run(2,"proof2",rows,"client email 2","planner");
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM ops_alcohol_service_acceptance").get().n,2);
  assert.throws(()=>insert.run(2,"wrong",JSON.stringify([{id:"c",revision:9}]),"stale commercial","planner"),/ALCOHOL_SERVICE_ACCEPTANCE_REQUIRED/);
  db.exec("UPDATE ops_drinks_commercial SET status='Confirmed'");
  assert.throws(()=>insert.run(2,"confirmed",rows,"late","planner"),/ALCOHOL_SERVICE_ACCEPTANCE_REQUIRED/);
  assert.throws(()=>db.exec("UPDATE ops_alcohol_service_acceptance SET evidence_ref='overwritten'"),/ALCOHOL_SERVICE_ACCEPTANCE_IMMUTABLE/);
  assert.throws(()=>db.exec("DELETE FROM ops_alcohol_service_acceptance"),/ALCOHOL_SERVICE_ACCEPTANCE_IMMUTABLE/);
 }finally{db.close();}
});
