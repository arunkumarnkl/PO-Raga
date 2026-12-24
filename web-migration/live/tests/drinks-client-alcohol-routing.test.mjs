import test from "node:test";
import assert from "node:assert/strict";
import {calculateOrder,isAlcoholProduct} from "../po-engine.mjs";

// Synthetic stock master only; no production products, rates or customer data.
const data={
 ingredients:[
  ["id","item","category","Source","case size","unit","Bottle Size","Yield","unit_price"],
  ["1","Test vodka","Vodka","Supplier",1,"ml",1000,1,15],
  ["2","Test gin","Gin","Supplier",1,"ml",1000,1,12],
  ["3","Test juice","Juices","Supplier",1,"ml",1000,1,3],
  ["4","Test mixer","Mixers","Supplier",1,"ml",1000,1,2],
  ["5","Test puree","Puree","Supplier",1,"ml",1000,1,4],
  ["6","Test syrup","Syrups","Supplier",1,"ml",1000,1,3],
  ["7","Test lime","Garnish","Supplier",1,"each",1,4,1],
  ["8","Test glass","Glasses","Unit",1,"each",1,1,1],
  ["9","Test water","Water","Supplier",1,"ml",1000,1,1],
  ["10","Test beer","Beer","Supplier",24,"ml",330,1,24]
 ],
 recipe:[
  ["category","name","1","2","3","4","5","6","7","8"],
  ["","","Vodka","Gin","Juice","Mixer","Puree","Syrup","Lime","Glass"],
  ["Vodka","Test cocktail",40,20,100,50,10,10,1,1],
  ["Mocktails","Test mocktail",0,0,100,50,10,10,1,1]
 ],
 po_rules:[
  ["rule_id","meal","ingredient_id","group","formula","quantity_basis","package"],
  ["water","Dinner","9","Water","GST/10","individual","Any"],
  ["mixers","Dinner","4","Mixers","GST/10","individual","Any"]
 ],
 po_settings:[["Setting","Value"]],
 po_alcohol_matrix:[["category","service","ingredient_id","bottles_per_guide_unit","100"]],
 po_supplier_prices:[["Source","ingredient_id","net_price","price_basis"]]
};
const plan=()=>({
 guests:{Breakfast:0,Lunch:0,Dinner:100},
 tables:{},alcoholGuests:100,alcoholPackage:false,
 mealPackages:{Breakfast:"None",Lunch:"None",Dinner:"Full"},
 softPackage:"Regular",mixerPackage:"Regular",
 packagePolicy:{scopes:[{type:"soft",packageId:"soft-drinks-mixers",calculationMode:"Full",sessions:["Reception","Dinner"],mixersRequired:true}],items:[],alcoholService:{source:"client",overrides:[]}},
 drinks:[{name:"Test cocktail",session:"Reception",servings:100},{name:"Test mocktail",session:"Dinner",servings:100}],
 alcohol:[{id:"10",service:"Bar",override:48}],
 halls:{Default:"Main",Reception:"Reception hall",Dinner:"Dinner hall"}
});

test("Client supplies alcohol while Ragasaan orders mixers, juice, puree, syrup, garnish, glassware and water",()=>{
 const result=calculateOrder(data,plan());
 const orderIds=result.order.map(r=>r.id);
 for(const productId of ["1","2","10"]){
  assert.ok(!orderIds.includes(productId));
  assert.ok(!result.breakdownRows.some(r=>r.id===productId));
 }
 for(const productId of ["3","4","5","6","7","8","9"])assert.ok(orderIds.includes(productId),"Missing Ragasaan item "+productId);
 assert.equal(result.order.find(r=>r.id==="7").source,"Unit");
 const display=Object.fromEntries(result.externalAlcoholRequirements.map(r=>[r.productId,r]));
 assert.equal(display["1"].quantity,4);
 assert.equal(display["2"].quantity,2);
 assert.equal(display["10"].quantity,48);
 assert.ok(Object.values(display).every(r=>r.supplySource==="client"&&!Object.hasOwn(r,"net")));
 assert.equal(result.totals.net,Math.round(result.order.reduce((sum,r)=>sum+r.net,0)*100)/100);
});

test("Only explicitly overridden alcohol products may enter procurement",()=>{
 const input=plan();
 input.packagePolicy.alcoholService.overrides=[{productId:"2",source:"ragasaan"}];
 input.quantityOverrides={"1":50,"10":50};
 input.sourceOverrides={"1":"Supplier","10":"Unit"};
 input.manualItems=[{key:"extra-vodka",catalogId:"1",quantity:2,source:"Supplier"}];
 const result=calculateOrder(data,input);
 assert.equal(result.order.find(r=>r.id==="2").quantity,2);
 for(const id of ["1","10"])assert.ok(!result.order.some(r=>r.id===id),"Purchase overrides must not reintroduce client alcohol");
 assert.equal(result.externalAlcoholRequirements.find(r=>r.productId==="1").quantity,6);
 assert.ok(!result.externalAlcoholRequirements.some(r=>r.productId==="2"));
});

