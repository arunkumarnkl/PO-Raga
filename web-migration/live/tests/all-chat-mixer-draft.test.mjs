import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {writeMixerUpgradeDraft,readMixerUpgradeDraft} from "../drinks-mixer-commercial.mjs";

test("premium mixer draft lifecycle: provisional Finance entry, revision guard, evidence, immutable history and cancellation",async()=>{
 const sql=new DatabaseSync(":memory:");
 try{
  sql.exec(`CREATE TABLE weekly_planning_state(singleton INTEGER,revision INTEGER);
 CREATE TABLE ops_drinks_package_requests(event_id TEXT,revision INTEGER,payload TEXT);
 CREATE TABLE ops_drinks_package_master(singleton INTEGER,revision INTEGER);
 CREATE TABLE ops_event_sheet(event_id TEXT,status TEXT,planner_approved_at TEXT,client_approved_at TEXT);
 CREATE TABLE ops_finance_extras(id TEXT PRIMARY KEY,event_id TEXT,category TEXT,description TEXT,quantity INTEGER,units INTEGER,unit_cost_pence INTEGER,unit_sale_pence INTEGER,vat_basis_points INTEGER,client_status TEXT,note TEXT,created_by TEXT,updated_by TEXT,operational_key TEXT DEFAULT '',operational_target TEXT DEFAULT '',billing_status TEXT DEFAULT 'Unbilled',revision INTEGER DEFAULT 1,updated_at INTEGER DEFAULT 0);
 INSERT INTO weekly_planning_state VALUES(1,1);
 INSERT INTO ops_drinks_package_master VALUES(1,1);
 INSERT INTO ops_drinks_package_requests VALUES('event-1',1,'{}');`);
  sql.exec(readFileSync(new URL("../migrations/20261214_mixer_upgrade_drafts.sql",import.meta.url),"utf8"));
  const db={prepare(query){return {bind(...args){return {first:async()=>sql.prepare(query).get(...args),run:async()=>({meta:{changes:Number(sql.prepare(query).run(...args).changes)}})}}}}};
  const quote={format:"Canned",approvalRequired:true,grossPence:36000,netPence:30000,vatBasisPoints:2000,previewOnly:true};
  const base={db,eventId:"event-1",actor:"planner-1",quote,draft:{revision:1,payload:"{}"},masterRevision:1,planningRevision:1};
  const run=(action,input={},extra={})=>writeMixerUpgradeDraft({...base,action,input,...extra});
  const finance=()=>sql.prepare("SELECT * FROM ops_finance_extras").get();
  await assert.rejects(()=>run("mixer-upgrade-save",{mixerRevision:0,planningRevision:1,quote:{...quote,grossPence:1}}),/MIXER_UPGRADE_QUOTE_CHANGED/);
  assert.equal(await readMixerUpgradeDraft(db,"event-1"),null);
  const saved=await run("mixer-upgrade-save",{mixerRevision:0,planningRevision:1,quote});
  assert.equal(saved.revision,1);assert.equal(saved.status,"Draft");
  const id=finance().id;assert.equal(finance().unit_sale_pence,30000);assert.equal(finance().client_status,"Draft");assert.equal(finance().billing_status,"Unbilled");
  assert.throws(()=>sql.exec("UPDATE ops_finance_extras SET client_status='Accepted'"),/MIXER_UPGRADE_MANAGED_EXTRA/);
  assert.throws(()=>sql.exec("UPDATE ops_finance_extras SET billing_status='Billed'"),/MIXER_UPGRADE_MANAGED_EXTRA/);
  await assert.rejects(()=>run("mixer-upgrade-accept",{mixerRevision:0,confirm:true,evidence:"email"}),/MIXER_UPGRADE_REVISION_CONFLICT/);
  await assert.rejects(()=>run("mixer-upgrade-accept",{mixerRevision:1,confirm:true,evidence:""}),/MIXER_UPGRADE_EVIDENCE_REQUIRED/);
  sql.exec("UPDATE weekly_planning_state SET revision=2");
  await assert.rejects(()=>run("mixer-upgrade-accept",{mixerRevision:1,confirm:true,evidence:"email"}),/MIXER_UPGRADE_REVISION_CONFLICT/);
  sql.exec("UPDATE weekly_planning_state SET revision=1");
  const accepted=await run("mixer-upgrade-accept",{mixerRevision:1,confirm:true,evidence:"Email client approval"});
  assert.equal(accepted.status,"Client accepted");assert.equal(accepted.revision,2);
  assert.equal(finance().client_status,"Draft","client acceptance is not final activation");
  const cancelled=await run("mixer-upgrade-cancel",{mixerRevision:2,evidence:"Client cancelled"},{quote:null});
  assert.equal(cancelled.status,"Cancelled");assert.equal(finance().id,id);assert.equal(finance().unit_sale_pence,0);assert.equal(finance().client_status,"Rejected");
  assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM ops_finance_extras").get().n,1);
  const history=sql.prepare("SELECT revision,status,evidence FROM ops_mixer_upgrade_history ORDER BY revision").all();
  assert.deepEqual(history.map(r=>r.status),["Draft","Client accepted","Cancelled"]);
  assert.equal(history[1].evidence,"Email client approval");
  assert.throws(()=>sql.exec("DELETE FROM ops_mixer_upgrade_history"),/MIXER_UPGRADE_HISTORY_IMMUTABLE/);
 }finally{sql.close();}
});
