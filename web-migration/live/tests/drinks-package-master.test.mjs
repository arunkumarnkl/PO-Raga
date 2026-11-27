import test from "node:test";import assert from "node:assert/strict";
import {DEFAULT_PACKAGES,normalizePackageMaster,packageProjection,normalizePackageRequest} from "../public/drinks-package-master.mjs";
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
