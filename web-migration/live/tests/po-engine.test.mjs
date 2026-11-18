import test from "node:test";
import assert from "node:assert/strict";
import {records,indexIngredients,recipeMatrix,evaluateFormula,mealDemand,mealPivot,cocktailDemand,interpolateGuide,alcoholDemand,finalOrders,calculateOrder} from "../po-engine.mjs";
import {validatePlan} from "../po-api.mjs";
const ingredientRows=[["id","item","category","Bottle Size","unit","Source","Yield","case size","unit_price","price_basis"],[54,"Hildon 1L","Water",1000,"ml","Supplier",1000,12,12,"Pack"],[705,"Grey Goose","Vodka",700,"ml","Majestics",700,1,25,"Pack"],[100,"Orange Juice","Juices",1000,"ml","Supplier",1000,6,9,"Pack"],[151,"Lime Garnish","Garnish",1,"No","Unit",8,1,0.3,"Pack"],[900,"Demo Beer","Beers",500,"ml","Majestics",500,24,24,"Pack"],[700,"Wine","Red Wine",750,"ml","Unit",750,6,12,"Pack"]];
const ingredients=indexIngredients(records(ingredientRows));
const matrix=[{code:"V1",category:"Vodka",service:"Bar",bottles_per_guide_unit:1,guide_unit:"Bottles","100":8,"200":14},{code:"B1",category:"Beers",service:"Bar",bottles_per_guide_unit:24,guide_unit:"Cases","100":2,"200":4},{code:"A1",category:"Red Wine",service:"On Table",bottles_per_guide_unit:6,guide_unit:"Cases","100":4,"200":8}];
test("safe formula evaluator supports variables, multiplication, parentheses, functions and rejects code",()=>{
 assert.equal(evaluateFormula("GST/10/PACK",{GST:120,PACK:12}),1);
 assert.equal(evaluateFormula("max(B_GST,L_GST)/PACK",{B_GST:100,L_GST:250,PACK:12}),250/12);
 assert.equal(evaluateFormula("ceil(GST/17)",{GST:100}),6);
 assert.throws(()=>evaluateFormula("globalThis.process.exit()",{}));
 assert.throws(()=>evaluateFormula("1/0",{}));
});
test("purchase-basis meal rules preserve raw single-bottle demand then consolidate",()=>{
 const rules=[{rule_id:"B-54",meal:"Breakfast",group:"Water",package:"Any",ingredient_id:"54",formula:"TBL*2",enabled:"TRUE",quantity_basis:"Individual"},{rule_id:"L-54",meal:"Lunch",group:"Water",package:"Any",ingredient_id:"54",formula:"TBL*3",enabled:"TRUE",quantity_basis:"Individual"}];
 const r=mealDemand({rules,guests:{Breakfast:100,Lunch:100,Dinner:0},tables:{Breakfast:8,Lunch:8,Dinner:0}},ingredients);
 assert.equal(r.details.length,2);
 assert.equal(r.details[0].baseUnits,16);assert.equal(r.details[1].baseUnits,24);
 const order=finalOrders(r.details,{}, {},ingredients);assert.equal(order.find(x=>x.id==="54").quantity,4);
 assert.equal(mealPivot(r.details,ingredients).find(x=>x.id==="54").Total,3.3333);
});
test("recipe matrix scaled quantities and garnish yields, alcohol package exclusion",()=>{
 const source=[["category","ID No:","705","100","151"],["category","Names","Grey Goose","Orange Juice","Lime Garnish"],["Vodka","Cocktail A",50,30,1]];
 const recipes=recipeMatrix(source,ingredients).recipes;
 const yes=cocktailDemand([{name:"Cocktail A",servings:16}],recipes,ingredients,matrix,true);
 const no=cocktailDemand([{name:"Cocktail A",servings:16}],recipes,ingredients,matrix,false);
 assert.ok(yes.raw["705"]>0);assert.equal(no.raw["705"],undefined);
 assert.equal(no.raw["151"],2);assert.ok(no.raw["100"]>0);
});
test("guest band guides convert beer 24-pack and vodka bottles, wine cases into singles",()=>{
 assert.equal(interpolateGuide(matrix[0],100),8);assert.equal(interpolateGuide(matrix[0],150),11);
 const r=alcoholDemand([{id:"705",service:"Bar"},{id:"900",service:"Bar"},{id:"700",service:"On Table"}],matrix,ingredients,100);
 assert.equal(r.raw["705"],8);assert.equal(r.raw["900"],48);assert.equal(r.raw["700"],24);
 const orders=finalOrders([],{},r.raw,ingredients);
 assert.equal(orders.find(x=>x.id==="705").quantity,8);
 assert.equal(orders.find(x=>x.id==="900").quantity,2);
 const warehouseBeer=finalOrders([],{},r.raw,ingredients,{},{"900":"Unit"}).find(x=>x.id==="900");
 assert.deepEqual([warehouseBeer.quantity,warehouseBeer.unit,warehouseBeer.category],[2,"Case","Beer"]);
 assert.equal(orders.find(x=>x.id==="700").quantity,24);// Wine remains ordered by bottle
});
test("consolidate individual demand before rounding supplier cases, allow override",()=>{
 const meal=[{id:"54",baseUnits:13}],cocktail={"54":6};
 let order=finalOrders(meal,cocktail,{},ingredients);
 assert.equal(order.find(x=>x.id==="54").quantity,2);
 order=finalOrders(meal,cocktail,{},ingredients,{},{"54":"Unit"},{"54":3});
 assert.equal(order.find(x=>x.id==="54").quantity,3);
 assert.equal(order.find(x=>x.id==="54").unit,"Case");
});
test("server validation rejects negative counts, malicious sources and unknown inputs",()=>{
 assert.throws(()=>validatePlan({guests:{Breakfast:-1}}));
 assert.throws(()=>validatePlan({sourceOverrides:{"54":"Bad vendor"}}));
 assert.throws(()=>validatePlan({alcohol:[{id:"705",service:"Bar",override:-3}]}));
 assert.equal(validatePlan({guests:{Breakfast:100}}).guests.Breakfast,100);
});
test("full calculation uses imported rules, recipes, settings and guide data",()=>{
 const data={ingredients:ingredientRows,recipe:[["category","ID No:","705","100","151"],["category","Names","Grey Goose","Juice","Lime"],["Vodka","Cocktail A",50,30,1]],po_rules:[["rule_id","meal","group","package","ingredient_id","formula","enabled","quantity_basis"],["B-Water","Breakfast","Water","Any","54","TBL*2","TRUE","Individual"]],po_settings:[["Setting","Value"],["Tables_Per_Guests",12],["Default_VAT_Percent",20],["Breakfast_Juice_ID",100],["Lunch_Juice_ID",100],["Dinner_Juice_ID",100],["Alcohol_First_Variant_Share",0.7],["Alcohol_Second_Variant_Share",0.3]],po_alcohol_matrix:[["code","category","service","bottles_per_guide_unit","guide_unit","100","200"],["V1","Vodka","Bar",1,"Bottles",8,14]],po_supplier_prices:[["Source","ingredient_id","net_price","price_basis","updated_at"]]};
 const r=calculateOrder(data,{guests:{Breakfast:100,Lunch:0,Dinner:100},drinks:[{name:"Cocktail A",servings:16}],alcohol:[{id:"705",service:"Bar"}],alcoholPackage:false});
 assert.equal(r.order.find(x=>x.id==="705"),undefined);
 assert.equal(r.order.find(x=>x.id==="54").quantity,2);
 assert.ok(r.order.find(x=>x.id==="151"));
 assert.equal(r.meta.vat,20);
});

test("Full Hire and Limited Availability warehouse defaults apply to recipe glassware only",()=>{
 const fixture={
  ingredients:[["id","item","category","Bottle Size","unit","Source","Yield","case size"],[940,"Cocktail coupe","Glasses",1,"Each","Supplier",1,1],[941,"Other glasses","Glasses",1,"Each","Supplier",1,1]],
  recipe:[["category","ID No:","940","941"],["category","Names","Cocktail coupe","Other glasses"],["Mocktails","Virgin fizz",1,""]],
  po_rules:[["rule_id"]],po_settings:[["Setting","Value"]],po_alcohol_matrix:[["code"]],po_supplier_prices:[["Source"]]
 };
 const input={guests:{Dinner:60},drinks:[{name:"Virgin fizz",servings:60}]};
 assert.equal(calculateOrder(fixture,input).order.find(x=>x.id==="940")?.source,"Supplier");
 const hired=calculateOrder(fixture,{...input,warehouseRecipeGlasses:true});
 assert.deepEqual(hired.order.map(x=>[x.id,x.source,x.quantity,x.recipeGlass]),[["940","Unit",60,true]]);
});
