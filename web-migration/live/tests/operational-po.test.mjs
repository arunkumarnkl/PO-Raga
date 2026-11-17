import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {calculateOrder,finalOrders,indexIngredients,isSoftPackageProduct,records} from "../po-engine.mjs";
import {validatePlan} from "../po-api.mjs";
import {supplierItems} from "../supplier-docx.mjs";
import {masterSelection} from "../po-master-options.mjs";

const data=Object.fromEntries(["ingredients","recipe","po_rules","po_settings","po_alcohol_matrix","po_supplier_prices"].map(name=>[name,JSON.parse(fs.readFileSync("../database/"+name+".json")).rows]));
const row=(order,id)=>order.find(x=>x.id===id);
test("Imported breakfast/dinner juice rates use cases and lunch uses 25 bottles per 100 guests",()=>{
 const r=calculateOrder(data,validatePlan({guests:{Breakfast:140,Lunch:100,Dinner:168},juiceIds:{Breakfast:"72",Lunch:"70",Dinner:"71"},softPackage:"Regular"}));
 assert.ok(Math.abs(row(r.breakdownRows,"72").components.Breakfast-1.4)<1e-10);
 assert.equal(row(r.breakdownRows,"70").components.Lunch*12,25);
 assert.ok(Math.abs(row(r.breakdownRows,"71").components.Dinner-1.4)<1e-10);
 assert.equal(row(r.order,"72").quantity,2);
 assert.equal(row(r.order,"70").quantity,3);
 assert.equal(row(r.order,"71").quantity,2);
 assert.deepEqual(r.meta.tableCount,{Breakfast:14,Lunch:10,Dinner:17});
});
test("Table ratio is editable and an explicit per-meal table count wins",()=>{
 const r=calculateOrder(data,validatePlan({guests:{Breakfast:101,Lunch:100},guestsPerTable:8,tables:{Breakfast:9}}));
 assert.equal(r.meta.tableCount.Breakfast,9);
 assert.equal(r.meta.tableCount.Lunch,13);
 assert.throws(()=>validatePlan({guestsPerTable:0}),/INVALID_GUESTS_PER_TABLE/);
});
test("Package garnish is added once, proportionally to the largest session, with final rounding up",()=>{
 for(const [alcoholPackage,softPackage] of [[true,"None"],[false,"Glass"],[true,"Canned"],[false,"None"]]){
  const r=calculateOrder(data,validatePlan({guests:{Breakfast:120,Lunch:140,Dinner:135},alcoholPackage,softPackage}));
  const active=alcoholPackage||softPackage!=="None";
  assert.equal(row(r.order,"160")?.quantity,active?3:undefined);
  assert.equal(row(r.order,"152")?.quantity,active?6:undefined);
  if(active)assert.equal(row(r.breakdownRows,"160").components.Lunch,2.8);
 }
});
test("Catalog and ad hoc additions are consolidated, rounded up and survive the saved export shape",()=>{
 const input=validatePlan({guests:{Breakfast:100},manualItems:[
  {key:"water",catalogId:"54",quantity:1.4,remarks:"Spare"},
  {key:"extra",name:"Pallet labels",unit:"boxes",category:"Others",source:"Unit",quantity:1.4}
 ]});
 const r=calculateOrder(data,input);
 assert.equal(row(r.order,"54").quantity,4); // 20/12 cases + 1.4 cases
 assert.match(row(r.order,"54").remarks,/Spare/);
 assert.equal(row(r.order,"manual-extra").quantity,2);
 assert.equal(row(r.order,"manual-extra").priceMissing,true);
 assert.equal(r.totals.unpriced,r.order.filter(x=>x.priceMissing).length);
 const unit=supplierItems(r,"Unit",indexIngredients(records(data.ingredients))).find(x=>x.id==="manual-extra");
 assert.deepEqual(unit,{id:"manual-extra",category:"Others",item:"Pallet labels",quantity:2,unit:"boxes",remarks:""});
 assert.throws(()=>validatePlan({manualItems:[{key:"a",catalogId:"1",quantity:-1}]}),/INVALID_MANUAL_ITEM/);
 assert.throws(()=>validatePlan({...input,manualItems:[input.manualItems[0],input.manualItems[0]]}),/INVALID_MANUAL_ITEM/);
});
test("Rounding never drops real positive demand or a fractional manual override",()=>{
 const master=indexIngredients(records(data.ingredients));
 assert.equal(row(finalOrders([],{"54":12.0000000005},{},master),"54").quantity,2);
 assert.equal(row(finalOrders([],{"54":1e-11},{},master),"54").quantity,1);
 assert.equal(row(finalOrders([],{"54":12},{},master,{}, {},{"54":1.4}),"54").quantity,2);
});
test("Only the chosen event contact syncs from D1 and manual numbers are kept",()=>{
 const contacts=[{name:"Duty Manager",phone:"07700000001"}];
 assert.equal(masterSelection(contacts,"","").phone,"");
 assert.equal(masterSelection(contacts,"Duty Manager","07700000002").phone,"07700000002");
});

