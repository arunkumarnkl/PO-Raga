import test from "node:test";
import assert from "node:assert/strict";
import {normalizePackageRequest,buildApprovedPackagePlan} from "../public/drinks-package-master.mjs";

const products=[{id:"product:1",label:"Regular A",category:"Mixer"},{id:"product:2",label:"Regular B",category:"Mixer"}];
const group={id:"included-mixer",name:"Mixers",mixerGroup:true,kind:"product",fixed:true,limit:null,formula:{method:"existing-po",servingsPerGuest:null},choices:products.map(x=>({label:x.label,ref:x.id}))};
const alcohol={id:"alcohol-test",name:"Alcohol",type:"alcohol",enabled:true,price:10,groups:[group],mixersDefault:false};
const soft={id:"soft-test",name:"Soft",type:"soft",enabled:true,price:5,groups:[group],mixersDefault:false};
const sessions=[{name:"Reception",pax:50},{name:"Dinner",pax:100}];
const request=(mixersRequired,selected={})=>({alcohol:{packageId:alcohol.id,mixersRequired,selected},soft:[],special:[]});
test("Alcohol automatically includes every master-mapped regular mixer even with a legacy opt-out",()=>{
 for(const mixersRequired of [undefined,false,true]){
  const normalized=normalizePackageRequest(request(mixersRequired,{[group.id]:[]}),[alcohol],sessions.map(x=>x.name));
  assert.equal(normalized.alcohol.mixersRequired,true);
  assert.deepEqual(normalized.alcohol.selected[group.id],products.map(x=>x.label));
  const plan=buildApprovedPackagePlan(normalized,[alcohol],sessions,{products,recipes:[],requests:[]});
  assert.equal(plan.scopes.length,1);
  assert.equal(plan.scopes[0].mixersRequired,true);
  assert.deepEqual(plan.items.map(x=>x.ref),products.map(x=>x.id));
  assert.ok(plan.items.every(x=>x.sessions.join("/")=== "Reception/Dinner"));
  assert.deepEqual(plan.missing,[]);
 }
 assert.throws(()=>normalizePackageRequest(request(true,{[group.id]:["Unknown"]}),[alcohol],["Dinner"]),/INVALID_SELECTION_LIMIT_OR_OPTION/);
});
test("Soft package mixer inclusion remains configured rather than compulsory",()=>{
 const normalized=normalizePackageRequest({alcohol:null,soft:[{session:"Dinner",packageId:soft.id,mixersRequired:false,selected:{}}],special:[]},[soft],["Dinner"]);
 assert.equal(normalized.soft[0].mixersRequired,false);
 assert.equal(buildApprovedPackagePlan(normalized,[soft],[sessions[1]],{products,recipes:[]}).items.length,0);
});
test("Unmapped regular mixers flag approval review instead of inventing products",()=>{
 const p={...alcohol,groups:[{...group,choices:[{label:"Unmapped",ref:"product:missing"}]}]};
 const plan=buildApprovedPackagePlan(request(false),[p],sessions,{products,recipes:[]});
 assert.equal(plan.items.length,0);
 assert.equal(plan.missing.length,1);
});
