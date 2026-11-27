import test from "node:test";import assert from "node:assert/strict";
import {DEFAULT_PACKAGES,normalizePackageMaster,packageProjection,normalizePackageRequest,buildApprovedPackagePlan,packagePOPrefill} from "../public/drinks-package-master.mjs";
test("Five brochure tiers retain prices and limits; public projection excludes prices unless enabled",()=>{
 const p=normalizePackageMaster(DEFAULT_PACKAGES);assert.deepEqual(p.map(x=>x.price),[5,6.5,16.99,19.99,23.99]);assert.equal(p[3].groups.find(g=>g.id==="spirits").limit,7);
 assert.equal(packageProjection(p)[0].price,undefined);assert.equal(packageProjection(p,true)[0].price,5);assert.equal(packageProjection(p)[0].groups[0].formula,undefined);
});
test("Per-meal soft choices and one alcohol tier; special requests cannot inject product names or exceed limits",()=>{
 const input={alcohol:{packageId:"gold",selected:{beer:["Corona"]}},soft:[{session:"Lunch",packageId:"silver-soft",selected:{fizzy:["Coke"]}}],special:[{session:"Lunch",kind:"catalogue",itemId:"product:1",label:"Injected",note:"Check"},{session:"Lunch",kind:"custom",label:"Special drink",note:""}]};
 const r=normalizePackageRequest(input,DEFAULT_PACKAGES,["Lunch"],[{id:"product:1",label:"Orange juice"}]);assert.equal(r.special[0].label,"Orange juice");assert.equal(r.special[1].label,"Special drink");
 assert.throws(()=>normalizePackageRequest({...input,alcohol:{packageId:"gold",selected:{beer:["Corona","Heineken"]}}},DEFAULT_PACKAGES,["Lunch"]));
 assert.throws(()=>normalizePackageRequest({...input,soft:[...input.soft,...input.soft]},DEFAULT_PACKAGES,["Lunch"]));
});
test("Admin master validates formula configuration and mapping shape",()=>{const p=structuredClone(DEFAULT_PACKAGES);p[0].groups[0].limit=100;assert.throws(()=>normalizePackageMaster(p));const q=structuredClone(DEFAULT_PACKAGES);q[0].groups[0].formula={method:"servings-per-guest",servingsPerGuest:2};assert.throws(()=>normalizePackageMaster(q));});

test("Client-safe package projection can be selected without exposing internal product mappings",()=>{const result=normalizePackageRequest({alcohol:{packageId:"gold",selected:{beer:["Corona"]}},soft:[],special:[]},packageProjection(DEFAULT_PACKAGES),["Dinner"]);assert.equal(result.alcohol.packageId,"gold");});

test("Approved alcohol scope covers the overlapping reception soft package but retains the lunch package",()=>{
 const p=structuredClone(DEFAULT_PACKAGES);p.find(x=>x.id==="gold").groups=[{id:"beer",name:"Beer",kind:"product",fixed:false,limit:1,choices:[{label:"Corona",ref:"product:900"}],formula:{method:"existing-po",servingsPerGuest:null}}];
 p.find(x=>x.id==="silver-soft").groups=[{id:"table-juice",name:"Table juice",kind:"product",fixed:false,limit:1,choices:[{label:"Orange",ref:"product:100"}],formula:{method:"existing-po",servingsPerGuest:null}}];
 const selection={alcohol:{packageId:"gold",selected:{beer:["Corona"]}},soft:[{session:"Reception",packageId:"silver-soft",selected:{"table-juice":["Orange"]}},{session:"Lunch",packageId:"silver-soft",selected:{"table-juice":["Orange"]}}],special:[]};
 const options={products:[{id:"product:900",label:"Corona",category:"Beers"},{id:"product:100",label:"Orange Juice",category:"Juices"}],recipes:[],requests:[]};
 const plan=buildApprovedPackagePlan(selection,p,[{name:"Lunch"},{name:"Reception"},{name:"Dinner"}],options);
 assert.deepEqual(plan.missing,[]);assert.deepEqual(plan.covered,[{session:"Reception",packageId:"silver-soft"}]);
 assert.deepEqual(plan.items.map(i=>[i.ref,i.sessions]),[["product:900",["Reception","Dinner"]],["product:100",["Lunch"]]]);
 const result=packagePOPrefill(plan,[{name:"Lunch",pax:200}],{alcohol:[{id:"900"}],juices:[{id:"100"}]});assert.equal(result.alcohol[0].id,"900");assert.deepEqual(result.juiceIds,{Lunch:"100"});
 const missing=buildApprovedPackagePlan(selection,p,[{name:"Lunch"},{name:"Reception"},{name:"Dinner"}],{...options,products:[]});assert.ok(missing.missing.length);assert.equal(missing.items.length,0);
});
test("Manual-review product choices do not silently enter the alcohol calculator",()=>{
 const plan={items:[{label:"Special spirit",groupId:"spirits",kind:"product",ref:"product:705",formula:{method:"manual-review"},sessions:["Dinner"]}]};
 const result=packagePOPrefill(plan,[{name:"Dinner",pax:200}],{alcohol:[{id:"705"}]});assert.equal(result.alcohol.length,0);assert.match(result.warnings.join(" "),/manual procurement review/);
});