test("A selected alcohol item without a guide stays editable in its source group",()=>{
 const input={guests:{Dinner:100},softPackage:"None",alcoholPackage:true,alcohol:[{id:"705",service:"Unknown service"}]};
 const missing=calculateOrder(data,validatePlan(input));
 assert.deepEqual(missing.unresolvedGuides,["705"]);
 assert.equal(row(missing.breakdownRows,"705").editable.Alcohol,true);
 assert.match(row(missing.breakdownRows,"705").warning,/No quantity guide/);
 assert.equal(row(missing.order,"705"),undefined);
 const resolved=calculateOrder(data,validatePlan({...input,componentOverrides:{"705":{Alcohol:3}}}));
 assert.deepEqual(resolved.unresolvedGuides,[]);
 assert.equal(row(resolved.breakdownRows,"705").warning,undefined);
 assert.equal(row(resolved.order,"705").quantity,3);
 assert.deepEqual(resolved.issues,[]);
 const manual=calculateOrder(data,validatePlan({...input,alcohol:[{...input.alcohol[0],override:2}]}));
 assert.deepEqual(manual.issues,[]);
 assert.deepEqual(manual.unresolvedGuides,[]);
 assert.equal(row(manual.order,"705").quantity,2);
});

test("No soft drink package excludes all four groups from meal, hybrid, recipe, manual and saved export quantities",()=>{
 const masters=indexIngredients(records(data.ingredients));
 const fixture={...data,
  recipe:[["Category","Drink","54","70","1","100","705","152"],["","",...["54","70","1","100","705","152"].map(id=>masters[id].item)],["Vodka","Package Test",50,50,50,50,50,1]],
  hybridGuides:[{ingredient_id:"54",meal:"Breakfast",method:"fixed",fixed_units:12,active:1}]
 };
 const input=validatePlan({guests:{Breakfast:140,Lunch:100,Dinner:168},smallWater:true,softPackage:"None",mixerPackage:"Glass",alcoholPackage:true,
  drinks:[{name:"Package Test",servings:40}],alcohol:[{id:"705",service:"Bar"}],
  manualItems:[{key:"juice",catalogId:"70",quantity:3},{key:"water",name:"Extra water",category:"Water",source:"Unit",unit:"Case",quantity:5},{key:"garnish",name:"Extra garnish",category:"Garnish",source:"Unit",unit:"Box",quantity:1}],
  sourceOverrides:{"54":"Unit"},quantityOverrides:{"54":4},componentOverrides:{"70":{RecDrinks:2}}});
 const off=calculateOrder(fixture,input);
 assert.deepEqual(off.issues,[]);
 assert.ok(off.breakdownRows.some(x=>x.id==="705"));
 assert.ok(off.order.some(x=>x.id==="manual-garnish"));
 assert.ok(off.order.some(x=>x.id==="152"));
 for(const row of [...off.order,...off.breakdownRows,...off.mealRows]){
  assert.ok(!isSoftPackageProduct(masters[row.id]||row),row.id);
 }
 assert.ok(!supplierItems(off,"Unit",masters).some(x=>x.item==="Extra water"));
 const on=calculateOrder(fixture,{...input,softPackage:"Regular"});
 for(const iid of ["54","70","100","manual-water"])assert.ok(on.order.some(x=>x.id===iid),iid);
 assert.ok(on.breakdownRows.some(x=>isSoftPackageProduct(masters[x.id])&&masters[x.id].category.includes("Mixers")));
});

