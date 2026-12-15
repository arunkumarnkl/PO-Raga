import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {normalizeDrinksAmendmentRequest,createDrinksAmendmentRequest,readDrinksAmendmentRequests} from "../drinks-amendment-request.mjs";
import {mixerAmendmentQuote,saveMixerAmendmentQuote,acceptMixerAmendmentQuote} from "../drinks-amendment-quote.mjs";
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
 for(const name of ["20261216d_drinks_amendment_request.sql","20261216e_drinks_amendment_quote.sql"])sql.exec(readFileSync(new URL("../migrations/"+name,import.meta.url),"utf8"));
 const event={id:"evt",sessions:[{name:"Dinner",pax:120}],approvedDrinksPackages:{draftRevision:2,selection:{alcohol:{packageId:"gold"}}}};
 const planning={revision:6,payload:JSON.stringify({events:[event]})};
 sql.prepare("INSERT INTO weekly_planning_state VALUES(1,?,?)").run(planning.revision,planning.payload);
 const db={prepare(q){return {bind(...args){return {all:async()=>({results:sql.prepare(q).all(...args)}),first:async()=>sql.prepare(q).get(...args),run:async()=>({meta:sql.prepare(q).run(...args)})};}}}};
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
 const context={...input,input:{...request,requestId:r.id}};
 const quote={kind:"Mixer format",previous:{format:"Regular",grossPence:0},next:{format:"Canned",grossPence:12000},delta:{grossPence:12000}};
 await saveMixerAmendmentQuote(db,context,quote);
 await assert.rejects(saveMixerAmendmentQuote(db,context,quote),/DRINKS_AMENDMENT_REVISION_CONFLICT/);
 assert.equal((await readDrinksAmendmentRequests(db,"evt"))[0].status,"Quoted · not released");
 const accepted={...context,input:{...context.input,evidence:"Client email",quotePayload:JSON.stringify(quote)}};
 await assert.rejects(acceptMixerAmendmentQuote(db,{...accepted,input:{...accepted.input,quotePayload:"{}"}}),/DRINKS_AMENDMENT_REVISION_CONFLICT/);
 await acceptMixerAmendmentQuote(db,accepted);
 assert.equal((await readDrinksAmendmentRequests(db,"evt"))[0].status,"Client agreement recorded · not released");
 assert.throws(()=>sql.exec("DELETE FROM ops_drinks_amendment_quote"),/DRINKS_AMENDMENT_QUOTE_IMMUTABLE/);
 assert.throws(()=>sql.exec("DELETE FROM ops_drinks_amendment_acceptance"),/DRINKS_AMENDMENT_ACCEPTANCE_IMMUTABLE/);
 assert.equal(sql.prepare("SELECT revision FROM po_orders").get().revision,5);
 sql.exec("UPDATE weekly_planning_state SET revision=7");
 await assert.rejects(createDrinksAmendmentRequest(db,input),/DRINKS_AMENDMENT_REVISION_CONFLICT/);
 assert.equal((await readDrinksAmendmentRequests(db,"evt")).length,1);
 }finally{sql.close();}
});

test("Mixer format amendment compares original price with revised catalogue price without altering approved package",()=>{
 const approved={selection:{alcohol:{packageId:"gold"}},mixerActivation:{quote:{format:"Canned",vatBasis:"exclusive",vatBasisPoints:2000,netPence:10000,vatPence:2000,grossPence:12000}}};
 const args={approved,sessions:[{name:"Dinner",pax:100}],packages:[{id:"gold",type:"alcohol"}],products:[],format:"Regular",vatBasis:"exclusive",vatBasisPoints:2000};
 const before=JSON.stringify(approved),q=mixerAmendmentQuote(args);
 assert.equal(q.next.grossPence,0);assert.equal(q.delta.grossPence,-12000);assert.equal(JSON.stringify(approved),before);
 assert.throws(()=>mixerAmendmentQuote({...args,format:"Canned"}),/MIXER_AMENDMENT_FORMAT_UNCHANGED/);
 assert.throws(()=>mixerAmendmentQuote({...args,vatBasisPoints:0}),/MIXER_AMENDMENT_VAT_REVIEW_REQUIRED/);
});
