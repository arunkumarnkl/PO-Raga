import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {execFileSync} from "node:child_process";
import {fileURLToPath} from "node:url";
import {DatabaseSync} from "node:sqlite";

const base=new URL("../",import.meta.url);
const migrations=["0001_auth.sql","0019_menu_studio_foundation.sql","0020_menu_master_settings.sql","0021_menu_legacy_archive.sql","0022_menu_setting_fragments.sql"];
const master=JSON.parse(fs.readFileSync(new URL("../menu-studio/legacy-dishes.json",import.meta.url),"utf8"));

const example={
 users:[{id:"legacy-user",email:"planner@example.invalid",display_name:"Legacy user",role:"planner",active:1,created_at:"2026-01-01",updated_at:"2026-01-02"}],
 events:[{id:"legacy-event",name:"Legacy menu",event_date:"2026-11-20",venue:"Example venue",party_no:"A",
 planner_user_id:"legacy-user",event_json:JSON.stringify({sessions:[{name:"Dinner"}]}),created_by:"legacy-user",updated_by:"legacy-user",
 status:"approved",created_at:"2026-01-01",updated_at:"2026-01-02"}],
 app_settings:[{key:"printing_rules_v1",value_json:JSON.stringify({formats:["a4"]}),updated_at:"2026-01-02"}],
 client_links:[{id:"link1",event_id:"legacy-event",token_hash:"hash1",label:"Test",expires_at:"2027-12-01",revoked_at:null,created_by:"legacy-user",created_at:"2026-01-01"}],
 design_submissions:[{id:"design1",event_id:"legacy-event",client_link_id:"link1",revision:2,design_json:'{"designs":{}}',
 status:"approved",submitted_at:"2026-01-03",reviewed_at:"2026-01-04",reviewed_by:"legacy-user",review_note:"Approved"}],
 audit_log:[{id:"audit1",event_id:"legacy-event",actor_user_id:"legacy-user",actor_role:"planner",action:"event_saved",
 target_type:"event",target_id:"legacy-event",details_json:'{"state":"saved"}',created_at:"2026-01-01 12:00:00"}],
 staff_invite_links:[],staff_invite_registrations:[],border_designs:[],border_generation_requests:[]
};
function generate(data,records=master){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),"menu-d1-fixture-"));
 fs.writeFileSync(path.join(dir,"input.json"),JSON.stringify(data));
 fs.writeFileSync(path.join(dir,"dishes.json"),JSON.stringify(records));
 const output=path.join(dir,"out");
 const run=()=>execFileSync(process.execPath,[fileURLToPath(new URL("../scripts/migrate-menu-d1.mjs",import.meta.url)),path.join(dir,"input.json"),path.join(dir,"dishes.json"),output],{encoding:"utf8"});
 return {dir,output,run};
}
test("1,246 canonical dish IDs are distinct",()=>{
 assert.equal(master.length,1246);
 assert.equal(new Set(master.map(x=>x.id)).size,1246);
});
test("legacy import preserves events and settings but excludes all test-only client records",()=>{
 const f=generate(example);const db=new DatabaseSync(":memory:");
 try{
  const log=f.run();assert.match(log,/PREPARED_MENU_IMPORT/);
  db.exec("PRAGMA foreign_keys=ON");
  for(const m of migrations)db.exec(fs.readFileSync(new URL("../migrations/"+m,import.meta.url),"utf8"));
  for(const file of fs.readdirSync(f.output).filter(f=>f.endsWith(".sql")).sort())
   db.exec(fs.readFileSync(path.join(f.output,file),"utf8"));
  assert.equal(db.prepare("SELECT count(*) n FROM ms_dishes").get().n,1246);
  assert.equal(db.prepare("SELECT planning_event_id FROM ms_events WHERE id='legacy-event'").get().planning_event_id,null);
  assert.equal(db.prepare("SELECT legacy_planner_user_id FROM ms_events WHERE id='legacy-event'").get().legacy_planner_user_id,"legacy-user");
  assert.equal(db.prepare("SELECT count(*) n FROM ms_client_links").get().n,0,"Test invitations must not migrate");
  assert.equal(db.prepare("SELECT count(*) n FROM ms_design_submissions").get().n,0,"Test designs must not migrate");
  assert.equal(db.prepare("SELECT legacy_actor_user_id FROM ms_audit_log WHERE id='audit1'").get().legacy_actor_user_id,"legacy-user");
  assert.equal(db.prepare("SELECT count(*) n FROM ms_legacy_users").get().n,1);
  assert.equal(db.prepare("PRAGMA foreign_key_check").all().length,0);
  const tables=db.prepare("SELECT name FROM sqlite_master WHERE name LIKE 'auth_%' AND type='table'").all();
  assert.ok(tables.some(x=>x.name==="auth_users"));
 }finally{db.close();fs.rmSync(f.dir,{recursive:true,force:true})}
});
test("large legacy Menu configuration round-trips as valid JSON in small D1 SQL fragments",()=>{
 const input=structuredClone(example);
 input.app_settings.push({key:"master_registry_v1:test",value_json:JSON.stringify({registry:"g".repeat(160000),tags:["Jain","Kosher","Halal"]}),updated_at:"2026-01-02"});
 const f=generate(input,master.slice(0,5));
 const db=new DatabaseSync(":memory:");
 try{
  f.run();
  db.exec("PRAGMA foreign_keys=ON");
  for(const m of migrations)db.exec(fs.readFileSync(new URL("../migrations/"+m,import.meta.url),"utf8"));
  const files=fs.readdirSync(f.output).filter(p=>p.endsWith(".sql")).sort();
  for(const file of files)db.exec(fs.readFileSync(path.join(f.output,file),"utf8"));
  for(const file of files)db.exec(fs.readFileSync(path.join(f.output,file),"utf8"));
  assert.equal(db.prepare("SELECT value_json FROM ms_settings WHERE key='master_registry_v1:test'").get().value_json,
    input.app_settings[1].value_json);
  assert.equal(db.prepare("SELECT json_valid(value_json) n FROM ms_settings WHERE key='master_registry_v1:test'").get().n,1);
  assert.equal(db.prepare("SELECT count(*) n FROM ms_client_links").get().n,0);
 }finally{db.close();fs.rmSync(f.dir,{recursive:true,force:true})}
});
test("migration rejects accidental password hashes before writing SQL",()=>{
 const input=structuredClone(example);input.users[0].password_hash="LEAK";
 const f=generate(input);
 try{assert.throws(()=>f.run(),/Command failed/);assert.equal(fs.existsSync(f.output),false)}
 finally{fs.rmSync(f.dir,{recursive:true,force:true})}
});
