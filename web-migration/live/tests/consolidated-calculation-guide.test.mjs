import test from "node:test";
import assert from "node:assert/strict";
import {packageRecipeOptions,calculationFlows} from "../public/calculation-guide.mjs";
const recipes=[{id:"a",category:"Vodka"},{id:"b",category:"Mocktails"},{id:"c",category:"Shots"},{id:"d",category:"Gin"}];
test("Admin cocktail and mocktail choices filter by catalogue categories",()=>{
 assert.deepEqual(packageRecipeOptions({id:"cocktails"},recipes).map(x=>x.id),["a","d"]);
 assert.deepEqual(packageRecipeOptions({id:"mocktails"},recipes).map(x=>x.id),["b"]);
 assert.deepEqual(packageRecipeOptions({id:"other"},recipes),recipes);
});
test("All formula settings have a shared explanatory flow",()=>{
 for(const key of ["staffing","drinks","cclg","packages"])assert.ok(calculationFlows[key].every(x=>x.length===2&&x.every(Boolean)));
});

test("staffing guide reflects current configurable floor and bar band formulas",()=>{
 const flow=calculationFlows.staffing.map(([,description])=>description).join(" ");
 assert.match(flow,/minimum floor staffing \(default 5\)/);
 assert.match(flow,/live-station staffing is calculated separately/);
 assert.match(flow,/above the final band.*configured guest step, rounded up/);
 assert.doesNotMatch(flow,/second threshold.*manual review/);
});
