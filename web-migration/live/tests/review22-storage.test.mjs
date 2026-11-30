import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {DatabaseSync} from "node:sqlite";
const read=name=>readFileSync(new URL("../migrations/"+name,import.meta.url),"utf8");
test("Review 22 storage is additive and cash closure protects transactions",()=>{
 const db=new DatabaseSync(":memory:");
 try {
  db.exec("PRAGMA foreign_keys=ON");
  db.exec(read("0001_auth.sql"));
  db.exec("INSERT INTO auth_users(id,username,password_hash,role,created_at) VALUES ('u','test','synthetic','Admin',1)");
  const migration=read("20261130_review22_foundation.sql");db.exec(migration);db.exec(migration);
  assert.equal(db.prepare("SELECT count(*) AS n FROM auth_users").get().n,1);
  db.exec("INSERT INTO r22_cash_accounts(id,name) VALUES ('a','Main')");
  assert.throws(()=>db.exec("INSERT INTO r22_cash_weeks(account_id,week_start,opening_pence) VALUES ('a','2026-12-01',100)"));
  db.exec("INSERT INTO r22_cash_weeks(account_id,week_start,opening_pence) VALUES ('a','2026-11-30',1000)");
  db.exec("INSERT INTO r22_cash_entries(id,account_id,week_start,entry_date,kind,amount_pence,actor_id) VALUES ('e','a','2026-11-30','2026-11-30','direct_expense',100,'u')");
  db.exec("UPDATE r22_cash_weeks SET status='closed',physical_pence=900,closed_by='u',closed_at=1 WHERE account_id='a'");
  assert.throws(()=>db.exec("UPDATE r22_cash_entries SET amount_pence=101 WHERE id='e'"),/CASH_WEEK_CLOSED/);
  assert.throws(()=>db.exec("DELETE FROM r22_cash_entries WHERE id='e'"),/CASH_WEEK_CLOSED/);
  assert.throws(()=>db.exec("INSERT INTO r22_cash_entries(id,account_id,week_start,entry_date,kind,amount_pence,actor_id) VALUES ('f','a','2026-11-30','2026-12-01','top_up',100,'u')"),/CASH_WEEK_CLOSED/);
 } finally {db.close();}
});
test("permission module is included in Worker admin static assets",()=>{
 const source=readFileSync(new URL("../scripts/embed-static.mjs",import.meta.url),"utf8");
 assert.match(source,/const admin=\[[^\n]*"permission-modules\.mjs"/);
});
