import test from "node:test";
import assert from "node:assert/strict";
import {clientPaymentProjection,readClientPaymentSummary,paymentScopeFromQuote} from "../client-payment-summary.mjs";
import {projectCommercialQuoteRow} from "../drinks-commercial-client.mjs";
import {readDrinksReceivables} from "../drinks-commercial-payments.mjs";
import {sha256Hex} from "../auth.mjs";
const payload=JSON.stringify({labels:{package:"Gold"},terms:{pax:120},amounts:{package:{classification:"add-on",pax:120,ratePence:100,discountPence:0,netPence:10000,vatPence:2000,grossPence:12000},wine:null,netPence:10000,vatPence:2000,grossPence:12000}});
const digest=await sha256Hex(payload);
const row={id:"c",eventId:"evt",packageName:"Gold",revision:2,status:"Confirmed",syncStatus:"Current",grossPence:12000,receivedPence:8000,refundedPence:1000,outstandingPence:5000,overpaidPence:0,paymentStatus:"Part paid",reference:"PRIVATE",actor:"Finance user",netPence:10000,scopeBasis:{id:"c",revision:2,status:"Confirmed",payload,acceptedPredecessor:true},scopeDigest:digest};
const scope=[{id:"c",name:"Gold",revision:1,originalGrossPence:12000,provisional:true,digest}];
test("Client sees only authorised confirmed charges and recorded payment amounts",()=>{
 const rows=clientPaymentProjection([row,{...row,id:"unshared"}],scope);
 assert.deepEqual(rows,[{name:"Gold",originalGrossPence:12000,grossPence:12000,receivedPence:8000,refundedPence:1000,creditPence:0,outstandingPence:5000,overpaidPence:0,status:"Part paid"}]);
 for(const change of [{revision:3},{grossPence:13000},{packageName:"Other"},{status:"Provisional"},{syncStatus:"Needs review"},{scopeDigest:"f".repeat(64)},{scopeBasis:{...row.scopeBasis,acceptedPredecessor:false}},{kind:"mixer"}])assert.deepEqual(clientPaymentProjection([{...row,...change}],scope),[]);
 assert.deepEqual(clientPaymentProjection([row],[]),[]);
 assert.deepEqual(clientPaymentProjection([row],[{...scope[0],digest:undefined}]),[]);
 assert.deepEqual(clientPaymentProjection([row],[{...scope[0],provisional:false,revision:2}]),rows);
});
test("Sharing scope matches the complete public commercial quote, not simply its total",()=>{
 const q=projectCommercialQuoteRow(row.scopeBasis);
 assert.deepEqual(paymentScopeFromQuote([row,{...row,id:"mixer:x",kind:"mixer"}],{rows:[q]}),[{id:"c",name:"Gold",revision:2,originalGrossPence:12000,provisional:false,digest}]);
 for(const change of [{id:"other"},{revision:1},{package:{...q.package,pax:121}},{wine:{label:"Changed"}}])assert.deepEqual(paymentScopeFromQuote([row],{rows:[{...q,...change}]}),[]);
 assert.deepEqual(paymentScopeFromQuote([row],{rows:[]}),[]);
});
test("Private commercial proof is opt-in and requires exact immutable accepted predecessor",async()=>{
 const databaseRow={id:"c",event_id:"evt",revision:2,status:"Confirmed",payload,paid_pence:8000,refunded_pence:1000,sync_status:"Current",accepted_predecessor:1};
 let sqlSeen="";
 const db={prepare(sql){sqlSeen=sql;return {bind(...args){assert.deepEqual(args,["evt"]);return {all:async()=>({results:[databaseRow]})};}};}};
 const [regular]=await readDrinksReceivables(db,["evt"]);
 assert.equal(Object.hasOwn(regular,"scopeBasis"),false);assert.doesNotMatch(sqlSeen,/accepted_predecessor/);
 const [proved]=await readDrinksReceivables(db,["evt"],{scopeProof:true});
 assert.equal(proved.scopeBasis.payload,payload);assert.equal(proved.scopeBasis.acceptedPredecessor,true);
 assert.match(sqlSeen,/h\.payload=c\.payload/);assert.match(sqlSeen,/a\.accepted_revision=c\.revision-1/);
});
test("Legacy, narrow and hidden-permission invitations cannot access payment rows",async()=>{
 const never={prepare(){throw Error("Unexpected query");}};
 assert.equal(await readClientPaymentSummary(never,"evt",{sharePortal:true}),null);
 assert.equal(await readClientPaymentSummary(never,"evt",{sharePortal:true,paymentScope:[{...scope[0],digest:undefined}]}),null);
 assert.equal(await readClientPaymentSummary(never,"evt",{sharePortal:false,paymentScope:scope}),null);
 assert.equal(await readClientPaymentSummary(never,"evt",{sharePortal:true,paymentScope:scope,permissions:{extras:"hidden"}}),null);
 const db={prepare(sql){assert.match(sql,/weekly_planning_state/);return {first:async()=>({payload:JSON.stringify({events:[{id:"evt",clientPortalSettings:{revision:1,permissions:{drinks:"hidden"}}}]})})};}};
 assert.equal(await readClientPaymentSummary(db,"evt",{sharePortal:true,paymentScope:scope}),null);
});
