import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
const migration=readFileSync(new URL("../migrations/20261128c_event_release_history.sql",import.meta.url),"utf8");
test("release capture is additive, repeatable and preserves old versions",()=>{
 const db=new DatabaseSync(":memory:");
 try{
 db.exec("CREATE TABLE ops_event_sheet(event_id TEXT PRIMARY KEY,revision INTEGER,status TEXT,payload TEXT,planner_approved_at INTEGER,client_approved_at INTEGER,updated_by TEXT); CREATE TABLE weekly_planning_state(singleton INTEGER PRIMARY KEY,revision INTEGER,payload TEXT);");
 db.prepare("INSERT INTO weekly_planning_state VALUES (1,5,?)").run(JSON.stringify({events:[{id:"a",title:"Old"},{id:"b",title:"Draft"}]}));
 db.prepare("INSERT INTO ops_event_sheet VALUES (?,?,?,?,?,?,?)").run("a",2,"Final",'{"old":true}',1,2,"u");
 db.prepare("INSERT INTO ops_event_sheet VALUES (?,?,?,?,?,?,?)").run("b",1,"Draft","{}",null,null,"u");
 const before=db.prepare("SELECT * FROM ops_event_sheet").all();
 db.exec(migration);assert.deepEqual(db.prepare("SELECT * FROM ops_event_sheet").all(),before);
 assert.equal(db.prepare("SELECT provenance FROM ops_event_release_history").get().provenance,"legacy-capture");
 db.exec(migration);assert.equal(db.prepare("SELECT count(*) AS n FROM ops_event_release_history").get().n,1);
 db.prepare("UPDATE ops_event_sheet SET status='Final',revision=2,planner_approved_at=3,client_approved_at=4,payload=? WHERE event_id='b'").run('{"new":true}');
 const r=db.prepare("SELECT * FROM ops_event_release_history WHERE event_id='b'").get();
 assert.equal(r.provenance,"at-final-approval");assert.equal(JSON.parse(r.planning_event_payload).id,"b");
 db.exec("UPDATE ops_event_sheet SET status='Draft',revision=3,payload='{}',planner_approved_at=NULL,client_approved_at=NULL WHERE event_id='b'");
 assert.equal(db.prepare("SELECT sheet_payload FROM ops_event_release_history WHERE event_id='b'").get().sheet_payload,r.sheet_payload);
 db.exec("UPDATE ops_event_sheet SET status='Final',revision=4,planner_approved_at=5,client_approved_at=6 WHERE event_id='b'");
 assert.equal(db.prepare("SELECT count(*) AS n FROM ops_event_release_history WHERE event_id='b'").get().n,2);
 db.exec("INSERT INTO ops_event_sheet VALUES ('missing',1,'Final','{}',1,2,'u')");
 assert.equal(db.prepare("SELECT planning_event_payload FROM ops_event_release_history WHERE event_id='missing'").get().planning_event_payload,null);
 assert.equal(db.prepare("PRAGMA integrity_check").get().integrity_check,"ok");
 }finally{db.close();}
});
