import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {normalizeDrinksAmendmentRequest,createDrinksAmendmentRequest,readDrinksAmendmentRequests} from "../drinks-amendment-request.mjs";
const request={kind:"Mixer format",requestedChange:"Switch to glass bottles",reason:"Client request",confirm:true};
test("Amendment intake requires supported type and reason",()=>{
 assert.deepEqual(normalizeDrinksAmendmentRequest(request),{kind:"Mixer format",requestedChange:"Switch to glass bottles",reason:"Client request"});
 assert.throws(()=>normalizeDrinksAmendmentRequest({...request,reason:" "}),/INVALID_DRINKS_AMENDMENT_REQUEST/);
 assert.throws(()=>normalizeDrinksAmendmentRequest({...request,kind:"Approve"}),/INVALID_DRINKS_AMENDMENT_REQUEST/);
});
test("Amendment intake captures a guarded basis without changing active commercial, planning or order records",async()=>{
 const sql=new DatabaseSync(":memory:");
 try{
 sql.exec(`CREATE TABLE weekly_planning_state(singleton INTEGER,revision INTEGER,payload TEXT);
 CREATE TABLE ops_drinks_package_requests(event_id TEXT,revision INTEGER,payload TEXT);
 CREATE TABLE ops_drinks_package_master(singleton INTEGER,revision INTEGER);
 CREATE TABLE ops_drinks_commercial(event_id TEXT,id TEXT,revision INTEGER,status TEXT);
 CREATE TABLE weekly_planning_po_links(event_id TEXT,order_id TEXT,input_stamp TEXT);
 CREATE TABLE po_orders(id TEXT,po_number TEXT,status TEXT,revision INTEGER);
 INSERT INTO ops_drinks_package_requests VALUES('evt',2,'{}');
 INSERT INTO ops_drinks_package_master VALUES(1,3);
 INSERT INTO ops_drinks_commercial VALUES('evt','c',4,'Confirmed');
 INSERT INTO weekly_planning_po_links VALUES('evt','o','stamp');
 INSERT INTO po_orders VALUES('o','PO-1','Sent',5);`);
 sql.exec(readFileSync(new URL("../migrations/20261216d_drinks_amendment_request.sql",import.meta.url),"utf8"));
 const event={id:"evt",sessions:[{name:"Dinner",pax:120}],approvedDrinksPackages:{draftRevision:2,selection:{alcohol:{packageId:"gold"}}}};
 const planning={revision:6,payload:JSON.stringify({events:[event]})};
 sql.prepare("INSERT INTO weekly_planning_state VALUES(1,?,?)").run(planning.revision,planning.payload);
 const db={prepare(q){return {bind(...args){return {all:async()=>({results:sql.prepare(q).all(...args)}),run:async()=>({meta:sql.prepare(q).run(...args)})};}}}};
 const input={eventId:"evt",event,planning,current:{revision:2,payload:"{}"},masterRevision:3,actor:{id:"planner",authorised:true},input:request};
 await assert.rejects(createDrinksAmendmentRequest(db,{...input,actor:{id:"other"}}),/ROLE_FORBIDDEN/);
 await assert.rejects(createDrinksAmendmentRequest(db,{...input,input:{...request,confirm:false}}),/DRINKS_AMENDMENT_APPROVED_BASIS_REQUIRED/);
 const r=await createDrinksAmendmentRequest(db,input);
 const [saved]=await readDrinksAmendmentRequests(db,"evt");
 assert.equal(saved.id,r.id);assert.deepEqual(saved.linkedOrders,[{reference:"PO-1",status:"Sent",revision:5}]);assert.equal(saved.status,"Requested · not released");
 assert.equal(sql.prepare("SELECT payload FROM weekly_planning_state").get().payload,planning.payload);
 assert.equal(sql.prepare("SELECT revision FROM ops_drinks_commercial").get().revision,4);
 assert.equal(sql.prepare("SELECT revision FROM po_orders").get().revision,5);
 assert.throws(()=>sql.exec("DELETE FROM ops_drinks_amendment_request"),/DRINKS_AMENDMENT_REQUEST_IMMUTABLE/);
 sql.exec("UPDATE weekly_planning_state SET revision=7");
 await assert.rejects(createDrinksAmendmentRequest(db,input),/DRINKS_AMENDMENT_REVISION_CONFLICT/);
 assert.equal((await readDrinksAmendmentRequests(db,"evt")).length,1);
 }finally{sql.close();}
});
