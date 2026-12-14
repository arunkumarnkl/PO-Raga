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
