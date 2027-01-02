import test from "node:test";
import assert from "node:assert/strict";
import {cclgTableReference,cclgSessionSettings,cclgDeliverySuggestion,defaultCCLGLogistics,duplicateCCLGCategories,items} from "../public/cclg-engine.mjs";
const session={name:"Dinner",pax:100};
test("Compare current Drinks PO and complete seating counts without overwriting existing edits",()=>{
 const event={cclgInputs:{drinksTables:{Dinner:10},tables:{Dinner:9},floorBasis:[{session:"Dinner",complete:true,hasLayout:true,synced:true,tables:9}]}};
 assert.deepEqual(cclgTableReference(event,session),{drinks:10,floor:9,preferred:9,source:"Floor plan"});
 assert.equal(cclgSessionSettings(event,session,{tables:8,qty:{C103:120}}).tables,8);
 assert.equal(cclgSessionSettings(event,session).tables,9);
 event.cclgInputs.floorBasis[0].complete=false;
 assert.equal(cclgTableReference(event,session).preferred,10);
 assert.equal(cclgTableReference({},session).drinks,null);
});
test("Delivery suggestion uses recorded arrival and access with previous-day rollover; saved logistics take priority",()=>{
 assert.deepEqual(cclgDeliverySuggestion({date:"2026-12-22",sheetClocks:{guestArrival:"00:10"}}),{date:"2026-12-21",time:"23:40"});
 const event={date:"2026-12-22",sheetClocks:{guestArrival:"10:00"},operationalTimingVersion:1,calc:{accessTime:"09:45",eventFinish:"01:00"}};
 assert.deepEqual(cclgDeliverySuggestion(event),{date:"2026-12-22",time:"09:45"});
 assert.equal(cclgDeliverySuggestion({date:event.date,arrivalTime:"10:00"}),null);
 const order=defaultCCLGLogistics(event,{address:"Full venue address"},{deliveryTime:"08:00",deliveryAddress:"Confirmed loading entrance"});
 assert.equal(order.deliveryAddress,"Confirmed loading entrance");
 assert.equal(order.deliveryTime,"08:00");
 assert.equal(order.pickupDate,"2026-12-23");
 assert.equal(order.pickupTime,"01:00");
});
test("Only actual positive overlapping Linen and Furniture deliveries produce duplicate notices; Ice is independent",()=>{
 const id=c=>Object.keys(items).find(k=>items[k][0]===c);
 const linen={id:id("Linen"),qty:5},furniture={id:id("Furniture"),qty:10};
 const event={cclg:{deliveries:[linen,furniture]},linen:{deliveries:[linen]},furniture:{deliveries:[furniture]}};
 assert.deepEqual(duplicateCCLGCategories(event,"CCLG"),["Linen","Furniture"]);
 assert.deepEqual(duplicateCCLGCategories(event,"Linen"),["Linen"]);
 assert.deepEqual(duplicateCCLGCategories(event,"Furniture"),["Furniture"]);
 assert.deepEqual(duplicateCCLGCategories(event,"Ice"),[]);
});
