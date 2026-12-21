import test from "node:test";
import assert from "node:assert/strict";
import {cardDeclaration} from "../public/food-recipe-ui.mjs";
test("Food cards only display confirmed master data",()=>{
 const map=new Map([["a",{allergens:["Milk","Milk"],mayContain:["Nuts"]}],["b",{allergens:["Soya"],mayContain:["-"]}]]);
 const r={dishId:"a",matchStatus:"Suggested"};
 assert.doesNotMatch(cardDeclaration(r,map,true),/Milk|Nuts/);
 r.matchStatus="Admin confirmed";
 assert.equal(cardDeclaration(r,map,true),"Milk · MC: Nuts");
 assert.equal(cardDeclaration({dishId:"b"},map,false),"Soya");
 assert.match(cardDeclaration(r,new Map(),true),/verify/);
});