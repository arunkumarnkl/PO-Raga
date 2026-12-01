import test from "node:test";
import assert from "node:assert/strict";
import {applyClientFoodSelection} from "../client-food-apply.mjs";
const saved={sourceRevision:2,snapshot:{format:"ragasaan-event-v2",title:"Event",date:"2026-12-12",venue:"Venue",sessions:[{id:"dinner",name:"Dinner",serviceMode:"Buffet"}],items:[{id:"one",name:"Dish One",sessionId:"dinner",menuCourse:"Other",allergens:["Milk"],mayContain:[],dietaryType:"vegetarian"},{id:"two",name:"Dish Two",sessionId:"dinner",menuCourse:"Other",allergens:[],mayContain:[],dietaryType:"none"}]},designs:{a4:{textColor:"#111111"}}};
const recipe={id:"three",revision:2,name:"Dish Three",category:"Main",subcategory:"",declared:["Soy"],may:["Milk"],dietary:"vegan"};
const selection={remove:[{mealIndex:0,meal:"Dinner",dishIndex:0,name:"Dish One",course:"General / Buffet Items"}],add:[{mealIndex:0,meal:"Dinner",course:"General / Buffet Items",dishId:"three",dishRevision:2,name:"Dish Three",declared:["Soy"],may:["Milk"],dietary:"vegan"}]};
test("Applies verified add/remove to the exact saved meal and preserves design and remaining declarations",()=>{
 const result=applyClientFoodSelection(saved,selection,[recipe]);
 assert.deepEqual(result.draft.snapshot.items.map(x=>x.name),["Dish Two","Dish Three"]);
 assert.deepEqual(result.draft.snapshot.items[1].allergens,["Soy"]);
 assert.deepEqual(result.draft.snapshot.items[1].mayContain,["Milk"]);
 assert.equal(result.draft.snapshot.items[1].dietaryType,"vegan");
 assert.deepEqual(result.draft.designs,saved.designs);
 assert.equal(result.draft.printApproval,false);
 assert.equal(saved.snapshot.items.length,2);
});
test("Rejects changed declarations, stale recipe revisions and unmatched catalogue entries",()=>{
 for(const d of [{...recipe,revision:3},{...recipe,pending:true},{...recipe,declared:[]},{...recipe,name:"Other"}])assert.throws(()=>applyClientFoodSelection(saved,selection,[d]),/RECIPE_OR_COURSE_REQUIRES_REVIEW/);
});
test("Rejects incorrect dish identity and removal of every dish in the meal",()=>{
 assert.throws(()=>applyClientFoodSelection(saved,{remove:[{...selection.remove[0],name:"Wrong dish"}]},[]),/CLIENT_MENU_CHANGED/);
 assert.throws(()=>applyClientFoodSelection(saved,{remove:[selection.remove[0],{...selection.remove[0],dishIndex:1,name:"Dish Two"}]},[]),/EMPTY_MEAL_REQUIRES_REVIEW/);
});
