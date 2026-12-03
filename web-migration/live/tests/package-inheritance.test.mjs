
import test from "node:test";
import assert from "node:assert/strict";
import {DEFAULT_PACKAGES,normalizePackageMaster} from "../public/drinks-package-master.mjs";
import {inheritPackageChoices} from "../package-inheritance.mjs";

const group=(packages,id,g)=>packages.find(p=>p.id===id).groups.find(x=>x.id===g);
const labels=g=>g.choices.map(c=>c.label);

test("Higher alcohol tiers inherit lower-tier spirits and wine",()=>{
 const result=inheritPackageChoices(DEFAULT_PACKAGES);
 assert.ok(labels(group(result,"diamond","spirits")).includes("Gordons"));
 assert.ok(labels(group(result,"platinum","spirits")).includes("Gordons"));
 assert.ok(labels(group(result,"platinum","wine-red")).includes("House Red"));
 assert.ok(labels(group(result,"platinum","wine-white")).includes("House White"));
 assert.equal(group(result,"platinum","spirits").limit,9);
 assert.equal(group(result,"diamond","spirits").limit,7);
 assert.equal(group(result,"gold","spirits").limit,5);
});

test("Lower soft choices remain optional and fixed inclusions unchanged",()=>{
 const result=inheritPackageChoices(DEFAULT_PACKAGES);
 assert.ok(labels(group(result,"gold","fizzy-extra")).includes("Fanta"));
 assert.ok(labels(group(result,"platinum","juice")).includes("Orange"));
 assert.equal(group(result,"gold","fizzy-extra").fixed,false);
 assert.equal(group(result,"gold","fizzy-extra").limit,null);
 assert.deepEqual(group(result,"gold","fizzy"),group(DEFAULT_PACKAGES,"gold","fizzy"));
 assert.deepEqual(group(result,"platinum","welcome"),group(DEFAULT_PACKAGES,"platinum","welcome"));
});

test("Inheritance is repeatable without duplicating choices",()=>{
 const first=inheritPackageChoices(DEFAULT_PACKAGES);
 assert.deepEqual(inheritPackageChoices(first),first);
 assert.doesNotThrow(()=>normalizePackageMaster(first));
});

test("Inherited aliases with identical product IDs are not duplicated",()=>{
 const input=structuredClone(DEFAULT_PACKAGES);
 group(input,"gold","spirits").choices.push({
  label:"Alternative Gordon label",ref:"product:757"
 });
 group(input,"diamond","spirits").choices.push({
  label:"Gordons",ref:"product:757"
 });
 const result=inheritPackageChoices(input);
 assert.equal(group(result,"diamond","spirits").choices.filter(c=>c.ref==="product:757").length,1);
});
