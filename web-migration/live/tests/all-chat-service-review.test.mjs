import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {reviewServiceAmendment,serviceProposal} from "../drinks-service-review.mjs";
import {readDrinksAmendmentRequests} from "../drinks-amendment-request.mjs";

test("Rebooking needs a real changed date and charges must be exact nonnegative pence",()=>{
 const proposal=(proposedDate,proposedPence=500)=>serviceProposal("Rebooking","2027-03-01",1000,{proposedDate,proposedPence,terms:"Move dinner"});
 for(const d of [null,"2027-02-29","2027-03-01","2027-12-32"])assert.throws(()=>proposal(d));
 for(const n of [-1,0.5,"500",null])assert.throws(()=>proposal("2027-04-01",n));
 assert.equal(proposal("2028-02-29").deltaPence,-500);
});
test("Service proposals and recorded decisions preserve accepted operations and reject stale revisions",async()=>{
 const sql=new DatabaseSync(":memory:");
 try{
 const db={prepare(query){const s=sql.prepare(query);let args=[];return {bind(...a){args=a;return this},first:()=>s.get(...args),all:()=>({results:s.all(...args)}),run:()=>({meta:s.run(...args)})}}};
 sql.exec(`CREATE TABLE weekly_planning_state(singleton,revision,payload);
 CREATE TABLE ops_drinks_package_requests(event_id,revision,payload);
 CREATE TABLE ops_drinks_package_master(singleton,revision);
 CREATE TABLE ops_drinks_commercial(event_id,id,revision,status,payload);
 CREATE TABLE weekly_planning_po_links(event_id,order_id,input_stamp);
 CREATE TABLE po_orders(id,po_number,revision,status);
 CREATE TABLE ops_drinks_amendment_request(id TEXT PRIMARY KEY,event_id,kind,basis,requested_change,reason,requested_at);
 CREATE TABLE ops_drinks_amendment_quote(request_id,payload);
 CREATE TABLE ops_drinks_amendment_acceptance(request_id,recorded_at);
 CREATE TABLE ops_mixer_amendment_release(request_id,approved_at);
 CREATE TABLE ops_mixer_replacement_release(request_id,approved_at);
 CREATE TABLE ops_mixer_linked_release(request_id,approved_at);
 CREATE TABLE ops_mixer_po_proposal(request_id,review_digest);
 INSERT INTO ops_drinks_package_requests VALUES('e',1,'{}');
 INSERT INTO ops_drinks_commercial VALUES('e','c',2,'Confirmed','{"amounts":{"grossPence":9000}}');
 INSERT INTO weekly_planning_po_links VALUES('e','o','stamp');
 INSERT INTO po_orders VALUES('o','PO1',1,'Draft');`);
 sql.exec(readFileSync(new URL("../migrations/20261216m_service_review.sql",import.meta.url),"utf8"));
 const approved={mixerActivation:{quote:{grossPence:1000}}},event={id:"e",date:"2027-02-04",sessions:[],approvedDrinksPackages:approved};
 const planning={revision:5,payload:JSON.stringify({events:[event]})};
 sql.prepare("INSERT INTO weekly_planning_state VALUES(1,5,?)").run(planning.payload);
 const basis=JSON.stringify({approved,sessions:[],planningRevision:5,packageRevision:1,masterRevision:0,commercial:[{id:"c",revision:2,status:"Confirmed"}],orders:[{id:"o",revision:1,input_stamp:"stamp",status:"Draft"}]});
 for(const kind of ["Service","Cancellation","Rebooking","Mixer format"]){
  sql.prepare("INSERT INTO ops_drinks_amendment_request VALUES(?,'e',?,?,'request','reason',1)").run(kind,kind,basis);
  const run=(patch={},authorised=true)=>reviewServiceAmendment(db,{actor:{id:"p",authorised},eventId:"e",event,planning,current:{revision:1,payload:"{}"},masterRevision:0,input:{requestId:kind,confirm:true,action:"service-proposal",terms:"Revised terms",proposedPence:2500,proposedDate:kind==="Rebooking"?"2027-03-10":null,...patch}});
  await assert.rejects(run({},false),/ROLE_FORBIDDEN/);
  if(kind==="Mixer format"){await assert.rejects(run(),/SERVICE_AMENDMENT_REQUEST_REQUIRED/);continue;}
  assert.equal((await run()).released,false);
  await assert.rejects(run(),/REVISION_CONFLICT/);
  const read=async()=> (await readDrinksAmendmentRequests(db,"e")).find(r=>r.id===kind);
  const proposal=(await read()).serviceProposal;
  assert.equal(JSON.parse(proposal).deltaPence,-7500);
  const response={action:"service-response",decision:kind==="Cancellation"?"Declined":"Accepted",proposal,evidence:"Email 42"};
  await assert.rejects(run({...response,evidence:" "}));
  await assert.rejects(run({...response,proposal:proposal+" "}),/REVISION_CONFLICT/);
  sql.exec("UPDATE po_orders SET revision=2");
  await assert.rejects(run(response),/REVISION_CONFLICT/);
  sql.exec("UPDATE po_orders SET revision=1");
  await run(response);
  assert.equal((await read()).serviceDecision,response.decision);
  await assert.rejects(run(response),/REVISION_CONFLICT/);
 }
 assert.throws(()=>sql.exec("DELETE FROM ops_drinks_service_response"),/IMMUTABLE/);
 assert.throws(()=>sql.exec("UPDATE ops_drinks_service_proposal SET proposed_by='other'"),/IMMUTABLE/);
 assert.equal(sql.prepare("SELECT payload FROM weekly_planning_state").get().payload,planning.payload);
 assert.equal(sql.prepare("SELECT revision FROM ops_drinks_commercial").get().revision,2);
 assert.equal(sql.prepare("SELECT revision FROM po_orders").get().revision,1);
 }finally{sql.close();}
});
