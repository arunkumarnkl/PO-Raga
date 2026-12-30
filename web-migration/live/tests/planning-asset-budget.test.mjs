import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {transformSync} from "esbuild";
import {partitionPlanningAssets} from "../scripts/planning-asset-budget.mjs";
import {PLANNING_ASSETS} from "../planning-embedded.mjs";
const files=["planning.html","planning-redirect.mjs","planning.css","planning.mjs","planning-engine.mjs","planning-method.mjs","planning-import.mjs"];
test("generated Planning maps preserve URL keys and compact the workspace source",()=>{
 const originals=Object.fromEntries(files.map(name=>["/"+name,readFileSync(new URL("../public/"+name,import.meta.url),"utf8")]));
 const expected={...originals,"/planning.mjs":transformSync(originals["/planning.mjs"],{loader:"js",minifyWhitespace:true,minifyIdentifiers:false,legalComments:"inline",target:"esnext"}).code};
 assert.deepEqual(PLANNING_ASSETS,expected);
 const p=partitionPlanningAssets(expected);
 assert.deepEqual({...JSON.parse(p.coreEncoded),...JSON.parse(p.workspaceEncoded)},expected);
 assert.equal(Object.keys(JSON.parse(p.workspaceEncoded)).length,1);
 assert.equal(p.budgets.total,455000);
});
test("asset budget fails closed on either group",()=>{
 assert.throws(()=>partitionPlanningAssets({"/planning.css":"x".repeat(185000)}),/core:/);
 assert.throws(()=>partitionPlanningAssets({"/planning.mjs":"x".repeat(270000)}),/workspace:/);
 assert.throws(()=>partitionPlanningAssets({"/planning.mjs":null}),/Invalid Planning asset/);
});
