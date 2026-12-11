import test from "node:test";
import assert from "node:assert/strict";
import {normalizeEventRecipes,convertRecipeQuantity,calculationRecipes} from "../public/event-beverages.mjs";
import {cocktailDemand} from "../po-engine.mjs";
const products=[
 {id:"1",label:"Lime Juice",unit:"ml",role:"ingredient",alcoholic:false},
 {id:"2",label:"Gin",unit:"ml",role:"ingredient",alcoholic:true},
 {id:"3",label:"Lime",unit:"pcs",role:"garnish",alcoholic:false},
 {id:"4",label:"Highball",unit:"pcs",role:"glassware",alcoholic:false}
];
const raw={id:"custom-1",name:"Garden Fizz",type:"Mocktail",ingredients:[{id:"1",qty:0.025,unit:"l"}],garnish:[{id:"3",qty:1,unit:"each"}],glassware:[{id:"4",qty:1,unit:"each"}],notes:"Shake\nServe cold"};
test("Single-drink recipes convert compatible units and preserve preparation notes",()=>{
 const [r]=normalizeEventRecipes([raw],products);
 assert.equal(r.ingredients[0].qty,25);assert.equal(r.ingredients[0].unit,"ml");assert.equal(r.garnish[0].unit,"pcs");
 assert.equal(r.notes,"Shake\nServe cold");
 assert.equal(convertRecipeQuantity(1,"kg","g"),1000);
 assert.equal(convertRecipeQuantity(1,"ml","g"),null);
 assert.equal(convertRecipeQuantity(1,"dash","ml"),null);
});
test("Planner recipes cannot specify servings, duplicate names, wrong component roles or alcohol in mocktails",()=>{
 for(const r of [{...raw,servings:50},{...raw,ingredients:[{id:"2",qty:25,unit:"ml"}]},{...raw,glassware:[]},{...raw,ingredients:[{id:"3",qty:1,unit:"pcs"}]},{...raw,ingredients:[{id:"1",qty:0,unit:"ml"}]}])assert.throws(()=>normalizeEventRecipes([r],products));
 assert.throws(()=>normalizeEventRecipes([raw],products,[{name:"Garden Fizz"}]));
 assert.throws(()=>normalizeEventRecipes([raw,{...raw,id:"custom-2"}],products));
});
test("Existing PO demand uses only OPS servings and existing garnish yield and glassware rules",()=>{
 const [recipe]=calculationRecipes(normalizeEventRecipes([raw],products));
 assert.equal(recipe.ingredients.length,3);assert.equal(Object.hasOwn(recipe,"servings"),false);
 const masters={"1":{item:"Lime Juice",category:"Juices",unit:"ml","Bottle Size":1000},"3":{item:"Lime",category:"Garnish",unit:"pcs",Yield:8},"4":{item:"Highball",category:"Glasses",unit:"pcs"}};
 const result=cocktailDemand([{name:"Garden Fizz",servings:80}],[recipe],masters,[],false,true);
 assert.deepEqual(result.issues,[]);assert.deepEqual(result.raw,{"1":2,"3":10,"4":80});
 assert.deepEqual(cocktailDemand([{name:"Garden Fizz",servings:0}],[recipe],masters,[],false,true).raw,{});
});
