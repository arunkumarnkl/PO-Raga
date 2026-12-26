import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {beverageCatalogue,calculateOrder,effectiveMealRules,mealDemand,indexIngredients} from "../po-engine.mjs";
import {SERVICE_PACKAGE_DEFAULTS,buildApprovedPackagePlan,normalizePackageRequest} from "../public/drinks-package-master.mjs";
import {usesTableJuice} from "../public/po-service-view.mjs";
const data=Object.fromEntries(["ingredients","po_rules","po_settings"].map(k=>[k,JSON.parse(readFileSync(new URL("../../../database/"+k+".json",import.meta.url))).rows]));
const beverages=beverageCatalogue(data),sessions=["Breakfast","Lunch","Reception","Dinner"];
function approve(edits,session="Lunch",packageId="standard-soft"){
 const selection={soft:sessions.map(s=>({session:s,packageId,selected:{},mixersRequired:packageId!=="table-only",...(s===session?{beverages:edits}:{})})),special:[]};
 const saved=normalizePackageRequest(selection,SERVICE_PACKAGE_DEFAULTS,sessions);
 return buildApprovedPackagePlan(JSON.parse(JSON.stringify(saved)),SERVICE_PACKAGE_DEFAULTS,sessions.map(name=>({name,pax:120})),{beverages});
}
function calc(plan){
 return calculateOrder(data,{packagePolicy:{...plan,receptionPax:120},mealPackages:{Breakfast:"Full",Lunch:"Full",Dinner:"Full"},guests:{Breakfast:100,Lunch:120,Dinner:100},tables:{Lunch:10}});
}
const pick=(ref,guide)=>({ref:"product:"+ref,guide});
test("one table juice uses its full session guide and can be removed",()=>{
 const plan=approve({Water:[],Juices:[pick(79,"L-Any-TABLE_JUICE-9")]});
 const result=calc(plan),row=id=>result.mealRows.find(r=>r.id===String(id));
 const pack=data.ingredients.find(r=>r[0]===79)[7];
 assert.equal(row(79).Lunch,Number((30/pack).toFixed(4)));
 assert.equal(row(70).Lunch,0);assert.equal(row(54).Lunch,0);
 assert.ok(row(54).Breakfast>0&&row(54).Dinner>0);
 assert.equal(calc(approve({Juices:[]})).mealRows.find(x=>x.id==="70").Lunch,0);
 assert.throws(()=>approve({Juices:[pick(79,"L-Any-TABLE_JUICE-9"),pick(72,"L-Any-TABLE_JUICE-9")]}));
});
test("replacement uses live category formula with the selected pack",()=>{
 const result=calc(approve({Water:[pick(50,"L-Any-54-1")],"Soft Drinks":[],Mixers:[pick(1,beverages.guides.Lunch.find(g=>g.ref==="product:1").key)]}));
 const pack=data.ingredients.find(r=>r[0]===50)[7];
 assert.equal(result.mealRows.find(r=>r.id==="50").Lunch,Number((30/pack).toFixed(4)));
 assert.equal(result.mealRows.find(r=>r.id==="100").Lunch,0);
 assert.ok(result.mealRows.find(r=>r.id==="1").Lunch>0);
});
test("Reception uses its own attendance and does not add to Dinner",()=>{
 assert.throws(()=>approve({Juices:[pick(79,"D-Any-TABLE_JUICE-10")]},"Reception"));
 const result=calc(approve({"Bar Juices":[pick(79,"bar-juice:79")]},"Reception"));
 assert.ok(result.breakdownRows.some(r=>r.id==="79"));
 assert.ok(!result.mealRows.some(r=>r.id==="79"&&r.Dinner));
});
test("reject cross-category, duplicate, invalid session formula and package conflicts",()=>{
 for(const edits of [{Juices:[pick(54,"L-Any-TABLE_JUICE-9")]},{Water:[pick(54,"D-Any-54-1")]},{Water:[pick(54,"L-Any-54-1"),pick(54,"L-Any-54-1")]}])assert.throws(()=>approve(edits));
 assert.throws(()=>approve({"Soft Drinks":[]},"Breakfast","table-only"));
});

test("all regular and Fever Tree mixer rates retain precise demand before order rounding",()=>{
 const rules=JSON.parse(readFileSync(new URL("../../../database/po_rules.json",import.meta.url))).rows;
 const effective=effectiveMealRules(rules.slice(1).map(r=>Object.fromEntries(rules[0].map((k,i)=>[k,r[i]]))));
 for(const guest of [100,250,500]){
  for(const rule of effective.filter(r=>r.group==="Mixers"&&["Regular","Glass"].includes(r.package))){
   const regular=rule.package==="Regular",pack=regular?6:24,rate=regular?15:5;
   assert.equal(rule.formula,"GST/"+rate+"/PACK");
   const demand=mealDemand({rules:[rule],guests:{Dinner:guest},tables:{Dinner:10},mixerPackage:rule.package,explicitBeverage:true},indexIngredients(data.ingredients.slice(1).map(r=>Object.fromEntries(data.ingredients[0].map((k,i)=>[k,r[i]])))));
   assert.equal(demand.issues.length,0);
   assert.ok(Math.abs(demand.details[0].baseUnits-guest/rate)<1e-9);
   assert.ok(Math.abs(demand.details[0].baseUnits/pack-guest/rate/pack)<1e-9);
  }
 }
});
