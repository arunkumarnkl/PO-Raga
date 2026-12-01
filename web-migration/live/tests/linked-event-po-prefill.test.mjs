import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {eventToDrinksPOSelections,linkedEventPOContext} from "../public/po-linked-prefill.mjs";
import {defaultCCLGLogistics,deliveryBeforeEventArrival} from "../public/cclg-engine.mjs";
import {validatePlan} from "../po-api.mjs";
import {tableDrinkAdjustments} from "../po-engine.mjs";
import {normaliseTableDrinkAdditions} from "../public/drinks-package-rules.mjs";

const event={id:"event-1",no:"E23",date:"2026-12-02",venueId:"venue-1",plannerId:"planner-1",
 sessions:[{name:"Breakfast",pax:80,hall:"Room A"},{name:"Dinner",pax:180,hall:"Hall B"}],
 drinkPackages:{Dinner:{base:"Soft Drink Package",alcohol:true,tier:"DIAMOND",
 selected:{beer:["Corona"],spirits:["Jameson"],wine_red:["Merlot"],juices:["Orange juice"]},
 selectedProductIds:{"beer|Corona":"11","spirits|Jameson":"14","wine_red|Merlot":"12","juices|Orange juice":"13"},
 tableAdditions:[{id:"tad-1",productId:"12",category:"Wines",name:"Merlot",session:"Dinner",
  unit:"bottle",quantityPerTable:1,tableCount:20,replenishment:2,note:"Put on dinner tables"}],
 cocktails:["Mojito"]}}};
const opts={alcohol:[
 {id:"11",name:"Corona",category:"Beer"},{id:"14",name:"Jameson",category:"Spirits"},
 {id:"12",name:"Merlot",category:"Wines"}],
 catalog:[{id:"13",name:"Orange juice",category:"Juices"},{id:"11",name:"Corona",category:"Beer"}],
 juices:[{id:"13",name:"Orange juice"}],recipes:[{name:"Mojito"}]};

test("One linked event automatically supplies location, date and planner contact",()=>{
 const venue={id:"venue-1",name:"Test Hall",address:"Example road, London"};
 const ctx=linkedEventPOContext(event,venue,[{id:"planner-1",name:"On-day Planner",phone:"020 0000 0000"}]);
 assert.equal(ctx.event.date,"2026-12-02");
 assert.equal(ctx.event.dayName,"On-day Planner");
 assert.equal(ctx.event.dayPhone,"020 0000 0000");
 assert.equal(ctx.event.deliveryAddress,venue.address);
 assert.equal(ctx.event.sessions[1].hall,"Hall B");
});

test("Mapped beer, spirits, wine and juice populate a linked Drinks PO",()=>{
 const p=eventToDrinksPOSelections(event,opts);
 assert.deepEqual(p.alcohol.map(x=>[x.id,x.service]),[
  ["11","Bar"],["14","Bar"],["12","On Table"]
 ]);
 assert.equal(p.juiceIds.Dinner,"13");
 assert.equal(p.tableDrinkAdditions.length,1);
 assert.equal(p.tableDrinkAdditions[0].note,"Put on dinner tables");
 assert.equal(p.matched.length,4);
 assert.equal(p.unmapped.length,0);
 assert.equal(p.recipeChoices[0].name,"Mojito");
 assert.match(p.warnings.join(" | "),/servings per option are not configured/);
});

test("Wine selected for On Table is not duplicated when same Product ID repeats",()=>{
 const clone=structuredClone(event);
 clone.drinkPackages.Reception={base:"No drinks",alcohol:true,
  selected:{wine_red:["Merlot"]},selectedProductIds:{"wine_red|Merlot":"12"}};
 const p=eventToDrinksPOSelections(clone,opts);
 assert.equal(p.alcohol.filter(x=>x.id==="12").length,1);
 assert.equal(p.alcohol.find(x=>x.id==="12").service,"On Table");
});

test("Unmapped or ambiguous choices never generate a fabricated PO Product ID",()=>{
 const clone=structuredClone(event);
 clone.drinkPackages.Dinner.selected={beer:["Not On Master"]};
 clone.drinkPackages.Dinner.selectedProductIds={};
 const p=eventToDrinksPOSelections(clone,opts);
 assert.equal(p.alcohol.length,0);
 assert.equal(p.matched.length,0);
 assert.ok(p.warnings.some(x=>x.includes("not mapped")));
});

test("Dinner wine table demand takes the higher of guide and table requirement",()=>{
 const masters={"12":{item:"Merlot",category:"Wines",unit:"bottle","case size":6,Source:"Supplier"}};
 const rows=event.drinkPackages.Dinner.tableAdditions;
 const add=tableDrinkAdjustments(rows,[],masters,{Dinner:20},{Dinner:"Hall B"},[],
  {enabled:true,selected:[{id:"12",service:"On Table"}],raw:{"12":10}});
 assert.equal(add.wineTopUps["12"],12); // 20 × 1 + 2 = 22; guide = 10
 assert.equal(add.reviews[0].serving,"On Table");
 assert.equal(add.reviews[0].required,22);
 assert.equal(add.reviews[0].topUp,12);
 assert.equal(add.issues.length,0);
 const enough=tableDrinkAdjustments(rows,[],masters,{Dinner:20},{Dinner:"Hall B"},[],
  {enabled:true,selected:[{id:"12",service:"On Table"}],raw:{"12":30}});
 assert.equal(enough.wineTopUps["12"],undefined);
 assert.equal(enough.reviews[0].topUp,0);
});

