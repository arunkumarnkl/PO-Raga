import {test} from "node:test";
import assert from "node:assert/strict";
import {DEFAULT_PACKAGES,houseWineTiers,applyGoldHouseWines,normalizePackageMaster} from "../public/drinks-package-master.mjs";
import {inheritPackageChoices} from "../package-inheritance.mjs";
const products=["Red Wine","white wine","Sparkling Wine / Champagne","Prosecco","Beer","Red Wine","Sparkling Wine / Champagne"].map((category,i)=>({id:"product:"+i,category,label:i===6?"Brut Baron de Marck by Gobillard Champagne":i===2?"Bel Canto Prosecco":"Wine "+i}));
const setup=()=>normalizePackageMaster(inheritPackageChoices(DEFAULT_PACKAGES));
test("copy Gold to all tiers, then independently override Diamond and round-trip the actual master",()=>{
 const draft=setup(),tiers=()=>houseWineTiers(draft,products);
 assert.deepEqual(tiers()[0].rows.map(r=>r.options.map(o=>o[0])),[["product:0","product:5"],["product:1"],["product:2","product:3","product:6"]]);
 tiers()[0].rows.forEach(r=>r.set(r.options[0][0]));
 assert.equal(tiers()[2].rows[2].choice.label,"House Champagne");
 tiers()[2].rows[2].set("product:6");
 applyGoldHouseWines(tiers());
 tiers()[1].rows[0].set("product:5");
 const saved=houseWineTiers(normalizePackageMaster(inheritPackageChoices(draft,{products})),products);
 assert.deepEqual(saved.map(t=>t.rows.map(r=>r.choice.ref)),[0,5,0].map((i,j)=>["product:"+i,"product:1",j===2?"product:6":"product:2"]));
 for(const t of saved)assert.deepEqual(t.rows.map(r=>r.choice.label),["House Red","House White",t.id==="platinum"?"House Champagne":"Prosecco"]);
});
test("missing or stale choices do not cause partial updates or automatic substitution",()=>{
 const draft=setup(),rows=houseWineTiers(draft,products)[0].rows;
 assert.throws(()=>rows[0].set("product:4"));
 rows[0].choice.ref="product:old";rows[1].choice.label="Other";
 const again=houseWineTiers(draft,[]),before=structuredClone(draft);
 assert.equal(again[0].rows[0].options[0][0],"product:old");assert.equal(again[0].rows[1].choice,null);
 assert.throws(()=>applyGoldHouseWines(again));assert.deepEqual(draft,before);
});
