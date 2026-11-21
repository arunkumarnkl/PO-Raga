import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {DatabaseSync} from "node:sqlite";

const read=name=>fs.readFileSync(new URL("../migrations/"+name,import.meta.url),"utf8");
const menuSchema=read("0019_menu_studio_foundation.sql");

test("Menu Studio integration schema is additive, repeatable and keeps legacy IDs",()=>{
 const db=new DatabaseSync(":memory:");
 try{
  db.exec("PRAGMA foreign_keys=ON;");
  db.exec(read("0001_auth.sql"));
  db.prepare("INSERT INTO auth_users(id,username,password_hash,role,must_reset,created_at) VALUES(?,?,?,?,?,?)")
   .run("admin-1","admin-1","fixture","Admin",0,1);
  db.exec(menuSchema);
  db.exec(menuSchema);
  const legacy="11111111-1111-4111-8111-111111111111";
  db.prepare("INSERT INTO ms_events(id,name,venue,event_json,legacy_planner_user_id) VALUES(?,?,?,?,?)")
   .run(legacy,"Sample menu","Existing venue",JSON.stringify({sessions:[{name:"Dinner"}]}),"old-planner-id");
  assert.equal(db.prepare("SELECT id FROM ms_events").get().id,legacy);
  assert.equal(db.prepare("SELECT planning_event_id FROM ms_events").get().planning_event_id,null,
   "Unmatched events must not be assigned to the wrong planning event");
  assert.throws(()=>db.prepare("INSERT INTO ms_events(id,name,event_json) VALUES('bad','Bad','not-json')").run(),/CHECK constraint/);
  db.prepare("INSERT INTO ms_user_mappings(legacy_user_id,po_user_id,verified_by) VALUES(?,?,?)")
   .run("old-planner-id","admin-1","admin-1");
  assert.equal(db.prepare("SELECT po_user_id FROM ms_user_mappings").get().po_user_id,"admin-1");
  db.prepare("INSERT INTO ms_client_links(id,menu_event_id,token_hash,expires_at) VALUES(?,?,?,?)")
   .run("legacy-invite",legacy,"hashed-token","2027-01-01T00:00:00Z");
  db.prepare("INSERT INTO ms_design_submissions(id,menu_event_id,client_link_id,design_json) VALUES(?,?,?,?)")
   .run("legacy-design",legacy,"legacy-invite",JSON.stringify({designs:{"half-a4":{}}}));
  assert.equal(db.prepare("SELECT count(*) n FROM ms_design_submissions").get().n,1);
  assert.throws(()=>db.prepare("INSERT INTO ms_client_links(id,menu_event_id,token_hash,expires_at) VALUES(?,?,?,?)")
   .run("bad-invite","missing-menu","other-hash","2027-01-01T00:00:00Z"),/FOREIGN KEY constraint/);
  assert.deepEqual(db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('auth_users','auth_sessions') ORDER BY name").all().map(x=>x.name),
   ["auth_sessions","auth_users"],"Existing PO login tables must remain in place");
 }finally{db.close();}
});

test("Menu Studio migration never imports historic passwords or old authentication sessions",()=>{
 assert.doesNotMatch(menuSchema,/CREATE TABLE.*(?:password|menu_auth_sessions)/i);
 assert.match(menuSchema,/ms_user_mappings/);
 assert.match(menuSchema,/ms_client_links/);
 assert.match(menuSchema,/ms_design_submissions/);
});
