import test from "node:test";
import assert from "node:assert/strict";
import {calculateOrder} from "../po-engine.mjs";
import {buildApprovedPackagePlan} from "../public/drinks-package-master.mjs";
const data={
 ingredients:[["id","item","category","Source","case size","unit","Bottle Size","unit_price"],...["Lemonade","Sprite","Fanta"].map((v,i)=>[String(i+1),v+" 1.75 litr","Soft Drinks","Supplier",i===0?12:6,"ml",1750,10])],
 po_rules:[["rule_id","meal","ingredient_id","group","formula","quantity_basis","package"],["l","Lunch","1","Soft Drinks","GST/30/PACK","Purchase","Any"],["d","Dinner","1","Soft Drinks","GST/12/PACK","Purchase","Any"]],
 recipe:[["category","name","1"],["","","Lemonade"],["Mocktail","Cooler",175]]
};
function calc(packageId,sessions,labels,options={}){
 const type=packageId.endsWith("soft")?"soft":"alcohol";
 return calculateOrder(data,{guests:{Breakfast:40,Lunch:120,Dinner:60},mealPackages:{Breakfast:"Full",Lunch:"Full",Dinner:"Full"},alcoholGuests:999,halls:{Default:"Main"},
 packagePolicy:{receptionPax:80,scopes:[{type,packageId,sessions}],items:labels.map(label=>({packageId,groupId:label==="Lemonade"?"fizzy":"fizzy-extra",kind:"product",label,ref:"product:"+({Lemonade:1,Sprite:2,Fanta:3}[label]),sessions,formula:{method:"existing-po"}}))},...options});
}
for(const tier of ["silver-soft","gold-soft","gold","diamond","platinum"]){
 test(tier+" Fanta uses distinct PAX in each session with one final case rounding",()=>{
  const result=calc(tier,["Breakfast","Lunch","Reception","Dinner"],["Fanta"]);
  assert.deepEqual(result.issues,[]);
  assert.deepEqual(result.breakdownRows.find(x=>x.id==="3").sessionQuantities,{Breakfast:1/6,Lunch:3/6,Reception:2/6,Dinner:1.5/6});
  assert.equal(result.order.find(x=>x.id==="3").quantity,2);
 });
 test(tier+" Sprite replaces fixed Lemonade only inside the selected package",()=>{
  const result=calc(tier,["Breakfast","Lunch","Dinner"],["Lemonade","Sprite"]);
  assert.deepEqual(result.issues,[]);
  assert.deepEqual(result.breakdownRows.map(x=>x.id),["2"]);
  assert.deepEqual(result.breakdownRows[0].sessionQuantities,{Breakfast:0,Lunch:4/6,Reception:0,Dinner:5/6});
 });
}
test("Independent recipe and other session retain Lemonade",()=>{
 const result=calc("silver-soft",["Lunch"],["Sprite","Lemonade"],{drinks:[{name:"Cooler",session:"Reception",servings:10}]});
 const row=result.breakdownRows.find(x=>x.id==="1");
 assert.equal(row.sessionQuantities.Lunch,0);
 assert.equal(row.sessionQuantities.Dinner,5/12);
 assert.ok(row.sessionQuantities.Reception>0);
});
test("Approved alcohol package drops fixed Lemonade with Sprite",()=>{
 const groups=["fizzy","fizzy-extra"].map((id,i)=>({id,name:id,fixed:i===0,kind:"product",limit:null,choices:[{label:i?"Sprite":"Lemonade",ref:"product:"+(i+1)}],formula:{method:"existing-po"}}));
 const result=buildApprovedPackagePlan({soft:[],special:[],alcohol:{packageId:"gold",selected:{"fizzy-extra":["Sprite"]}}},[{id:"gold",name:"Gold",type:"alcohol",groups}],[{name:"Dinner",pax:100}],{products:[{id:"product:1",label:"Lemonade"},{id:"product:2",label:"Sprite"}]});
 assert.deepEqual(result.items.map(x=>x.label),["Sprite"]);
});
test("Recipe Lemonade follows Sprite in the selected session only, retaining the full volume",()=>{
 const result=calc("gold-soft",["Lunch"],["Sprite"],{drinks:[{name:"Cooler",session:"Lunch",servings:10},{name:"Cooler",session:"Reception",servings:10}]});
 const quantities=id=>result.breakdownRows.find(x=>x.id===id).sessionQuantities;
 assert.equal(quantities("1").Lunch,0);
 assert.equal(quantities("1").Reception,1/12);
 assert.equal(quantities("2").Lunch,5/6);
 assert.equal(quantities("2").Reception,0);
});