test("A half-case per hall is rounded independently, with pooled comparison and manual final choice",()=>{
 const fixture={...data,
  recipe:[["Category","Drink","54"],["","","Still Hildon"],["Mocktails","Hall Test",500]],
  po_rules:[data.po_rules[0]],hybridGuides:[]
 };
 const common={guests:{Dinner:100},softPackage:"Regular",drinks:[{name:"Hall Test",servings:12,session:"Reception"},{name:"Hall Test",servings:12,session:"Dinner"}]};
 const pooled=calculateOrder(fixture,validatePlan({...common,halls:{Default:"Main Hall"}}));
 assert.equal(row(pooled.order,"54").quantity,1);
 assert.deepEqual(row(pooled.order,"54").orderHallQuantities,[{hall:"Main Hall",quantity:1}]);
 assert.equal(row(pooled.breakdownRows,"54").sessionQuantities.Reception,1);
 assert.equal(row(pooled.breakdownRows,"54").sessionQuantities.Dinner,0);
 assert.equal(row(pooled.breakdownRows,"54").sessionEditable.Dinner,false);
 const separate=validatePlan({...common,halls:{Default:"Main Hall",Reception:"Garden Hall"}});
 const split=calculateOrder(fixture,separate),item=row(split.order,"54");
 assert.equal(item.quantity,2);
 assert.deepEqual(item.hallRounding,{allocations:[{hall:"Garden Hall",quantity:1},{hall:"Main Hall",quantity:1}],total:2,pooled:1,difference:1});
 assert.equal(row(split.breakdownRows,"54").sessionQuantities.Reception,.5);
 assert.equal(row(split.breakdownRows,"54").sessionQuantities.Dinner,.5);
 const chosen=calculateOrder(fixture,{...separate,quantityOverrides:{"54":1}});
 assert.equal(row(chosen.order,"54").quantity,1);
 assert.deepEqual(row(chosen.order,"54").orderHallQuantities,[{hall:"Garden Hall",quantity:1}]);
 const itemRemark=supplierItems(chosen,item.source,indexIngredients(records(fixture.ingredients))).find(x=>x.id==="54").remarks;
 assert.equal(itemRemark,"Hall Test","only the real item remark is sent to the supplier");
 const auto=calculateOrder(fixture,{...separate,drinks:[{name:"Hall Test",servings:23}]});
 assert.deepEqual(auto.issues,[]);
 assert.equal(row(auto.breakdownRows,"54").sessionQuantities.Reception,12/24,"the odd serving goes to Reception");
 assert.equal(row(auto.breakdownRows,"54").sessionQuantities.Dinner,11/24);
 const combined=calculateOrder(fixture,validatePlan({...common,drinks:[{name:"Hall Test",servings:24}],halls:{Reception:"Main Hall",Dinner:"main  hall"}}));
 assert.equal(row(combined.breakdownRows,"54").sessionQuantities.Reception,1);
 assert.equal(row(combined.breakdownRows,"54").sessionQuantities.Dinner,0);
});

test("Reception alcohol and dinner alcohol are assigned without double-counting",()=>{
 const fixture={...data,po_rules:[data.po_rules[0]]};
 const r=calculateOrder(fixture,validatePlan({guests:{Dinner:200},halls:{Default:"Main Hall",Reception:"Garden Hall"},softPackage:"None",alcoholPackage:true,
  alcohol:[{id:"301",service:"Reception Only"},{id:"705",service:"Bar"}]}));
 assert.deepEqual(r.issues,[]);
 assert.ok(row(r.breakdownRows,"301").sessionQuantities.Reception>0);
 assert.equal(row(r.breakdownRows,"301").sessionQuantities.Dinner,0);
 assert.ok(row(r.breakdownRows,"705").sessionQuantities.Dinner>0);
 assert.equal(row(r.breakdownRows,"705").sessionQuantities.Reception,0);
});

