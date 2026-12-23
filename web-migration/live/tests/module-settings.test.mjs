import test from "node:test";
import assert from "node:assert/strict";
import {settingsSections} from "../public/related-settings.mjs";
import {withServicePackages,DEFAULT_PACKAGES, normalizePackageMaster,packagePOPrefill} from "../public/drinks-package-master.mjs";
test("Master directory lists each pane once and shortcuts respect access",()=>{
 const panes=settingsSections("all",()=>true).flatMap(([,keys])=>keys);
 assert.equal(panes.length,22);
 assert.equal(new Set(panes).size,22);
 for(const scope of ["purchaseGroup","planning","menuGroup","staffing","resource","kitchen","menu","event","finance","stock","routing","reports"]){
  assert.deepEqual(settingsSections(scope,()=>false),[]);
  const [[,keys]]=settingsSections(scope,()=>true);
  assert.ok(keys.every(k=>panes.includes(k)));
 }
 assert.deepEqual(settingsSections("purchaseGroup",k=>k==="formulas"),[["Purchase Orders",["formulas"]]]);
});
test("custom cocktail choices and allowance survive normalisation and leave mocktails independent",()=>{
 const packages=withServicePackages(normalizePackageMaster(DEFAULT_PACKAGES));
 const soft=packages.find(p=>p.id==="gold-soft");
 const g=soft.groups.find(g=>g.id==="cocktails");
 Object.assign(g,{ownChoices:true,limit:1,choices:[{label:"Sun",ref:"recipe:Sun"}],formula:{method:"shared-per-guest",servingsPerGuest:1.5}});
 const read=withServicePackages(normalizePackageMaster(normalizePackageMaster(packages))).find(p=>p.id===soft.id).groups.find(x=>x.id===g.id);
 assert.equal(read.limit,1);assert.deepEqual(read.choices,g.choices);
 const recipes=["Sun","Sky","Mint"].map(name=>({name}));
 const plan={items:recipes.map(({name},i)=>({sessions:["Lunch"],productName:name,kind:"recipe",groupId:i===2?"mocktails":"cocktails",formula:i===2?{method:"existing-po"}:read.formula}))};
 const {drinks}=packagePOPrefill(plan,[{name:"Lunch",pax:102}],{recipes});
 assert.deepEqual(drinks.map(x=>x.servings).sort((a,b)=>a-b),[76,77,102]);
 g.formula.servingsPerGuest=0;
 assert.throws(()=>normalizePackageMaster(packages),/RECIPE_RATE_REQUIRED/);
});