test("Wine table demand requires matching On Table alcohol selection and a package",()=>{
 const master={"12":{item:"Merlot",category:"Wines",unit:"bottle","case size":6,Source:"Supplier"}};
 const row=event.drinkPackages.Dinner.tableAdditions;
 for(const context of [
  {enabled:false,selected:[{id:"12",service:"On Table"}],raw:{}},
  {enabled:true,selected:[{id:"12",service:"From Bar"}],raw:{}},
  {enabled:true,selected:[],raw:{}}
 ]){
  const r=tableDrinkAdjustments(row,[],master,{Dinner:20},{Dinner:"Hall B"},[],context);
  assert.equal(Object.keys(r.wineTopUps).length,0);
  assert.ok(r.issues.length>0);
 }
});

test("Extra table wine requires a note and valid session",()=>{
 const row={id:"tad-1",productId:"12",category:"Wines",name:"Merlot",session:"Dinner",
  unit:"bottle",quantityPerTable:1,tableCount:20,replenishment:2,note:"Set wine on tables"};
 assert.equal(normaliseTableDrinkAdditions([row],"Dinner")[0].category,"Wines");
 assert.throws(()=>normaliseTableDrinkAdditions([{...row,note:""}],"Dinner"),/operational note/);
 assert.throws(()=>normaliseTableDrinkAdditions([{...row,session:"Lunch"}],"Dinner"),/session must match/);
});

test("All event-linked equipment POs prefill venue, on-day contact and known delivery time",()=>{
 const venue={name:"Example Hall",address:"9 Example Road"};
 const e={...event,arrivalTime:"10:00",dayName:"On-day Planner",dayPhone:"020 0000 0000",calc:{barClose:"23:30"}};
 const a=defaultCCLGLogistics(e,venue,{});
 assert.deepEqual([a.deliveryDate,a.deliveryTime],["2026-12-02","09:30"]);
 assert.equal(a.contactName,"On-day Planner");
 assert.equal(a.contactPhone,"020 0000 0000");
 assert.equal(a.deliveryAddress,venue.address);
 assert.equal(a.pickupTime,"23:30");
 const saved=defaultCCLGLogistics(e,venue,{deliveryTime:"08:00",instructions:"Use loading bay"});
 assert.equal(saved.deliveryTime,"08:00","Saved order override wins over the suggestion");
 assert.equal(saved.instructions,"Use loading bay");
 assert.deepEqual(deliveryBeforeEventArrival("2026-12-02","00:15"),{date:"2026-12-01",time:"23:45"});
});

test("Planning routes linked POs directly, while standalone POs remain separate",()=>{
 const ui=readFileSync(new URL("../public/planning.mjs",import.meta.url),"utf8");
 assert.match(ui,/function openEventOrder\(e,kind="CCLG"\)/);
 assert.match(ui,/event:linkedEvent,venue,products:/);
 assert.match(ui,/button\(e\.po\?"Open Drinks PO":"Build Drinks PO","po",e\.id\)/);
 assert.match(ui,/kind==="Linen"\?"linen":kind==="Furniture"\?"furniture":kind==="Ice"\?"ice":"cclg"/);
 const drinks=readFileSync(new URL("../public/po-ui.mjs",import.meta.url),"utf8");
 assert.match(drinks,/eventToDrinksPOSelections\(e,options\|\|\{\}\)/);
 assert.match(drinks,/linkedPrefillWarnings/);
 assert.match(drinks,/context\.order\.stale&&context\.order\.status==="Draft"/);
});

test("Multiple distinct table juices keep the single-meal default empty in every order",()=>{
 const catalog=["Orange","Apple","Mango"].map(name=>({name,id:name,category:"Juices"}));
 for(const names of [["Orange","Apple","Mango"],["Mango","Apple","Orange"],["Apple","Orange"],["Apple","Orange","Apple"]]){
  const event={drinkPackages:{
   "Breakfast + Lunch":{selected:{juices:names}},
   Dinner:{selected:{juices:["Orange","Orange"]}}
  }};
  const p=eventToDrinksPOSelections(event,{catalog,juices:catalog});
  assert.deepEqual(p.juiceIds,{Dinner:"Orange"});
  assert.deepEqual(p.multipleJuiceMeals,["Breakfast","Lunch"]);
  assert.equal(p.warnings.length,2);
 }
});

test("Saved PO validation preserves an empty juice choice and legacy missing meals",()=>{
 const saved=validatePlan({juiceIds:{Lunch:"",Dinner:"13"}});
 assert.deepEqual(saved.juiceIds,{Lunch:"",Dinner:"13"});
 assert.deepEqual(validatePlan(JSON.parse(JSON.stringify(saved))).juiceIds,saved.juiceIds);
});

test("Approved product ID selects the intended juice even when catalogue names repeat",()=>{
 const catalog=[{id:"101",name:"Apple juice",category:"Juices"},{id:"102",name:"Apple juice",category:"Juices"}];
 const event={drinkPackages:{Dinner:{base:"Table Drink Package",selected:{juices:["Apple juice"]},
  selectedProductIds:{"juices|Apple juice":"102"}}}};
 const result=eventToDrinksPOSelections(event,{catalog,juices:catalog});
 assert.equal(result.juiceIds.Dinner,"102");
 assert.deepEqual(result.unmapped,[]);
});