test("An explicit alcohol product guide takes precedence over its category guide",()=>{
 const fixture={...data,po_rules:[data.po_rules[0]],po_alcohol_matrix:[
  ["code","category","service","bottles_per_guide_unit","guide_unit","100","ingredient_id"],
  ["V1","Vodka","Bar",1,"Bottles",8,""],
  ["V-705","Vodka","Bar",1,"Bottles",4,"705"]
 ]};
 const result=calculateOrder(fixture,validatePlan({guests:{Dinner:100},softPackage:"None",alcoholPackage:true,alcohol:[{id:"705",service:"Bar"},{id:"700",service:"Bar"}]}));
 assert.equal(row(result.order,"705").quantity,4);
 assert.equal(row(result.order,"700").quantity,8);
});

test("Beer uses its existing total guide, splits raw demand 50:50 and rounds each distinct hall",()=>{
 const base={guests:{Dinner:150},alcoholPackage:true,softPackage:"None",alcohol:[{id:"501",service:"Bar"}]};
 const pooled=calculateOrder(data,validatePlan({...base,halls:{Default:"Main Hall",Reception:"main  hall"}}));
 const pooledBeer=row(pooled.breakdownRows,"501");
 assert.equal(pooledBeer.sessionQuantities.Reception,1.5);
 assert.equal(pooledBeer.sessionQuantities.Dinner,1.5);
 assert.equal(pooledBeer.beerService.splitHalls,false);
 assert.equal(row(pooled.order,"501").quantity,3);
 const split=calculateOrder(data,validatePlan({...base,halls:{Default:"Main Hall",Reception:"Garden Hall"}}));
 const beer=row(split.breakdownRows,"501");
 assert.deepEqual(beer.beerService,{splitHalls:true,receptionHall:"Garden Hall",dinnerHall:"Main Hall"});
 assert.equal(beer.sessionEditable.Reception,true);
 assert.equal(beer.sessionEditable.Dinner,true);
 assert.deepEqual(beer.hallRounding,{allocations:[{hall:"Garden Hall",quantity:2},{hall:"Main Hall",quantity:2}],total:4,pooled:3,difference:1});
 assert.equal(row(split.order,"501").quantity,4);
 assert.equal(row(split.order,"501").rawDemand,72);
 const manual=calculateOrder(data,validatePlan({...base,alcohol:[{id:"501",service:"Bar",override:1}],halls:{Default:"Main Hall",Reception:"Garden Hall"}}));
 assert.equal(row(manual.breakdownRows,"501").sessionQuantities.Reception,.5);
 assert.equal(row(manual.breakdownRows,"501").sessionQuantities.Dinner,.5);
 assert.equal(row(manual.order,"501").quantity,2);
});

test("Sparkling Wine / Champagne products, including Prosecco, use the Reception Only guide",()=>{
 const masters=indexIngredients(records(data.ingredients));
 const champagne=Object.entries(masters).find(([,item])=>/champagne/i.test(item.category))?.[0];
 assert.ok(champagne,"master contains a Champagne product");
 for(const id of ["300",champagne]){
  for(const Reception of ["Garden Hall","Main Hall"]){
  const plan=validatePlan({guests:{Dinner:100},halls:{Default:"Main Hall",Reception},alcoholPackage:true,softPackage:"None",alcohol:[{id,service:"Whole Evening"}]});
  const result=calculateOrder(data,plan),item=row(result.breakdownRows,id);
  assert.equal(result.alcoholGuide.find(x=>x.id===id).code,"X1");
  assert.equal(item.sessionQuantities.Reception,18);
  assert.equal(item.sessionQuantities.Dinner,0);
  assert.equal(row(result.order,id).quantity,18);
  assert.equal(row(result.order,id).unit,"Bottle");
  }
 }
});

