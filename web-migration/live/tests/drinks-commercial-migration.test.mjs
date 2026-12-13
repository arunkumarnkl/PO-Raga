import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";

test("commercial migration preserves legacy finance and enforces shared identity and immutable acceptance",()=>{
 const db=new DatabaseSync(":memory:");
 try{
  db.exec("PRAGMA foreign_keys=ON; CREATE TABLE ops_finance_extras(id TEXT PRIMARY KEY,event_id TEXT NOT NULL,category TEXT NOT NULL); INSERT INTO ops_finance_extras VALUES('old','e1','Drinks'),('other','e2','Drinks'),('wine','e1','Drinks')");
  const migration=readFileSync(new URL("../migrations/20261212_drinks_commercial.sql",import.meta.url),"utf8");
  db.exec(migration);db.exec(migration);
  const n=t=>db.prepare("SELECT COUNT(*) AS n FROM "+t).get().n;
  assert.equal(n("ops_finance_extras"),3);assert.equal(n("ops_drinks_commercial"),0);
  const insert=db.prepare("INSERT INTO ops_drinks_commercial(id,event_id,scope_type,scope_slot,package_id,classification,payload,updated_by) VALUES(?,?,?,?,?,?,?,?)");
  insert.run("c1","e1","alcohol","shared","gold","add-on","{}","planner");
  assert.throws(()=>insert.run("c2","e1","alcohol","shared","gold","add-on","{}","planner"));
  assert.throws(()=>insert.run("c2","e1","alcohol","Dinner","gold","add-on","{}","planner"));
  assert.throws(()=>db.exec("UPDATE ops_drinks_commercial SET package_id='diamond' WHERE id='c1'"),/DRINKS_COMMERCIAL_REVISION_OR_IDENTITY/);
  db.exec("INSERT INTO ops_drinks_commercial_acceptance(commercial_id,accepted_revision,evidence_ref,recorded_by) VALUES('c1',1,'receipt1','planner')");
  db.exec("UPDATE ops_drinks_commercial SET package_id='diamond',revision=2,status='Confirmed' WHERE id='c1'");
  assert.equal(db.prepare("SELECT package_id FROM ops_drinks_commercial_history WHERE commercial_id='c1' AND revision=1").get().package_id,"gold");
  assert.equal(db.prepare("SELECT accepted_revision FROM ops_drinks_commercial_acceptance").get().accepted_revision,1);
  assert.throws(()=>db.exec("UPDATE ops_drinks_commercial_history SET payload='{}'"),/DRINKS_HISTORY_IMMUTABLE/);
  assert.throws(()=>db.exec("DELETE FROM ops_drinks_commercial_acceptance"),/DRINKS_ACCEPTANCE_IMMUTABLE/);
  assert.throws(()=>db.exec("DELETE FROM ops_drinks_commercial WHERE id='c1'"),/DRINKS_COMMERCIAL_CANCEL_INSTEAD/);
  assert.throws(()=>db.exec("INSERT INTO ops_drinks_commercial_finance_link VALUES('c1','package','other')"),/DRINKS_FINANCE_LINK_EVENT_MISMATCH/);
  db.exec("INSERT INTO ops_drinks_commercial_finance_link VALUES('c1','package','old')");
  assert.throws(()=>db.exec("INSERT INTO ops_drinks_commercial_finance_link VALUES('c1','wine','old')"));
  assert.throws(()=>db.exec("INSERT INTO ops_drinks_commercial_finance_link VALUES('c1','package','wine')"));
  db.exec("INSERT INTO ops_drinks_commercial_finance_link VALUES('c1','wine','wine')");
  assert.equal(n("ops_drinks_commercial_finance_link"),2);
  assert.throws(()=>db.exec("DELETE FROM ops_drinks_commercial_finance_link"),/DRINKS_FINANCE_LINK_IMMUTABLE/);
  assert.throws(()=>db.exec("UPDATE ops_drinks_commercial SET event_id='e2',revision=3 WHERE id='c1'"),/DRINKS_COMMERCIAL_REVISION_OR_IDENTITY/);
 }finally{db.close();}
});