test("Sparkling water, juices and cocktail syrups are not alcoholic",()=>{
 for(const category of ["Sparkling Water","Juices","Cocktail Juices","Puree","Syrups","Mixers","Garnish"])assert.equal(isAlcoholProduct({category}),false,category);
 for(const category of ["Vodka","Beer","Wines","Prosecco","Sparkling Wine / Champagne","Liqueur","Spirits"])assert.equal(isAlcoholProduct({category}),true,category);
});

test("same hall retains explicit Dinner servings in the client alcohol requirement",()=>{
 const input=plan();
 input.halls={Default:"Main"};
 input.packagePolicy.alcoholService.sharedSessions=["Reception","Dinner"];
 input.drinks=[{name:"Test cocktail",session:"Dinner",servings:100}];
 const result=calculateOrder(data,input);
 const vodka=result.externalAlcoholRequirements.find(r=>r.productId==="1");
 assert.equal(vodka.quantity,4);
 assert.equal(vodka.sessionQuantities.Reception,0);
 assert.equal(vodka.sessionQuantities.Dinner,4);
 assert.ok(!result.order.some(r=>r.id==="1"));
});
test("explicit early meal exception calculates recipe ingredients in that meal",()=>{
 const input=plan();
 input.guests.Breakfast=100;
 input.mealPackages.Breakfast="Full";
 input.packagePolicy.alcoholService.sharedSessions=["Reception","Dinner"];
 input.packagePolicy.alcoholService.earlyExceptions=["Breakfast"];
 input.drinks=[{name:"Test cocktail",session:"Breakfast",servings:100}];
 const result=calculateOrder(data,input);
 const vodka=result.externalAlcoholRequirements.find(r=>r.productId==="1");
 assert.equal(vodka.sessionQuantities.Breakfast,4);
 assert.equal(vodka.sessionQuantities.Reception,0);
 assert.ok(result.order.some(r=>r.id==="3"));
});

test("Every named soft package uses client alcohol by default, including stale order overrides",()=>{
 for(const packageId of ["table-only","standard-soft","standard-soft-mixers","soft-drinks-mixers","silver-soft","gold-soft","custom-soft"]){
  const input=plan();
  delete input.packagePolicy.alcoholService;
  input.packagePolicy.scopes[0].packageId=packageId;
  input.quantityOverrides={"1":50,"2":50,"10":50};
  input.manualItems=[{key:"old",catalogId:"1",quantity:2,source:"Unit"}];
  input.sourceAllocation={"1":[{source:"Unit",quantity:10}]};
  const result=calculateOrder(data,input);
  for(const id of ["1","2","10"])assert.ok(!result.order.some(row=>row.id===id),packageId+" included alcohol "+id);
  for(const id of ["3","4","5","6","7","8","9"])assert.ok(result.order.some(row=>row.id===id),packageId+" lost non-alcohol "+id);
  assert.equal(result.externalAlcoholRequirements.find(r=>r.productId==="1").quantity,6);
  assert.equal(result.softPackageAlcoholFilter,true);
 }
});
test("Mixed meal packages retain only Ragasaan alcohol demand, without subtracting the shared spirit from the genuine order",()=>{
 const input=plan();
 input.halls={Default:"Main"};
 input.alcoholPackage=true;delete input.packagePolicy.alcoholService;
 input.packagePolicy.scopes=[{type:"soft",packageId:"gold-soft",sessions:["Lunch"]},{type:"alcohol",packageId:"gold",sessions:["Reception","Dinner"]}];
 input.packagePolicy.items=[];
 input.guests.Lunch=100;input.mealPackages.Lunch="Full";
 input.drinks=[{name:"Test cocktail",session:"Lunch",servings:100},{name:"Test cocktail",session:"Dinner",servings:50}];
 input.alcohol=[];
 const result=calculateOrder(data,input);
 for(const [id,ordered,client] of [["1",2,4],["2",1,2]]){
  assert.equal(result.order.find(r=>r.id===id).quantity,ordered);
  const external=result.externalAlcoholRequirements.find(r=>r.productId===id);
  assert.equal(external.quantity,client);assert.equal(external.sessionQuantities.Lunch,client);
  assert.equal(result.breakdownRows.find(r=>r.id===id).sessionQuantities.Lunch,0);
  assert.ok(!result.excludedSupplyProductIds.includes(id));
 }
 for(const id of ["3","4","5","6","7","8"])assert.ok(result.order.some(row=>row.id===id));
});
test("Mixed packages cannot re-add a client-only recipe spirit using manual or quantity overrides; ambiguous servings require review",()=>{
 const input=plan();input.alcoholPackage=true;delete input.packagePolicy.alcoholService;
 input.packagePolicy.scopes=[{type:"soft",packageId:"gold-soft",sessions:["Lunch"]},{type:"alcohol",packageId:"gold",sessions:["Reception","Dinner"]}];
 input.guests.Lunch=100;input.mealPackages.Lunch="Full";input.alcohol=[];
 input.halls={Default:"Main"};
 input.drinks=[{name:"Test cocktail",session:"Lunch",servings:100}];
 input.quantityOverrides={"1":25};input.manualItems=[{key:"old",catalogId:"1",quantity:2,source:"Supplier"}];
 let result=calculateOrder(data,input);
 assert.ok(result.excludedSupplyProductIds.includes("1"));
 assert.ok(!result.order.some(row=>row.id==="1"||row.id==="2"));
 assert.equal(result.externalAlcoholRequirements.find(row=>row.productId==="1").quantity,4);
 input.manualItems=[];input.drinks=[{name:"Test cocktail",servings:100}];
 result=calculateOrder(data,input);
 assert.ok(result.issues.some(x=>x.includes("allocate recipe servings")));
 assert.ok(!result.order.some(row=>row.id==="1"));
});
test("Alcohol classification also recognizes generic alcohol, whiskey and bourbon but retains zero-alcohol beer",()=>{
 for(const category of ["Alcohol","Whiskey","Bourbon","Cider","Bitters","Whisky-Bourbon/US"])assert.equal(isAlcoholProduct({category}),true,category);
 for(const category of ["Zero Beers","Non-alcoholic wines","Alcohol-free beer","0.0% Beer"])assert.equal(isAlcoholProduct({category}),false,category);
});

