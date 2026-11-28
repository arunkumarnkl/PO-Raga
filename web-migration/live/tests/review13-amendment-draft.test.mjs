import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {cleanAmendment,projectAmendment,saveAmendment} from "../event-amendment-draft.mjs";
const input={"baseRevision":8,"expectedRevision":0,"reason":"Client requested revised reception timing","itinerary":[{"activity":"Reception","start":"23:30","end":"01:00","endDay":1,"session":"Reception","hall":"Main","team":"Operations","notes":""}],"runSheet":"Updated proposal"};
test("amendment validates scope, overnight and revision",()=>{
 assert.equal(cleanAmendment(input).patch.itinerary[0].endDay,1);
 for(const x of [{...input,plannerApproved:true},{...input,menus:[]},{...input,reason:" "},{...input,expectedRevision:"0"},{...input,itinerary:[{...input.itinerary[0],endDay:undefined}]}])assert.equal(cleanAmendment(x),null);
});
test("isolated amendment cannot change active final record and detects stale approved base",()=>{
 const base={"revision":8,"status":"Final","planner_approved_at":1,"client_approved_at":2,"payload":"{\"itinerary\":[],\"runSheet\":\"Approved\",\"menus\":[{\"course\":\"Starter\"}]}"};
 const row={"base_revision":8,"revision":1,"reason":"Client requested revised reception timing","patch":"{\"itinerary\":[{\"start\":\"23:30\",\"end\":\"01:00\",\"endDay\":1,\"activity\":\"Reception\",\"session\":\"Reception\",\"hall\":\"Main\",\"team\":\"Operations\",\"notes\":\"\"}],\"runSheet\":\"Updated proposal\"}"};
 assert.equal(projectAmendment(base,row).runSheet,"Updated proposal");
 assert.equal(JSON.parse(base.payload).runSheet,"Approved");
 assert.equal(projectAmendment({...base,revision:9},row).stale,true);
 assert.equal(projectAmendment({...base,status:"Draft"},row),null);
});
test("SQLite adapter: save and conflict protection preserve original final and archive",async()=>{
 const db=new DatabaseSync(":memory:");
 try{
 db.exec("CREATE TABLE ops_event_sheet(event_id TEXT PRIMARY KEY,revision INTEGER,status TEXT,payload TEXT,planner_approved_at INTEGER,client_approved_at INTEGER);CREATE TABLE ops_event_release_history(event_id TEXT,sheet_revision INTEGER,PRIMARY KEY(event_id,sheet_revision));CREATE TABLE weekly_planning_state(singleton INTEGER PRIMARY KEY,revision INTEGER);CREATE TABLE ops_operations_audit(id TEXT PRIMARY KEY,event_id TEXT,record_type TEXT,record_id TEXT,action TEXT,payload TEXT,actor_id TEXT);INSERT INTO ops_event_sheet VALUES('e',8,'Final','{}',1,2);INSERT INTO ops_event_release_history VALUES('e',8);INSERT INTO weekly_planning_state VALUES(1,9);");
 db.exec(readFileSync(new URL("../migrations/20261128d_event_amendment_drafts.sql",import.meta.url),"utf8"));
 const before=db.prepare("SELECT * FROM ops_event_sheet").get();
 const adapter={prepare(sql){return {bind(...args){return ()=>({meta:{changes:Number(db.prepare(sql).run(...args).changes)}})}}},async batch(writes){db.exec("BEGIN");try{const r=writes.map(w=>w());db.exec("COMMIT");return r;}catch(e){db.exec("ROLLBACK");throw e;}}};
 assert.equal((await saveAmendment(adapter,"e",input,"u",9)).ok,true);
 assert.equal((await saveAmendment(adapter,"e",input,"u",9)).status,409);
 assert.equal((await saveAmendment(adapter,"e",{...input,expectedRevision:1},"u",8)).status,409);
 assert.equal((await saveAmendment(adapter,"e",{...input,expectedRevision:1},"u",9)).ok,true);
 assert.deepEqual(db.prepare("SELECT * FROM ops_event_sheet").get(),before);
 assert.equal(db.prepare("SELECT count(*) AS n FROM ops_event_release_history").get().n,1);
 assert.equal(db.prepare("SELECT count(*) AS n FROM ops_operations_audit").get().n,2);
 assert.equal(db.prepare("PRAGMA integrity_check").get().integrity_check,"ok");
 }finally{db.close();}
});