test("Corrected Unit ingredients keep recipe quantities and remain available with the soft-drinks package off",async()=>{
 const {updateUnitIngredientCategories}=await import("../unit-ingredient-cleanup.mjs");
 const {renderCatalog}=await import("../catalog.mjs");
 const before=structuredClone(data.ingredients),headers=before[0],idx=headers.indexOf("id"),category=headers.indexOf("category"),source=headers.indexOf("Source");
 const expected=["172","173","174","175","176","177","179","181","182","183","185"];
 for(const row of before.slice(1))if(expected.includes(String(row[idx]).replace(/\.0+$/,"")))row[category]="Garnish";
 const {rows,changed}=updateUnitIngredientCategories(before);
 assert.deepEqual(changed.map(x=>x.id),expected);
 assert.deepEqual(rows,data.ingredients,"the GitHub master and guarded D1 updater apply the same category edits");
 assert.deepEqual(updateUnitIngredientCategories(rows).changed,[]);
 for(const item of changed){
  const prev=before.find(row=>String(row[idx]).replace(/\.0+$/,"")===item.id),next=rows[before.indexOf(prev)];
  assert.equal(next[source],"Unit");
  assert.deepEqual(next.filter((_,i)=>i!==category),prev.filter((_,i)=>i!==category));
 }
 const catalog=renderCatalog("recipes",data.recipe,"Bartenders",rows).items;
 const plan=validatePlan({guests:{Dinner:100},softPackage:"None",alcoholPackage:true,drinks:catalog.filter(recipe=>
  recipe.ingredients.some(i=>expected.includes(i.id))).map(recipe=>({name:recipe.name,servings:70}))});
 const oldResult=calculateOrder({...data,ingredients:before},plan),newResult=calculateOrder(data,plan);
 for(const id of expected.filter(id=>id!=="176")){
  const was=row(oldResult.order,id),now=row(newResult.order,id);
  assert.ok(now&&was,id);
  assert.equal(now.source,"Unit",id);
  assert.equal(now.quantity,was.quantity,id);
  assert.equal(now.rawDemand,was.rawDemand,id);
 }
 const espresso=catalog.find(recipe=>recipe.name==="Espresso Martini");
 assert.ok(espresso.ingredients.some(i=>i.id==="177"));
 assert.ok(espresso.garnish.some(i=>i.id==="180"));
 const mojito=catalog.find(recipe=>recipe.name==="Virgin Classic Mojito");
 assert.ok(mojito.ingredients.some(i=>i.id==="172"));
 assert.ok(mojito.garnish.some(i=>i.id==="151"));
 const margarita=catalog.find(recipe=>recipe.name==="Margarita");
 assert.ok(margarita.garnish.some(i=>i.id==="165"),"Tajín is a rim garnish in existing margaritas");
});

test("Full, Table Only and No package apply independently to each meal",()=>{
 const plan=validatePlan({guests:{Breakfast:120,Lunch:140,Dinner:160},smallWater:true,
  mealPackages:{Breakfast:"Full",Lunch:"TableOnly",Dinner:"None"},
  drinks:[{name:"Package Mixer",servings:24}]});
 const fixture={...data,recipe:[["Category","Drink","1"],["","","Mixer"],["Mocktails","Package Mixer",100]],
  hybridGuides:[{ingredient_id:"100",meal:"Lunch",active:true,method:"Fixed units",fixed_units:3}]};
 const result=calculateOrder(fixture,plan),water=row(result.mealRows,"54"),cola=row(result.mealRows,"100"),mixer=row(result.breakdownRows,"1");
 assert.deepEqual(result.issues,[]);
 assert.ok(water.Breakfast>0&&water.Lunch>0);
 assert.equal(water.Dinner,0);
 assert.equal(cola,undefined,"Coke is not generated for Breakfast or for the disabled Lunch and Dinner packages");
 assert.ok(mixer.sessionQuantities.Reception>0,"an explicitly selected mocktail keeps its mixer");
 assert.equal(mixer.sessionQuantities.Dinner,0);
 assert.throws(()=>validatePlan({mealPackages:{Dinner:"Maybe"}}),/INVALID_MEAL_PACKAGES/);
 assert.deepEqual(validatePlan({mealPackages:{}}).mealPackages,{Breakfast:"Full",Lunch:"Full",Dinner:"Full"});
});

