import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {approvedMixerSnapshot,validateActivatedMixerSnapshot} from "../drinks-mixer-commercial.mjs";

const quote={format:"Canned",packageId:"gold",approvalRequired:true,grossPence:36000,netPence:30000,vatBasisPoints:2000,sessions:[{name:"Reception",pax:100},{name:"Dinner",pax:120}],replacements:[{groupId:"mixers",label:"Tonic",regularRef:"product:1",premiumRef:"product:2"}]};
const saved={revision:2,status:"Client accepted",draftRevision:1,masterRevision:1,quote};
const args={saved,quote,draftRevision:1,masterRevision:1,plannerAuthorised:true};
const activation=approvedMixerSnapshot(args);
test("Only exact client-accepted mixer quote can activate with authorised Planner, unchanged master/draft and no linked PO",()=>{
 assert.equal(activation.revision,2);
 assert.deepEqual(validateActivatedMixerSnapshot(activation,quote.sessions),quote);
 assert.throws(()=>approvedMixerSnapshot({...args,plannerAuthorised:false}),/PLANNER_MIXER_APPROVAL_REQUIRED/);
 assert.throws(()=>approvedMixerSnapshot({...args,hasLinkedOrder:true}),/MIXER_PO_AMENDMENT_REQUIRED/);
 assert.throws(()=>approvedMixerSnapshot({...args,quote:{...quote,grossPence:1}}),/MIXER_UPGRADE_ACCEPTANCE_OR_REVISION_REQUIRED/);
 assert.throws(()=>approvedMixerSnapshot({...args,draftRevision:2}),/MIXER_UPGRADE_ACCEPTANCE_OR_REVISION_REQUIRED/);
 assert.throws(()=>approvedMixerSnapshot({...args,saved:{...saved,status:"Draft"}}),/MIXER_UPGRADE_ACCEPTANCE_OR_REVISION_REQUIRED/);
 assert.equal(approvedMixerSnapshot({...args,saved:{...saved,status:"Cancelled"}}),null);
 assert.throws(()=>validateActivatedMixerSnapshot(activation,[{name:"Reception",pax:101},{name:"Dinner",pax:120}]),/MIXER_ACTIVATED_PAX_CHANGED/);
});
test("Atomic activation confirms exactly one Finance extra, rejects existing linked orders, and protects snapshot and history",()=>{
 const db=new DatabaseSync(":memory:");
 try{
  db.exec(`CREATE TABLE weekly_planning_state(singleton INTEGER,revision INTEGER,payload TEXT);
 CREATE TABLE weekly_planning_po_links(event_id TEXT);
 CREATE TABLE ops_finance_extras(id TEXT PRIMARY KEY,event_id TEXT,category TEXT,description TEXT,quantity INTEGER,units INTEGER,unit_cost_pence INTEGER,unit_sale_pence INTEGER,vat_basis_points INTEGER,client_status TEXT,note TEXT,created_by TEXT,updated_by TEXT,operational_key TEXT DEFAULT '',operational_target TEXT DEFAULT '',billing_status TEXT DEFAULT 'Unbilled',revision INTEGER DEFAULT 1,updated_at INTEGER DEFAULT 0);
 INSERT INTO weekly_planning_state VALUES(1,1,'{"events":[{"id":"event-1"}]}');`);
  for(const name of ["20261214_mixer_upgrade_drafts.sql","20261215_mixer_activation.sql"])db.exec(readFileSync(new URL("../migrations/"+name,import.meta.url),"utf8"));
  db.prepare("INSERT INTO ops_mixer_upgrade_draft(event_id,finance_extra_id,revision,status,payload,evidence,updated_by) VALUES(?,?,?,?,?,?,?)").run("event-1","extra-1",2,"Client accepted",JSON.stringify({quote,masterRevision:1,draftRevision:1}),"Client email","planner");
  const finance=()=>db.prepare("SELECT * FROM ops_finance_extras").get();
  const snapshot=JSON.stringify({events:[{id:"event-1",approvedDrinksPackages:{draftRevision:1,masterRevision:1,mixerActivation:activation}}]});
  const activate=()=>{db.exec("BEGIN");try{
   db.prepare("UPDATE weekly_planning_state SET payload=?,revision=2 WHERE singleton=1").run(snapshot);
   db.prepare("INSERT INTO ops_mixer_upgrade_activation(event_id,mixer_revision,payload,approved_by) VALUES(?,?,?,?)").run("event-1",2,JSON.stringify(activation),"planner");
   db.exec("COMMIT");
  }catch(e){db.exec("ROLLBACK");throw e;}};
  assert.equal(finance().client_status,"Draft");
  db.exec("INSERT INTO weekly_planning_po_links VALUES('event-1')");
  assert.throws(activate,/MIXER_ACTIVATION_REVIEW_REQUIRED/);
  assert.equal(db.prepare("SELECT revision FROM weekly_planning_state").get().revision,1);
  assert.equal(finance().client_status,"Draft");
  db.exec("DELETE FROM weekly_planning_po_links");
  activate();
  assert.equal(finance().client_status,"Accepted");
  assert.equal(finance().billing_status,"Unbilled");
  assert.equal(finance().unit_sale_pence,30000);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM ops_finance_extras").get().n,1);
  assert.throws(activate,/UNIQUE constraint failed|MIXER_ACTIVATION_REVIEW_REQUIRED/);
  assert.throws(()=>db.exec("UPDATE ops_mixer_upgrade_draft SET status='Cancelled',revision=3"),/MIXER_ACTIVATION_AMENDMENT_REQUIRED/);
  assert.throws(()=>db.exec("UPDATE ops_finance_extras SET unit_sale_pence=1"),/MIXER_UPGRADE_MANAGED_EXTRA/);
  assert.throws(()=>db.exec("UPDATE weekly_planning_state SET payload='{\"events\":[]}'"),/MIXER_ACTIVATION_AMENDMENT_REQUIRED/);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM ops_mixer_upgrade_activation").get().n,1);
 }finally{db.close();}
});
