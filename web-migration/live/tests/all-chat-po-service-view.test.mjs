import test from "node:test";
import assert from "node:assert/strict";
import {packageDrinkSessions,serviceDrinkSessions,serviceRecipeOptions,groupServiceDrinks,isProcurementProduct} from "../public/po-service-view.mjs";
const service={source:"client",sharedSessions:["Reception","Dinner"],earlyExceptions:["Breakfast"],cocktails:["recipe:A"],mocktails:["recipe:B"],overrides:[{productId:"2",source:"ragasaan"},{productId:"3",source:"none"}]};
const event={sessions:[{name:"Breakfast",pax:60},{name:"Lunch",pax:100},{name:"Reception",pax:100},{name:"Dinner",pax:120}],approvedDrinksPackages:{alcoholService:service,customRecipes:[{name:"Custom"}]}};
test("Only approved positive-PAX service sessions and named recipes appear in the service editor",()=>{
 assert.deepEqual(serviceDrinkSessions(event),["Breakfast","Reception","Dinner"]);
 assert.deepEqual(serviceRecipeOptions(event,["A","B","C","Custom"].map(name=>({name}))).map(r=>r.name),["A","B","Custom"]);
 assert.equal(serviceDrinkSessions({}),null);
 assert.deepEqual(serviceRecipeOptions({},[{name:"C"}]),[{name:"C"}]);
});
test("Explicit breakfast/lunch quantities roundtrip without silent evening redistribution",()=>{
 const rows=[{name:"A",session:"Breakfast",servings:10},{name:"A",session:"Dinner",servings:20},{name:"A",servings:7}];
 const group=groupServiceDrinks(rows,serviceDrinkSessions(event)).get("A");
 assert.equal(group.total,37);assert.equal(group.Breakfast,10);assert.equal(group.Dinner,20);assert.equal(group.unallocated,7);assert.equal(group.Reception,0);
 assert.equal(groupServiceDrinks([{name:"A",servings:7}],["Lunch"]).get("A").Lunch,7);
 assert.equal(groupServiceDrinks([{name:"A",servings:7}]).get("A").Reception,4);
});
test("Client/external alcohol is excluded from procurement controls while authorised alcohol overrides and other products remain available",()=>{
 const allow=(id,alcoholic,excludedIds=[])=>isProcurementProduct(id,{service,alcoholic,excludedIds});
 assert.equal(allow("1",true),false);assert.equal(allow("2",true),true);assert.equal(allow("3",true),false);
 assert.equal(allow("2",true,["2"]),false);assert.equal(allow("4",false),true);
 assert.equal(isProcurementProduct("1",{alcoholic:true,alcoholEnabled:false}),false);
 assert.equal(isProcurementProduct("1",{alcoholic:true,alcoholEnabled:true}),true);
});

test("Independent soft and alcohol packages request separate session servings even in one hall",()=>{
 const approved={scopes:[{type:"soft",packageId:"gold-soft",sessions:["Lunch"]},{type:"alcohol",packageId:"gold",sessions:["Reception","Dinner"]}],items:[{kind:"recipe",productName:"A",sessions:["Lunch"]}]};
 assert.deepEqual(packageDrinkSessions({...event,approvedDrinksPackages:approved}),["Lunch","Reception","Dinner"]);
 assert.deepEqual(packageDrinkSessions(event),["Breakfast","Reception","Dinner"]);
 assert.equal(packageDrinkSessions({}),null);
 assert.deepEqual(packageDrinkSessions(null,{selection:{soft:[{packageId:"gold-soft",session:"Lunch",selected:{cocktails:["A"]}}],alcohol:{packageId:"gold"}},sessions:event.sessions}),["Breakfast","Lunch","Reception","Dinner"]);
});
