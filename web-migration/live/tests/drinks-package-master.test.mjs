import test from "node:test";import assert from "node:assert/strict";
import {DEFAULT_PACKAGES,normalizePackageMaster,packageProjection,normalizePackageRequest,buildApprovedPackagePlan,packagePOPrefill,normalizeEventPackagePrices,applyEventPackagePrices} from "../public/drinks-package-master.mjs";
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

test("Package defaults survive normalisation and client projection without exposing private cost or mapping",()=>{
 const packages=structuredClone(DEFAULT_PACKAGES),p=packages[0];p.costMethod="manual";p.manualCost=2.5;p.groups[0].choices[0].defaultSelected=true;
 const normal=normalizePackageMaster(packages),client=packageProjection(normal,true)[0];
 assert.equal(normal[0].manualCost,2.5);assert.equal(client.manualCost,undefined);assert.equal(client.costMethod,undefined);
 assert.equal(client.groups[0].choices[0].defaultSelected,true);assert.equal(client.groups[0].choices[0].ref,undefined);
 p.groups[0].limit=0;assert.throws(()=>normalizePackageMaster(packages),/DEFAULT_SELECTION_EXCEEDS_LIMIT/);
 p.groups[0].limit=3;delete p.manualCost;assert.throws(()=>normalizePackageMaster(packages),/MANUAL_PACKAGE_COST_REQUIRED/);
});
test("Archived soft packages remain in master but are not offered to new client selections",()=>{
 const packages=structuredClone(DEFAULT_PACKAGES);packages[0].enabled=false;
 const normal=normalizePackageMaster(packages);assert.equal(normal[0].id,packages[0].id);
 assert.ok(!packageProjection(normal).some(p=>p.id===packages[0].id));
});

test("Authorised event price override affects only selected package pricing, never master or PO item quantities",()=>{
 const packages=structuredClone(DEFAULT_PACKAGES),selection={alcohol:null,soft:[{session:"Lunch",packageId:"silver-soft",selected:{}}],special:[]};
 const overrides=normalizeEventPackagePrices([{packageId:"silver-soft",price:4.25,reason:"Agreed event price"}],selection,packages);
 const effective=applyEventPackagePrices(packages,overrides);
 assert.equal(packages[0].price,5);assert.equal(effective[0].price,4.25);
 assert.deepEqual(effective[0].groups,packages[0].groups);
 const client=packageProjection(effective,true)[0];
 assert.equal(client.price,4.25);assert.equal(client.reason,undefined);assert.equal(packageProjection(effective,false)[0].price,undefined);
 const snapshot=buildApprovedPackagePlan(selection,effective,[{name:"Lunch",pax:200}],{products:[],recipes:[],requests:[]});
 assert.equal(snapshot.scopes[0].price,4.25);
 assert.throws(()=>normalizeEventPackagePrices([{packageId:"gold",price:4,reason:"Not selected"}],selection,packages),/INVALID_EVENT_PACKAGE_PRICE/);
 assert.throws(()=>normalizeEventPackagePrices([{packageId:"silver-soft",price:4.251,reason:"Too precise"}],selection,packages),/INVALID_EVENT_PACKAGE_PRICE/);
 assert.throws(()=>normalizeEventPackagePrices([{packageId:"silver-soft",price:4,reason:" "}],selection,packages),/INVALID_EVENT_PACKAGE_PRICE/);
 assert.throws(()=>normalizeEventPackagePrices([...overrides,...overrides],selection,packages),/DUPLICATE_PACKAGE_ENTRY/);
 assert.deepEqual(normalizeEventPackagePrices([],selection,packages),[]);
});

test("PO service review compares choices, not quantities or suppliers; private proposal is exact and bounded",async()=>{
 const {procurementChoiceReview,proposeProcurementChoices}=await import("../public/drinks-package-master.mjs");
 const beer={id:"10",name:"Beer"},opt={alcohol:[beer],recipes:[]},sessions=[{name:"Dinner",pax:100}],plan={items:[{kind:"product",groupId:"beer",ref:"product:10",label:"Beer",formula:{method:"existing-po"},sessions:["Dinner"]}]};
 assert.deepEqual(procurementChoiceReview({plan,alcohol:[{id:"10",override:9,source:"Other"}],sessions,options:opt}).lines,[]);
 assert.match(procurementChoiceReview({plan,alcohol:[],sessions,options:opt}).lines[0],/missing PO product/);
 const initial={alcohol:{packageId:"gold",selected:{}},soft:[],special:[]};
 const packages=[{id:"gold",enabled:true,groups:[{id:"beer",name:"Beer",kind:"product",fixed:false,limit:1,choices:[{label:"Beer",ref:"product:10"},{label:"Other",ref:"product:11"}]}]}];
 const r=proposeProcurementChoices(initial,packages,["Dinner"],{productRefs:["product:10","product:11"],recipeRefs:[]});
 assert.deepEqual(r.selection.alcohol.selected.beer,["Beer"]);assert.equal(r.added.length,1);assert.match(r.unresolved[0],/choice limit/);assert.deepEqual(initial.alcohol.selected,{});
 const shared=proposeProcurementChoices(initial,packages,["Reception","Dinner"],{recipeRefs:[{ref:"recipe:Example",session:"Dinner"}]});
 assert.equal(shared.added.length,0);assert.match(shared.unresolved[0],/manually/);
});
