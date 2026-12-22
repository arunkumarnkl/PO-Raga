import test from "node:test";
import assert from "node:assert/strict";
import {DEFAULT_PACKAGES,withServicePackages,normalizePackageMaster,packageProjection,normalizePackageRequest,buildApprovedPackagePlan} from "../public/drinks-package-master.mjs";
import {addRecipeChoices} from "../drinks-package-api.mjs";
const recipes=["Indian Drink","Mocktails","Gin","Rum"].map((category,i)=>({category,id:"recipe:"+i,label:"Drink "+i}));
for(const id of ["silver-soft","gold-soft"])test(id+" applies two choices per arrival group without changing the source master",()=>{
 const input=structuredClone(DEFAULT_PACKAGES);
 const master=normalizePackageMaster(withServicePackages(withServicePackages(input)));
 const packages=addRecipeChoices(master,{recipes});
 const pkg=packageProjection(packages).find(p=>p.id===id);
 const groups=pkg.groups.filter(g=>g.kind==="recipe");
 assert.deepEqual(groups.map(g=>g.id).sort(),id==="silver-soft"?["mocktails"]:["cocktails","mocktails"]);
 assert.deepEqual(input,DEFAULT_PACKAGES);
 for(const g of groups){assert.equal(g.limit,2);assert.match(g.name,/arrival only/);assert.equal(g.choices.length,2)}
 const selected=Object.fromEntries(groups.map(g=>[g.id,g.choices.map(c=>c.label)]));
 const selection={soft:[{session:"Dinner",packageId:id,selected}],special:[],alcohol:null};
 const plan=buildApprovedPackagePlan(selection,packages,[{name:"Dinner",pax:100}],{recipes,products:[]});
 assert.equal(plan.items.filter(i=>i.kind==="recipe").length,groups.length*2);
 selected.mocktails.push("Drink 2");
 assert.throws(()=>normalizePackageRequest(selection,packages,["Dinner"]));
});
