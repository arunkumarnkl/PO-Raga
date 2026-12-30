import test from "node:test";
import assert from "node:assert/strict";
import {newEventPackageInput} from "../public/operations-workspaces.mjs";
const master={packages:[{id:"no-drinks",type:"soft",groups:[]},{id:"standard-soft",type:"soft",groups:[]},{id:"gold",type:"alcohol",groups:[]}]};
const draft=(sessions,alcoholPackageId="")=>({title:"Test",sessions,alcoholPackageId});
test("custom beverages defer private configuration without sending placeholder IDs",()=>{
 const {details,selection}=newEventPackageInput(draft([{name:"Lunch",pax:50,pack:"__custom-soft"},{name:"Dinner",pax:80,pack:"standard-soft"}],"__custom-alcohol"),master);
 assert.equal(details.sessions[0].pack,"No drinks");
 assert.deepEqual(selection.soft.map(s=>s.packageId),["standard-soft"]);
 assert.equal(selection.alcohol,null);
 assert.ok(!JSON.stringify({details,selection}).includes("__custom"));
});
test("custom packages require guests and eligible sessions",()=>{
 assert.throws(()=>newEventPackageInput(draft([{name:"Lunch",pax:0,pack:"__custom-soft"}]),master),/guest count/);
 assert.throws(()=>newEventPackageInput(draft([{name:"Lunch",pax:50,pack:"no-drinks"}],"__custom-alcohol"),master),/Reception or Dinner/);
 assert.throws(()=>newEventPackageInput(draft([{name:"Dinner",pax:0,pack:"no-drinks"}],"__custom-alcohol"),master),/guest count/);
});
test("standard selections continue to use master package IDs",()=>{
 const {selection}=newEventPackageInput(draft([{name:"Dinner",pax:50,pack:"standard-soft"}],"gold"),master);
 assert.equal(selection.alcohol.packageId,"gold");assert.equal(selection.soft[0].packageId,"standard-soft");
 assert.throws(()=>newEventPackageInput(draft([{name:"Lunch",pax:1,pack:"unknown"}]),master),/available soft/);
});
