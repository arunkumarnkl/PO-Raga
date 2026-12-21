import test from "node:test";
import assert from "node:assert/strict";
import {referenceMealKind,referenceMenuColumns} from "../public/menu-event-summary.mjs";
const dish=(course,name=course)=>({course,name,service:"Buffet",declared:["Milk"],may:["Nuts"],dietary:"Vegetarian"});
const meal=(name,dishes)=>({name,service:"Buffet",dishes,declared:["Milk"],may:["Nuts"]});
const meals=[meal("Dinner",[dish("Dessert"),dish("Main Course"),dish("Starter"),dish("Live Station"),dish("Canapé")]),meal("Breakfast",[dish("Other","Tea")]),meal("Hi Tea",[dish("Other","Sandwich")]),meal("Lunch",[dish("Other","Rice")]),meal("Reception",[dish("Canapé","Bites")])];
test("Independent meal stacks preserve all dishes and course order",()=>{
 const html=referenceMenuColumns(meals);
 assert.match(html,/data-menu-columns="2"/);
 assert.doesNotMatch(html,/data-menu-columns="3"/);
 const order=["breakfast","lunch","hi-tea","reception","dinner"].map(k=>html.indexOf('data-meal-kind="'+k+'"'));
 assert.ok(order.every((v,i)=>v>=0&&(i===0||v>order[i-1])));
 const dinner=html.slice(order[4]);const courses=["Canapé","Live Station","Starter","Main Course","Dessert"].map(c=>dinner.indexOf("<h5>"+c+" · Buffet</h5>"));
 assert.ok(courses.every((v,i)=>v>=0&&(i===0||v>courses[i-1])));
 assert.equal((html.match(/class="reference-menu-dish"/g)||[]).length,9);
 assert.doesNotMatch(referenceMenuColumns([meals[0]]),/data-menu-columns="2"/);
 assert.equal(referenceMealKind("Dinner — Main"),"dinner");
});
test("Instructions render once within their meal and remain private by default",()=>{
 const note={session:"Dinner",note:"PRIVATE_NOTE",rich:{text:"PRIVATE_NOTE",html:"<b>PRIVATE_NOTE</b>"}};
 const html=referenceMenuColumns(meals,{mealInstructions:[note,{session:"Lunch",note:"  "}]});
 assert.match(html,/<b>PRIVATE_NOTE<\/b>/);
 assert.equal(html.split("PRIVATE_NOTE").length,2);
 assert.ok(html.indexOf("PRIVATE_NOTE")>html.indexOf("<h5>Dessert · Buffet</h5>"));
 assert.doesNotMatch(referenceMenuColumns(meals),/PRIVATE_NOTE/);
 assert.equal((html.match(/Special Instructions/g)||[]).length,1);
});
test("Selected meals without dishes retain an editor slot and no false declarations",()=>{
 const html=referenceMenuColumns([meals[0]],{instructionSlots:true,selectedSessions:[{name:"Breakfast",pax:30}]});
 assert.match(html,/data-meal-note-slot="Breakfast"/);
 assert.match(html,/data-meal-note-slot="Dinner"/);
 assert.match(html,/No dishes recorded in this summary/);
});
