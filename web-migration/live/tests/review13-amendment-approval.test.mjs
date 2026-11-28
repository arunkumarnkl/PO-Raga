import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {cleanAmendmentApproval,amendmentApprovalState,amendmentApprovalId,recordAmendmentApproval} from "../event-amendment-approval.mjs";
const input={"baseRevision":8,"expectedRevision":2,"side":"client","confirm":true,"evidence":"Signed email 28 Nov"};
test("revision-specific approval validation and isolation",()=>{
 assert.ok(cleanAmendmentApproval(input));
 for(const x of [{...input,evidence:" "},{...input,confirm:false},{...input,expectedRevision:0},{...input,actor:"other"}])assert.equal(cleanAmendmentApproval(x),null);
 const rows=["planner","client"].map(side=>({id:amendmentApprovalId("e",8,2,side),action:side+"-confirmed"}));
 assert.equal(amendmentApprovalState(rows,"e",8,2).bothRecorded,true);
 assert.equal(amendmentApprovalState(rows,"e",8,3).bothRecorded,false);
 assert.equal(amendmentApprovalState(rows,"other",8,2).bothRecorded,false);
});
test("approval receipts preserve approved sheet and exact proposal; stale writes rejected",async()=>{
 const db=new DatabaseSync(":memory:");
 try{
 db.exec("CREATE TABLE ops_event_sheet(event_id TEXT PRIMARY KEY,revision INTEGER,status TEXT,payload TEXT,planner_approved_at INTEGER,client_approved_at INTEGER);CREATE TABLE ops_event_release_history(event_id TEXT,sheet_revision INTEGER,PRIMARY KEY(event_id,sheet_revision));CREATE TABLE weekly_planning_state(singleton INTEGER PRIMARY KEY,revision INTEGER);CREATE TABLE ops_event_amendment_drafts(event_id TEXT PRIMARY KEY,base_revision INTEGER,revision INTEGER,reason TEXT,patch TEXT);CREATE TABLE ops_operations_audit(id TEXT PRIMARY KEY,event_id TEXT,record_type TEXT,record_id TEXT,action TEXT,payload TEXT,actor_id TEXT);INSERT INTO ops_event_sheet VALUES('e',8,'Final','{}',1,2);INSERT INTO ops_event_release_history VALUES('e',8);INSERT INTO weekly_planning_state VALUES(1,9);INSERT INTO ops_event_amendment_drafts VALUES('e',8,2,'reason','{}');");
 const adapter={prepare(sql){return {bind(...args){return {run:async()=>({meta:{changes:Number(db.prepare(sql).run(...args).changes)}}),all:async()=>({results:db.prepare(sql).all(...args)})}}}}};
 const before=db.prepare("SELECT * FROM ops_event_sheet").get();
 const planner={...input,side:"planner",evidence:""};
 assert.equal((await recordAmendmentApproval(adapter,"e",planner,"u",9)).approvals.planner,true);
 assert.equal((await recordAmendmentApproval(adapter,"e",input,"u",9)).approvals.bothRecorded,true);
 assert.equal((await recordAmendmentApproval(adapter,"e",input,"u",9)).status,409);
 db.exec("UPDATE ops_event_amendment_drafts SET revision=3");
 assert.equal((await recordAmendmentApproval(adapter,"e",input,"u",9)).status,409);
 assert.equal((await recordAmendmentApproval(adapter,"e",{...planner,expectedRevision:3},"u",9)).approvals.client,false);
 assert.deepEqual(db.prepare("SELECT * FROM ops_event_sheet").get(),before);
 assert.equal(JSON.parse(db.prepare("SELECT payload FROM ops_operations_audit WHERE action='client-confirmed'").get().payload).evidence,input.evidence);
 }finally{db.close();}
});
