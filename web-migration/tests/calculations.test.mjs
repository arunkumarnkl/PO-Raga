import test from "node:test";
import assert from "node:assert/strict";
import {packFactor,recipeDemand,orderFromDemand} from "../src/calculations.mjs";
test("24-bottle beer cases rounded once after combining demands",()=>{
 const ingredients={"B":{item:"Beer",Source:"Supplier",category:"Beer",unit:"ml","case size":24,unit_price:24}};
 const r=orderFromDemand([{"Ingredient ID":"B",base_units:20}],{"B":9},{},ingredients);
 assert.equal(r.rows[0].Quantity,2);assert.equal(r.rows[0].Net,48);
});
test("wine purchased as individual bottles when master pack size one",()=>{
 const wine={"W":{item:"Wine",Source:"Supplier",category:"Wine",unit:"ml","case size":1,unit_price:10}};
 assert.equal(orderFromDemand([],{},{"W":8},wine).rows[0].Quantity,8);
});
test("garnish yield uses portions and glassware uses individual glasses",()=>{
 const masters={"L":{category:"Garnish",unit:"portion",Yield:8,item:"Lime"},"G":{category:"Glasses",unit:"rack",Yield:1,item:"Glass"}};
 const rec={Drink:{ingredients:[{ingredient_id:"L",qty:1},{ingredient_id:"G",qty:1}]}};
 const v=recipeDemand([["Drink",16]],rec,masters);
 assert.equal(v.demand.L,2);assert.equal(v.demand.G,16);assert.deepEqual(v.issues,[]);
});
test("unit-source glass racks use case size, regular unit items use one",()=>{
 assert.equal(packFactor({category:"Glasses","case size":15},"Unit"),15);
 assert.equal(packFactor({category:"Vodka","case size":6},"Unit"),1);
});
test("override quantity does not alter computed demand",()=>{
 const m={"A":{item:"Water",Source:"Supplier",category:"Water",unit:"ml","case size":12,unit_price:6}};
 const v=orderFromDemand([{"Ingredient ID":"A",base_units:25}],{},{},m,{quantityOverrides:{"A":4}});
 assert.equal(v.rows[0].Computed,3);assert.equal(v.rows[0].Quantity,4);
});