test("Dinner-only approved alcohol package recipe is calculated in Dinner and rejects a wrong or ambiguous meal",()=>{
 const input=plan();
 delete input.packagePolicy.alcoholService;
 input.packagePolicy.scopes=[{type:"alcohol",packageId:"event-custom-alcohol",sessions:["Dinner"]}];
 input.packagePolicy.items=[{kind:"recipe",packageId:"event-custom-alcohol",productName:"Test cocktail",sessions:["Dinner"]}];
 input.alcoholPackage=true;input.alcohol=[];input.halls={Default:"Main"};
 for(const drinks of [[{name:"Test cocktail",servings:100}],[{name:"Test cocktail",session:"Dinner",servings:100}]]){
  input.drinks=drinks;
  const result=calculateOrder(data,input),vodka=result.breakdownRows.find(r=>r.id==="1");
  assert.equal(vodka.sessionQuantities.Reception,0);
  assert.equal(vodka.sessionQuantities.Dinner,4);
 }
 input.drinks=[{name:"Test cocktail",session:"Reception",servings:100}];
 let result=calculateOrder(data,input);
 assert.ok(result.issues.some(x=>x.includes("allocate recipe servings")));
 assert.ok(!result.order.some(row=>row.id==="1"));
 input.packagePolicy.scopes[0].sessions=["Reception","Dinner"];
 input.packagePolicy.items[0].sessions=["Reception","Dinner"];
 input.drinks=[{name:"Test cocktail",servings:100}];
 result=calculateOrder(data,input);
 assert.ok(result.issues.some(x=>x.includes("allocate recipe servings")));
 assert.ok(!result.order.some(row=>row.id==="1"));
});

test("approved alcohol package excludes unchosen legacy and hybrid alcohol formula rows, but keeps approved recipe and selected bottle demand",()=>{
 const fixture=structuredClone(data);
 fixture.ingredients.push(["11","Unselected rum","Rum","Supplier",1,"ml",750,1,12],["12","Unselected whisky","Whisky","Supplier",1,"ml",750,1,20]);
 fixture.po_rules.push(["legacy-rum","Dinner","11","Spirits","6","individual","Any"]);
 fixture.hybridGuides=[{ingredient_id:"12",meal:"Dinner",method:"fixed",fixed_units:4,rate:0,active:true}];
 const input=plan();
 delete input.packagePolicy.alcoholService;
 input.packagePolicy.scopes=[{type:"alcohol",packageId:"event-custom-alcohol",sessions:["Dinner"]}];
 input.packagePolicy.items=[
  {kind:"recipe",packageId:"event-custom-alcohol",productName:"Test cocktail",sessions:["Dinner"]},
  {kind:"product",packageId:"event-custom-alcohol",ref:"product:10",groupId:"beer",sessions:["Dinner"]}
 ];
 input.alcoholPackage=true;input.halls={Default:"Main"};
 input.drinks=[{name:"Test cocktail",session:"Dinner",servings:100}];
 input.alcohol=[{id:"10",service:"Bar",override:24}];
 let result=calculateOrder(fixture,input);
 assert.ok(!result.order.some(r=>r.id==="11"||r.id==="12"));
 assert.ok(!result.breakdownRows.some(r=>r.id==="11"||r.id==="12"));
 assert.equal(result.order.find(r=>r.id==="1").quantity,4);
 assert.equal(result.order.find(r=>r.id==="10").quantity,1);
 delete input.packagePolicy;
 result=calculateOrder(fixture,input);
 assert.equal(result.order.find(r=>r.id==="11").quantity,6);
 assert.equal(result.order.find(r=>r.id==="12").quantity,4);
});
