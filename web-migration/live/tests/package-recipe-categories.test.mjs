import test from "node:test";
import assert from "node:assert/strict";
import {addRecipeChoices} from "../drinks-package-api.mjs";

test("Package recipe choices support actual catalogue categories",()=>{
 const packages=[{groups:[
  {id:"cocktails",kind:"recipe",choices:[]},
  {id:"mocktails",kind:"recipe",choices:[]}
 ]}];
 const recipes=[
  {id:"recipe:Cosmopolitan",label:"Cosmopolitan",category:"Vodka"},
  {id:"recipe:Tom Collins",label:"Tom Collins",category:"Gin"},
  {id:"recipe:Old Fashion",label:"Old Fashion",category:"Whisky"},
  {id:"recipe:Mojito",label:"Mojito",category:"Rum"},
  {id:"recipe:Margarita",label:"Margarita",category:"Tequila"},
  {id:"recipe:Espresso Martini",label:"Espresso Martini",category:"Martini"},
  {id:"recipe:Bellini",label:"Bellini",category:"Bubbly"},
  {id:"recipe:Virgin Mojito",label:"Virgin Mojito",category:"Mocktails"},
  {id:"recipe:Kamikaze",label:"Kamikaze",category:"Shots"},
  {id:"recipe:Chai Soda",label:"Chai Soda",category:"Indian Drink"}
 ];
 addRecipeChoices(packages,{recipes});
 assert.deepEqual(packages[0].groups[0].choices.map(x=>x.ref),
  recipes.slice(0,7).map(x=>x.id));
 assert.deepEqual(packages[0].groups[1].choices.map(x=>x.ref),
  ["recipe:Virgin Mojito","recipe:Chai Soda"]);
});

test("Explicit recipe mappings are preserved",()=>{
 const choices=[{label:"Existing Recipe",ref:"recipe:Existing Recipe"}];
 const packages=[{groups:[{id:"cocktails",kind:"recipe",choices:structuredClone(choices)}]}];
 addRecipeChoices(packages,{recipes:[]});
 assert.deepEqual(packages[0].groups[0].choices,choices);
});
