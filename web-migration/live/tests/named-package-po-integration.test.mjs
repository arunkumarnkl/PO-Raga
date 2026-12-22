import test from "node:test";
import assert from "node:assert/strict";
import {DEFAULT_PACKAGES,buildApprovedPackagePlan,packagePOPrefill} from "../public/drinks-package-master.mjs";
import {resolvePOPackagePolicy} from "../po-package-policy.mjs";
import {calculateOrder} from "../po-engine.mjs";
import {inputStamp} from "../weekly-planning.mjs";

// Entirely synthetic catalogue and read-only D1 substitute. No credentials or writes.
const masters={
 ingredients:[["id","item","category","Source","case size","unit","Bottle Size","unit_price"],["1","Orange juice","Juices","Supplier",12,"ml",1000,10],["2","Apple juice","Juices","Supplier",12,"ml",1000,10],["3","Corona","Beers","Supplier",24,"ml",330,20],["4","Still water","Water","Supplier",12,"ml",1000,5]],
 recipe:[["category","name"],["",""]],
 po_rules:[["rule_id","meal","ingredient_id","group","formula","quantity_basis","package"],["orange","Lunch","TABLE_JUICE","Juices","GST*0.24","individual","Any"],["apple","Lunch","2","Juices","GST*0.24","individual","Any"]],
 po_settings:[["Setting","Value"]],
 po_alcohol_matrix:[["category","service","ingredient_id","bottles_per_guide_unit","100"],["Beers","Bar","3",1,24]],
 po_supplier_prices:[["Source","ingredient_id","net_price","price_basis"]],
};
const packages=structuredClone(DEFAULT_PACKAGES);
const group=(id,name,label,ref,method="existing-po")=>({id,name,kind:"product",fixed:false,limit:1,choices:[{label,ref}],formula:{method,servingsPerGuest:null}});
packages.find(p=>p.id==="silver-soft").groups=[group("table-juice","Table juice","Orange juice","product:1"),group("water","Water","Still water","product:4","manual-review")];
for(const tier of ["gold","diamond","platinum"])packages.find(p=>p.id===tier).groups=[group("beer","Beer","Corona","product:3")];
const sessions=[{name:"Lunch",pax:100},{name:"Reception",pax:100},{name:"Dinner",pax:100}];
const selection=tier=>({soft:[{session:"Lunch",packageId:"silver-soft",selected:{"table-juice":["Orange juice"],water:["Still water"]}},{session:"Reception",packageId:"silver-soft",selected:{"table-juice":["Orange juice"],water:["Still water"]}}],alcohol:{packageId:tier,selected:{beer:["Corona"]}},special:[]});
const options={products:masters.ingredients.slice(1).map(([id,label,category])=>({id:"product:"+id,label,category})),recipes:[],requests:[]};
const venue={id:"venue-test",name:"Synthetic venue",facilities:{}};
const plan=()=>({guests:{Breakfast:0,Lunch:100,Dinner:100},alcoholGuests:100,alcohol:[],drinks:[],juiceIds:{},halls:{Default:"Main"},mealColumnOverrides:{}});
function mockDB(event){
 return {prepare(sql){
  let args=[];
  return {bind(...values){args=values;return this;},async first(){
   if(sql.includes("ops_drinks_package_master"))return {payload:JSON.stringify(packages),revision:7};
   if(sql.includes("weekly_planning_state"))return {revision:1,payload:JSON.stringify({events:event?[event]:[],temporaryVenues:[venue],staffRecords:[],venueProfiles:{},fields:[],archivedVenues:[]})};
   throw Error("Unexpected fixture read: "+sql);
  },async all(){
   if(sql.includes("po_master_snapshots"))return {results:args.filter(name=>Object.hasOwn(masters,name)).map(dataset=>({dataset,payload:JSON.stringify(masters[dataset])}))};
   if(sql.includes("po_hybrid_guides")||sql.includes("weekly_planning_po_links"))return {results:[]};
   throw Error("Unexpected fixture query: "+sql);
  }};
 }};
}
function verifyOrder(p){
 const first=calculateOrder(masters,p);
 assert.ok(first.issues.some(x=>x.includes("Still water / Lunch: enter selected package quantity")));
 assert.ok(!first.order.some(x=>x.id==="4"),"Unreviewed water does not create a positive order");
 assert.equal(first.breakdownRows.find(x=>x.id==="4").sessionEditable.Lunch,true);
 p.mealColumnOverrides={"4":{Lunch:3}};
 const result=calculateOrder(masters,p);
 assert.deepEqual(result.issues,[]);
 assert.deepEqual(Object.fromEntries(result.order.map(x=>[x.id,x.quantity])),{"1":2,"3":1,"4":3});
 const beer=result.breakdownRows.find(x=>x.id==="3");
 assert.equal(beer.sessionQuantities.Reception,0.5);
 assert.equal(beer.sessionQuantities.Dinner,0.5);
 assert.ok(!result.order.some(x=>x.id==="2"),"Unselected default juice must not be purchased");
 return result;
}
for(const tier of ["gold","diamond","platinum"])test("Standalone "+tier+" named package resolves into calculated PO quantities",async()=>{
 const p=plan(),approved=await resolvePOPackagePolicy(mockDB(),{standalonePackageSelection:{masterRevision:7,selection:selection(tier)}},p,{role:"Admin"});
 assert.deepEqual(approved.covered,[{session:"Reception",packageId:"silver-soft"}]);
 assert.equal(p.juiceIds.Lunch,"1");
 assert.equal(p.alcoholPackage,true);
 assert.deepEqual(p.alcohol.map(x=>x.id),["3"]);
 verifyOrder(p);
});
test("Linked approved package is authoritative and planner ownership and input stamp are enforced",async()=>{
 const approved=buildApprovedPackagePlan(selection("diamond"),packages,sessions,options);
 assert.deepEqual(approved.missing,[]);
 const event={id:"event-test",date:"2026-11-21",no:"TEST",title:"Synthetic event",venueId:venue.id,plannerId:"planner-test",sessions,approvedDrinksPackages:approved};
 const db=mockDB(event),stamp=await inputStamp(event,venue),body={planningEventId:event.id,planningInputStamp:stamp},actor={role:"Standard user",planningRole:"Planner",planner_contact_id:"planner-test"};
 const p=plan();
 await resolvePOPackagePolicy(db,body,p,actor);
 assert.equal(p.packagePolicy.scopes.find(x=>x.type==="alcohol").packageId,"diamond");
 verifyOrder(p);
 await assert.rejects(resolvePOPackagePolicy(db,{...body,planningInputStamp:"stale"},plan(),actor),/PLANNING_EVENT_CHANGED_OR_LINKED/);
 await assert.rejects(resolvePOPackagePolicy(db,body,plan(),{...actor,planner_contact_id:"other"}),/PLANNING_EVENT_NOT_FOUND/);
});
test("Stale standalone master revision blocks package calculation",async()=>{
 await assert.rejects(resolvePOPackagePolicy(mockDB(),{standalonePackageSelection:{masterRevision:6,selection:selection("gold")}},plan(),{role:"Admin"}),/DRINKS_MASTER_CHANGED/);
});