test("Full dinner always adds mixers, mixed meal choices do not add bar juices to tables, and small water uses eligible guests",()=>{
 for(const alcoholPackage of [false,true]){
  const r=calculateOrder(data,validatePlan({guests:{Breakfast:100,Lunch:300,Dinner:180},alcoholPackage,smallWater:true,
   mealPackages:{Breakfast:"TableOnly",Lunch:"None",Dinner:"Full"}}));
  assert.ok(row(r.mealRows,"1").Dinner>0);
  assert.ok(row(r.mealRows,"74").Dinner>0);
  assert.equal(row(r.mealRows,"54").Lunch,0);
  assert.equal(row(r.breakdownRows,"52").rawDemand,100);
 }
 const table=calculateOrder(data,validatePlan({guests:{Dinner:180},mealPackages:{Dinner:"TableOnly"}}));
 assert.ok(row(table.mealRows,"54").Dinner>0);
 assert.equal(row(table.mealRows,"1"),undefined);
 assert.equal(row(table.mealRows,"74"),undefined);
 assert.equal(row(table.mealRows,"160"),undefined);
 const none=calculateOrder(data,validatePlan({guests:{Dinner:180},mealPackages:{Dinner:"None"},
  manualItems:[{key:"manual-water",catalogId:"54",quantity:2}],sourceOverrides:{"54":"Unit"}}));
 assert.equal(none.order.find(x=>x.id==="54").source,"Unit");
 assert.equal(none.order.find(x=>x.id==="54").quantity,2,"the same amount moves to Warehouse in cases");
 assert.equal(none.order.find(x=>x.id==="54").unit,"Case");
 assert.deepEqual(none.mealRows,[]);
});

test("Warehouse case drinks preserve categories, hall rounding and saved export units",()=>{
 const plan=validatePlan({guests:{Breakfast:120,Lunch:120,Dinner:120},mealPackages:{Breakfast:"Full",Lunch:"Full",Dinner:"Full"},
  juiceIds:{Breakfast:"70",Lunch:"70",Dinner:"70"},halls:{Default:"Main Hall",Lunch:"Garden Hall"},
  sourceOverrides:{"54":"Unit","70":"Unit","100":"Unit","1":"Unit"}});
 const supplier=calculateOrder(data,{...plan,sourceOverrides:{}});
 const warehouse=calculateOrder(data,plan);
 const preview=supplierItems(warehouse,"Unit",indexIngredients(records(data.ingredients)));
 for(const [id,category] of [["54","Water"],["70","Juices"],["100","Soft Drinks"],["1","Mixers"]]){
  const original=row(supplier.order,id), moved=row(warehouse.order,id), table=row(warehouse.breakdownRows,id);
  assert.equal(moved.unit,"Case");
  assert.equal(moved.source,"Unit");
  assert.equal(moved.category,category);
  assert.equal(table.category,category);
  assert.equal(moved.quantity,original.quantity);
  assert.deepEqual(moved.orderHallQuantities,original.orderHallQuantities);
  assert.equal(row(preview,id).category,category);
  assert.equal(row(preview,id).unit,"Case");
 }
 assert.equal(row(warehouse.order,"152").category,"Garnish");
});
test("Breakfast cola and lemonade never auto-order, but water, juice, Lunch, Dinner and manual entries remain",()=>{
 const plan=validatePlan({guests:{Breakfast:120,Lunch:120,Dinner:120},mealPackages:{Breakfast:"Full",Lunch:"Full",Dinner:"Full"},
  manualItems:[{key:"coke-breakfast-extra",catalogId:"100",quantity:1}]});
 const result=calculateOrder(data,plan);
 for(const item of ["100","101","102"]){
  const display=row(result.mealRows,item);
  assert.equal(display.Breakfast,0);
  assert.ok(display.Lunch>0);
  assert.ok(display.Dinner>0);
 }
 assert.ok(row(result.mealRows,"54").Breakfast>0);
 assert.ok(result.mealRows.some(line=>line.Breakfast>0&&/juice/i.test(line.ingredient)));
 assert.equal(row(result.breakdownRows,"100").manualQuantity,1);
});
