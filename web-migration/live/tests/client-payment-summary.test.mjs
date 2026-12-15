import test from "node:test";
import assert from "node:assert/strict";
import {clientPaymentProjection,readClientPaymentSummary} from "../client-payment-summary.mjs";
const row={id:"c",eventId:"evt",packageName:"Gold",revision:2,status:"Confirmed",syncStatus:"Current",grossPence:12000,receivedPence:8000,refundedPence:1000,outstandingPence:5000,overpaidPence:0,paymentStatus:"Part paid",reference:"PRIVATE",actor:"Finance user",netPence:10000};
const scope=[{id:"c",name:"Gold",revision:1,originalGrossPence:12000,provisional:true}];
test("Client sees only authorised confirmed charges and recorded payment amounts",()=>{
 const rows=clientPaymentProjection([row,{...row,id:"unshared"}],scope);
 assert.deepEqual(rows,[{name:"Gold",originalGrossPence:12000,grossPence:12000,receivedPence:8000,refundedPence:1000,creditPence:0,outstandingPence:5000,overpaidPence:0,status:"Part paid"}]);
 for(const change of [{revision:3},{grossPence:13000},{packageName:"Other"},{status:"Provisional"},{syncStatus:"Needs review"}])assert.deepEqual(clientPaymentProjection([{...row,...change}],scope),[]);
 assert.deepEqual(clientPaymentProjection([row],[]),[]);
});
test("Mixer credits and refunds retain the original explicitly released charge",()=>{
 const mixer={...row,id:"mixer:x",packageName:"Premium mixer · Canned",originalGrossPence:12000,creditPence:6000,grossPence:6000,receivedPence:12000,refundedPence:6000,outstandingPence:0,paymentStatus:"Paid"};
 const [r]=clientPaymentProjection([mixer],[{id:mixer.id,name:mixer.packageName,revision:2,originalGrossPence:12000}]);
 assert.equal(r.originalGrossPence,12000);assert.equal(r.creditPence,6000);assert.equal(r.grossPence,6000);assert.equal(r.refundedPence,6000);
 assert.equal(Object.hasOwn(r,"id"),false);
});
test("Legacy, narrow and hidden-permission invitations cannot access payment rows",async()=>{
 const never={prepare(){throw Error("Unexpected query");}};
 assert.equal(await readClientPaymentSummary(never,"evt",{sharePortal:true}),null);
 assert.equal(await readClientPaymentSummary(never,"evt",{sharePortal:false,paymentScope:scope}),null);
 assert.equal(await readClientPaymentSummary(never,"evt",{sharePortal:true,paymentScope:scope,permissions:{extras:"hidden"}}),null);
 const db={prepare(sql){assert.match(sql,/weekly_planning_state/);return {first:async()=>({payload:JSON.stringify({events:[{id:"evt",clientPortalSettings:{revision:1,permissions:{drinks:"hidden"}}}]})})};}};
 assert.equal(await readClientPaymentSummary(db,"evt",{sharePortal:true,paymentScope:scope}),null);
});
