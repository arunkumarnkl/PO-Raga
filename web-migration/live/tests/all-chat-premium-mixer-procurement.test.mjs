import test from "node:test";
import assert from "node:assert/strict";
import {calculateOrder} from "../po-engine.mjs";

const data={
 ingredients:[
  ["id","item","category","Source","case size","unit","Bottle Size","Yield","unit_price"],
  ["1","Regular tonic","Mixers","Supplier",6,"ml",1000,1,12],
  ["2","Canned tonic","Mixers","Supplier",24,"ml",250,1,24],
  ["3","Juice","Juices","Supplier",1,"ml",1000,1,3],
  ["4","Glass tonic","Mixers","Supplier",12,"ml",200,1,18]
 ],
 recipe:[
  ["category","name","1","3"],
  ["","","Regular tonic","Juice"],
  ["Mocktails","Test drink",50,100]
 ],
 po_rules:[
  ["rule_id","meal","ingredient_id","group","formula","quantity_basis","package"],
  ["lunch-mixer","Lunch","1","Mixers","GST/10","individual","Any"],
  ["dinner-mixer","Dinner","1","Mixers","GST/10","individual","Any"]
 ],
 po_settings:[["Setting","Value"]],
 po_alcohol_matrix:[["category","service","ingredient_id","bottles_per_guide_unit","100"]],
 po_supplier_prices:[["Source","ingredient_id","net_price","price_basis"]]
};
const quote={packageId:"gold",format:"Canned",approvalRequired:true,sessions:[{name:"Reception",pax:100},{name:"Dinner",pax:100}],replacements:[{groupId:"mixers",label:"Tonic",regularRef:"product:1",premiumRef:"product:2"}]};
const plan=()=>({
 guests:{Breakfast:0,Lunch:50,Dinner:100},tables:{},alcoholGuests:100,alcoholPackage:true,
 mealPackages:{Breakfast:"None",Lunch:"Full",Dinner:"Full"},softPackage:"Regular",mixerPackage:"Regular",
 packagePolicy:{scopes:[{type:"soft",packageId:"standard-soft",calculationMode:"Full",sessions:["Lunch"],mixersRequired:true},{type:"alcohol",packageId:"gold",sessions:["Reception","Dinner"],mixersRequired:true}],items:[{kind:"product",packageId:"gold",groupId:"mixers",label:"Tonic",ref:"product:1",sessions:["Reception","Dinner"],formula:{method:"existing-po"}}],premiumMixerUpgrade:structuredClone(quote)},
 drinks:[{name:"Test drink",session:"Dinner",servings:100}],alcohol:[],halls:{Default:"Main",Reception:"Main",Dinner:"Main"}
});
test("Premium mixer converts only covered evening meal and recipe volumes, then rounds using premium case size",()=>{
 const input=plan(),before=structuredClone(input),masterBefore=structuredClone(data);
 const result=calculateOrder(data,input);
 const regular=result.order.find(r=>r.id==="1"),premium=result.order.find(r=>r.id==="2");
 assert.equal(regular.rawDemand,5);assert.equal(regular.quantity,1);
 assert.equal(premium.rawDemand,60);assert.equal(premium.quantity,3);assert.equal(premium.packFactor,24);assert.equal(premium.net,72);
 assert.equal(result.order.find(r=>r.id==="3").rawDemand,10);
 assert.ok(result.issues.some(x=>x.includes("Canned tonic / Reception: enter selected package quantity")),"Missing Reception formula still requires OPS review");
 assert.ok(result.breakdownRows.find(r=>r.id==="2").warning,"Missing quantity is reviewed against the premium product");
 assert.deepEqual(input,before);assert.deepEqual(data,masterBefore);
 const legacy=plan();delete legacy.packagePolicy.premiumMixerUpgrade;
 const original=calculateOrder(data,legacy);
 assert.equal(original.order.find(r=>r.id==="1").rawDemand,20);
 assert.ok(!original.order.some(r=>r.id==="2"));
});
test("Glass bottle mapping recalculates physical volume and case count independently",()=>{
 const input=plan();input.packagePolicy.premiumMixerUpgrade.format="Glass Btl";input.packagePolicy.premiumMixerUpgrade.replacements[0].premiumRef="product:4";
 const result=calculateOrder(data,input),line=result.order.find(r=>r.id==="4");
 assert.equal(line.rawDemand,75);assert.equal(line.packFactor,12);assert.equal(line.quantity,7);assert.equal(line.net,126);
 assert.ok(!result.order.some(r=>r.id==="2"));
});
test("Premium conversion fails closed for stale scope, missing bottle size and existing manual quantity or supplier allocation",()=>{
 const invalid=plan();invalid.packagePolicy.premiumMixerUpgrade.sessions=[{name:"Dinner",pax:100}];assert.throws(()=>calculateOrder(data,invalid),/MIXER_SCOPE_REVIEW_REQUIRED/);
 const broken=structuredClone(data);broken.ingredients[2][6]=0;assert.throws(()=>calculateOrder(broken,plan()),/MIXER_VOLUME_MAPPING_REVIEW_REQUIRED/);
 for(const patch of [{quantityOverrides:{"1":3}},{sourceOverrides:{"2":"Unit"}},{sourceAllocation:{"1":[{source:"Supplier",quantity:1}]}},{manualItems:[{catalogId:"1",quantity:1,source:"Supplier"}]}]){
  assert.throws(()=>calculateOrder(data,{...plan(),...patch}),/MIXER_EXISTING_OVERRIDE_REVIEW_REQUIRED/);
 }
});

test("Missing guide accepts explicit new-SKU purchase quantity without transferring regular overrides",()=>{
 const input=plan();input.mealColumnOverrides={"2":{Reception:1}};
 const result=calculateOrder(data,input);
 assert.ok(!result.issues.some(x=>x.includes("Canned tonic / Reception: enter selected package quantity")));
 assert.equal(result.order.find(x=>x.id==="2").rawDemand,84);
 assert.equal(result.order.find(x=>x.id==="2").quantity,4);
 assert.throws(()=>calculateOrder(data,{...plan(),mealColumnOverrides:{"1":{Reception:1}}}),/MIXER_EXISTING_OVERRIDE_REVIEW_REQUIRED/);
 assert.throws(()=>calculateOrder(data,{...plan(),mealColumnOverrides:{"2":{Dinner:1}}}),/MIXER_EXISTING_OVERRIDE_REVIEW_REQUIRED/);
});
