import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {partitionPlanningAssets} from "../scripts/planning-asset-budget.mjs";
import {PLANNING_ASSETS} from "../planning-embedded.mjs";
const files=["planning.html","planning-redirect.mjs","planning.css","planning.mjs","planning-engine.mjs","planning-method.mjs","planning-import.mjs"];
test("generated Planning maps preserve all public source bytes and URL keys",()=>{
 const originals=Object.fromEntries(files.map(name=>["/"+name,readFileSync(new URL("../public/"+name,import.meta.url),"utf8")]));
 assert.deepEqual(PLANNING_ASSETS,originals);
 const p=partitionPlanningAssets(originals);
 assert.deepEqual({...JSON.parse(p.coreEncoded),...JSON.parse(p.workspaceEncoded)},originals);
 assert.equal(Object.keys(JSON.parse(p.workspaceEncoded)).length,1);
 assert.equal(p.budgets.total,463000);
});
test("asset budget fails closed on either group",()=>{
 assert.throws(()=>partitionPlanningAssets({"/planning.css":"x".repeat(195000)}),/core:/);
 assert.throws(()=>partitionPlanningAssets({"/planning.mjs":"x".repeat(270000)}),/workspace:/);
 assert.throws(()=>partitionPlanningAssets({"/planning.mjs":null}),/Invalid Planning asset/);
});

