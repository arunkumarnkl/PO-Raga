import test from "node:test";
import assert from "node:assert/strict";
import "../public/planning-engine.mjs";
import "../public/planning-method.mjs";
import {applyMasterPatch} from "../admin-studio.mjs";

const E=globalThis.WeeklyPlanning;
const M=globalThis.WeeklyMethod;
const product=(id,name,category)=>({id,name,category,unit:"each",pack:1});
const line=(item,qty)=>({item,qty,factor:1,toUnit:true,source:"Unit"});

test("Only beverage categories request stock; garnishes and all CCLG service equipment stay dispatch-only",()=>{
 const water=product("water","Water","Water"),garnish=product("garnish","Lime garnish","Garnishes");
 const thali=product("thali","Thali","Accessories and equipment");
 const plan={id:"week",start:"2026-11-23",end:"2026-11-29"};
 const event={id:"e1",planId:plan.id,date:plan.start,po:{status:"Ready",lines:[line(water,5),line(garnish,12)]},
  cclg:{lines:{SG1:{sku:"SG1"}},deliveries:[{id:"SG1",name:"Ramekins",source:"Warehouse / Unit",pack:1,order:24,hall:"Main Hall"}]},
  extras:[{itemId:"thali",qty:60,hall:"Main Hall"}],
  bookings:{Ice:{status:"Supplier assigned",supplier:"Warehouse / Unit",unitQty:3}}};
 const state={events:[event],customItems:[water,garnish,thali],stock:{week:{water:3,garnish:50,thali:100}}};
 const rows=E.weeklyAllocation(state,plan),find=id=>rows.find(x=>x.item.id===id);
 assert.equal(find("water").stock,3);
 assert.equal(find("water").topup,2);
 assert.equal(find("garnish").stock,null);
 assert.equal(find("garnish").topup,0);
 assert.equal(find("thali").stock,null);
 assert.equal(find("thali").unit,60);
 assert.equal(find("thali").topup,0);
 assert.equal(rows.find(x=>x.item.name==="Ramekins").stock,null);
 assert.equal(rows.find(x=>x.item.name==="Ice (bags)").unit,3);
 assert.equal(rows.find(x=>x.item.name==="Ice (bags)").stock,null);
 assert.deepEqual(E.shortageRows(rows).map(x=>x.item.id),["water"]);
 assert.equal(E.countsStock("Mixers"),true);
 assert.equal(E.countsStock("Syrups and purées"),true);
 assert.equal(E.countsStock("Garnishes"),false);
 assert.equal(E.countsStock("Accessories and equipment"),false);
});
test("Bar staff groups bartender, mixologist, flairtender and generic bar roles",()=>{
 assert.equal(M.barStaffTotal({counts:{"Bar staff":2,"Bartender":3,"Mixologist":1,"Flairtender":2}}),8);
});
test("Specialist staffing starts 30 minutes before reception and caps most roles at 6 hours",()=>{
 const event={calc:{receptionStart:"17:00",dessertEnd:"23:30",barClose:"00:15"},
 staffing:{counts:{"Wine waiter":2,"Flairtender":1,"Cloakroom attendant":1}}};
 const wine=M.specialistShift(event,"Wine waiter");
 assert.equal(wine.start,"16:30");
 assert.equal(wine.end,"22:30");
 assert.equal(wine.minutes,360);
 const cloak=M.specialistShift(event,"Cloakroom attendant");
 assert.equal(cloak.start,"16:30");
 assert.equal(cloak.end,"00:15");
 assert.equal(cloak.minutes,465);
 const early=M.specialistShift({...event,calc:{receptionStart:"17:00",dessertEnd:"21:15"}},"Butler");
 assert.equal(early.end,"21:15");
});

test("Adding a product under a new category allocates a free category ID and numeric SKU",()=>{
 const input=[["id","sku","item","category","Bottle Size","unit","Source","Yield","case size","unit_price","price_basis"],
  [100,"100001","Water one litre","Water",1,"each","Supplier",1,1,0,"Single"]];
 const record={item:"Ceramic tubs",category:"New serviceware", "Bottle Size":1,unit:"each",Source:"Supplier",Yield:1,"case size":1,unit_price:0,price_basis:"Single"};
 const result=applyMasterPatch("ingredients",input,"add",{values:record});
 const headers=result.rows[0],newProduct=result.rows[result.rows.length-1];
 assert.equal(newProduct[headers.indexOf("category")],"New serviceware");
 assert.ok(Number(newProduct[headers.indexOf("id")])>0);
 assert.match(String(newProduct[headers.indexOf("sku")]),/^\d{6,}$/);
 assert.notEqual(Number(newProduct[headers.indexOf("id")]),100);
});

test("Planning render reuses staffing calculation without changing recommendations",()=>{
 const state={venues:[{id:"venue1",name:"Test venue",band:"Regular"}],staffMatrix:{}};
 const event={venueId:"venue1",sessions:[{name:"Breakfast",pax:80},{name:"Lunch",pax:120},{name:"Dinner",pax:250}],calc:{tableService:true,guestsPerTable:10},waiterShifts:[{count:8,start:"17:00",end:"23:00",breakMinutes:30}]};
 const result=M.staffCalc(state,event);
 assert.deepEqual(M.staffingSuggestions(state,event,result),M.staffingSuggestions(state,event));
 assert.ok(result.actual>0);
});
