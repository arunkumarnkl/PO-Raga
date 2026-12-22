import {test} from "node:test";
import assert from "node:assert/strict";
import {DEFAULT_PACKAGES,goldHouseWines,normalizePackageMaster} from "../public/drinks-package-master.mjs";
const products=["Red Wine","white wine","Sparkling Wine / Champagne","Prosecco","Beer"].map((category,i)=>({id:"product:"+i,category,label:"Wine "+i}));
test("Gold house settings reuse product mappings and leave other tiers and wording alone",()=>{
 const draft=normalizePackageMaster(structuredClone(DEFAULT_PACKAGES)),before=structuredClone(draft);
 const rows=goldHouseWines(draft,products);
 assert.deepEqual(rows.map(r=>r.options.map(o=>o[0])),[["product:0"],["product:1"],["product:2","product:3"]]);
 rows.forEach(r=>r.choice.ref=r.options[0][0]);
 const saved=normalizePackageMaster(draft);
 assert.deepEqual(goldHouseWines(saved,products).map(r=>[r.choice.label,r.choice.ref]),[["House Red","product:0"],["House White","product:1"],["Prosecco","product:2"]]);
 const rest=ps=>ps.filter(x=>x.id!=="gold");
 assert.deepEqual(rest(saved),rest(before));
});
test("missing choices and catalogue changes never silently substitute another wine",()=>{
 const draft=structuredClone(DEFAULT_PACKAGES);
 const rows=goldHouseWines(draft,products);
 rows[0].choice.ref="product:old";rows[1].choice.label="Other";
 const again=goldHouseWines(draft,[]);
 assert.equal(again[0].options[0][0],"product:old");assert.equal(again[1].choice,null);
 assert.deepEqual(goldHouseWines([],products),[]);
});
