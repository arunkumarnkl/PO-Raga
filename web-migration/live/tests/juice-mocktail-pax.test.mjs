import test from "node:test";
import assert from "node:assert/strict";
import {packageMocktails,packagePOPrefill} from "../public/drinks-package-master.mjs";
import {calculateOrder} from "../po-engine.mjs";
import {resolvePOPackagePolicy} from "../po-package-policy.mjs";
import {inputStamp} from "../weekly-planning.mjs";
const data={
 ingredients:[["id","item","category","Source","case size","unit","Bottle Size","unit_price"],...["Apple","Orange","Guava"].map((x,i)=>[String(i+1),x,"Juices","Supplier",12,"ml",1000,10])],
 po_rules:[["rule_id","meal","ingredient_id","group","formula","quantity_basis","package"],["l","Lunch","TABLE_JUICE","Juices","GST*0.25/PACK","Purchase","Any"]],
 recipe:[["category","name","1","2"],["","","Apple","Orange"],["Mocktails","Cooler",100,0],["Indian Drink","Sharbat",0,100]]
};
const make=(packageId,sessions)=>{
 const scope={type:packageId.endsWith("soft")?"soft":"alcohol",packageId,sessions};
 const item=(groupId,productName,ref)=>({groupId,productName,label:productName,ref,packageId,sessions,kind:groupId==="mocktails"?"recipe":"product",formula:{method:"existing-po"}});
 return {scopes:[scope],items:[item("juice","Apple","product:1"),item("juice","Orange","product:2"),item("mocktails","Cooler","recipe:Cooler"),item("mocktails","Sharbat","recipe:Sharbat")]};
};
for(const tier of ["silver-soft","gold-soft","gold","diamond","platinum"]){
 const names=tier.endsWith("soft")?["Breakfast","Lunch","Reception","Dinner"]:["Reception","Dinner"];
 const policy=make(tier,names);
 test(tier+" shared juice and mocktail rates at and between guest bands",()=>{
  for(const pax of [1,2,3,11,99,100,150,199,200,201,250,300,400,500,600,700,999,1250,2400]){
   const sessions=names.map(name=>({name,pax}));
   const guests=Object.fromEntries(names.map(s=>[s,pax]));
   const {drinks}=packagePOPrefill(policy,sessions,{recipes:[{name:"Cooler"},{name:"Sharbat"}]});
   const result=calculateOrder(data,{guests,packagePolicy:{...policy,receptionPax:pax},drinks,juiceIds:{Lunch:"1"},mealPackages:{Breakfast:"Full",Lunch:"Full",Dinner:"Full"}});
   assert.deepEqual(result.issues,[]);
   for(const session of names){
    assert.equal(drinks.filter(x=>x.session===session).reduce((n,d)=>n+d.servings,0),pax);
    for(const row of result.breakdownRows){
     const servings=row.id==="1"?Math.ceil(pax/2):Math.floor(pax/2);
     assert.ok(Math.abs(row.sessionQuantities[session]-(pax/400+servings/120))<1e-8);
    }
   }
   assert.equal(result.order.length,2);
  }
 });
}
test("one table flavour also selected as extra adds its table demand exactly once and preserves overrides",()=>{
 const policy=make("silver-soft",["Lunch"]);
 policy.items.push({...policy.items[0],groupId:"table-juice"});
 const input={guests:{Lunch:240},packagePolicy:policy,mealPackages:{Lunch:"Full"},juiceIds:{Lunch:"1"}};
 const result=calculateOrder(data,input);
 assert.ok(Math.abs(result.breakdownRows.find(r=>r.id==="1").sessionQuantities.Lunch-5.6)<1e-12);
 assert.equal(result.order.find(r=>r.id==="1").quantity,6);
 assert.equal(calculateOrder(data,{...input,mealColumnOverrides:{"1":{Lunch:2}}}).order.find(r=>r.id==="1").quantity,2);
});
test("service-specific choices and custom mocktails split only authorized sessions",()=>{
 const plan={alcoholService:{},serviceMocktails:{sessions:["Reception"],names:["A","B","C"]}};
 assert.deepEqual(packageMocktails(plan,[{name:"Reception",pax:7},{name:"Dinner",pax:20}]).map(r=>r.servings),[3,2,2]);
});
test("saved event and planning preview use independent meal PAX and retain explicit servings",async()=>{
 const sessions=[{name:"Reception",pax:201},{name:"Dinner",pax:150}];
 const approvedDrinksPackages=make("gold",sessions.map(s=>s.name));
 const venue={id:"venue-test",name:"Synthetic venue",facilities:{}};
 const event={id:"event-test",date:"2026-11-21",no:"TEST",title:"Synthetic event",venueId:venue.id,plannerId:"planner-test",sessions,approvedDrinksPackages};
 const db={prepare(sql){return {bind(){return this},async first(){assert.match(sql,/weekly_planning_state/);return {revision:1,payload:JSON.stringify({events:[event],temporaryVenues:[venue],staffRecords:[],venueProfiles:{},fields:[],archivedVenues:[]})}},async all(){return {results:[]}}}}};
 const body={planningEventId:event.id,planningInputStamp:await inputStamp(event,venue)};
 const p={guests:{Breakfast:0,Lunch:0,Dinner:150},alcoholGuests:201,alcohol:[],drinks:[{name:"Cooler",session:"Dinner",servings:50}],juiceIds:{}};
 await resolvePOPackagePolicy(db,body,p,{role:"Admin"});
 assert.deepEqual(p.drinks.map(x=>x.servings),[50,101,100,75]);
 assert.deepEqual(calculateOrder(data,p).issues,[]);
});