test("110 lunch and 100 dinner guests use separate approved 12-bottle table juice formulas without a spurious reception order",async()=>{
 const data=structuredClone(masters);
 data.po_rules=[
  ["rule_id","meal","ingredient_id","group","formula","quantity_basis","package"],
  ["B-Any-TABLE_JUICE-8","Breakfast","TABLE_JUICE","Juices","GST/100/PACK","Purchase","Any"],
  ["L-Any-TABLE_JUICE-9","Lunch","TABLE_JUICE","Juices","GST*0.25/PACK","Purchase","Any"],
  ["D-Any-TABLE_JUICE-10","Dinner","TABLE_JUICE","Juices","GST/120/PACK","Purchase","Any"]
 ];
 const input={...plan(),guests:{Breakfast:0,Lunch:110,Dinner:100},mealPackages:{Breakfast:"None",Lunch:"Full",Dinner:"Full"},juiceIds:{Lunch:"1",Dinner:"2"},packagePolicy:{
 scopes:[{type:"soft",packageId:"silver-soft",sessions:["Lunch"]},{type:"alcohol",packageId:"gold",sessions:["Reception","Dinner"]}],
 items:[{kind:"product",groupId:"table-juice",packageId:"silver-soft",ref:"product:1",label:"Orange",sessions:["Lunch"],formula:{method:"existing-po"}},
 {kind:"product",groupId:"table-juice",packageId:"gold",ref:"product:2",label:"Apple",sessions:["Reception","Dinner"],formula:{method:"existing-po"}}]
 }};
 const result=calculateOrder(data,input);
 assert.deepEqual(result.issues,[]);
 assert.deepEqual(Object.fromEntries(result.order.map(x=>[x.id,x.quantity])),{"1":3,"2":1});
 assert.equal(result.breakdownRows.find(x=>x.id==="2").sessionQuantities.Reception,0);
});

test("Approved soft-package lunch cocktail prefills and calculates before the separate evening alcohol package",async()=>{
 const approved={scopes:[{type:"soft",packageId:"gold-soft",sessions:["Lunch"]},{type:"alcohol",packageId:"gold",sessions:["Reception","Dinner"]}],items:[{kind:"recipe",packageId:"gold-soft",groupId:"cocktails",productName:"Test cocktail",label:"Test cocktail",sessions:["Lunch"],formula:{method:"servings-per-guest",servingsPerGuest:1}}]};
 const event={id:"early-test",date:"2026-11-21",no:"TEST",title:"Synthetic event",venueId:venue.id,plannerId:"planner-test",sessions,approvedDrinksPackages:approved};
 const db=mockDB(event),stamp=await inputStamp(event,venue);
 const p=plan();
 await resolvePOPackagePolicy(db,{planningEventId:event.id,planningInputStamp:stamp},p,{role:"Admin"});
 assert.deepEqual(p.drinks,[{name:"Test cocktail",session:"Lunch",servings:100}]);
 assert.deepEqual(packagePOPrefill(approved,sessions,{recipes:[{name:"Test cocktail"}]}).drinks,p.drinks);
 const data=structuredClone(masters);
 data.ingredients.push(["5","Test vodka","Vodka","Supplier",1,"ml",1000,10]);
 data.recipe=[["category","name","5","1"],["","","Vodka","Orange juice"],["Vodka","Test cocktail",50,100]];
 const result=calculateOrder(data,p);
 assert.ok(!result.order.some(r=>r.id==="5"));
 assert.equal(result.externalAlcoholRequirements.find(r=>r.productId==="5").quantity,5);
 assert.ok(result.order.some(r=>r.id==="1"));
 const invalid=plan();invalid.drinks=[{name:"Unapproved",session:"Lunch",servings:100}];
 await assert.rejects(resolvePOPackagePolicy(db,{planningEventId:event.id,planningInputStamp:stamp},invalid,{role:"Admin"}),/RECIPE_NOT_APPROVED_FOR_SERVICE_SESSION/);
});
