import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {calculateOrder,finalOrders,indexIngredients,records} from "../po-engine.mjs";
import {validatePlan} from "../po-api.mjs";
import {supplierItems} from "../supplier-docx.mjs";
import {masterSelection} from "../po-master-options.mjs";

const data=Object.fromEntries(["ingredients","recipe","po_rules","po_settings","po_alcohol_matrix","po_supplier_prices"].map(name=>[name,JSON.parse(fs.readFileSync("../database/"+name+".json")).rows]));
const row=(order,id)=>order.find(x=>x.id===id);
test("Imported breakfast/dinner juice rates use cases and lunch uses 25 bottles per 100 guests",()=>{
 const r=calculateOrder(data,validatePlan({guests:{Breakfast:140,Lunch:100,Dinner:168},juiceIds:{Breakfast:"72",Lunch:"70",Dinner:"71"},softPackage:"None"}));
 assert.ok(Math.abs(row(r.breakdownRows,"72").components.Breakfast-1.4)<1e-10);
 assert.equal(row(r.breakdownRows,"70").components.Lunch*12,25);
 assert.ok(Math.abs(row(r.breakdownRows,"71").components.Dinner-1.4)<1e-10);
 assert.equal(row(r.order,"72").quantity,2);
 assert.equal(row(r.order,"70").quantity,3);
 assert.equal(row(r.order,"71").quantity,2);
 assert.deepEqual(r.meta.tableCount,{Breakfast:14,Lunch:10,Dinner:17});
});
test("Table ratio is editable and an explicit per-meal table count wins",()=>{
 const r=calculateOrder(data,validatePlan({guests:{Breakfast:101,Lunch:100},guestsPerTable:8,tables:{Breakfast:9}}));
 assert.equal(r.meta.tableCount.Breakfast,9);
 assert.equal(r.meta.tableCount.Lunch,13);
 assert.throws(()=>validatePlan({guestsPerTable:0}),/INVALID_GUESTS_PER_TABLE/);
});
test("Package garnish is added once, proportionally to the largest session, with final rounding up",()=>{
 for(const [alcoholPackage,softPackage] of [[true,"None"],[false,"Glass"],[true,"Canned"],[false,"None"]]){
  const r=calculateOrder(data,validatePlan({guests:{Breakfast:120,Lunch:140,Dinner:135},alcoholPackage,softPackage}));
  const active=alcoholPackage||softPackage!=="None";
  assert.equal(row(r.order,"160")?.quantity,active?3:undefined);
  assert.equal(row(r.order,"152")?.quantity,active?6:undefined);
  if(active)assert.equal(row(r.breakdownRows,"160").components.Lunch,2.8);
 }
});
test("Catalog and ad hoc additions are consolidated, rounded up and survive the saved export shape",()=>{
 const input=validatePlan({guests:{Breakfast:100},manualItems:[
  {key:"water",catalogId:"54",quantity:1.4,remarks:"Spare"},
  {key:"extra",name:"Pallet labels",unit:"boxes",category:"Others",source:"Unit",quantity:1.4}
 ]});
 const r=calculateOrder(data,input);
 assert.equal(row(r.order,"54").quantity,4); // 20/12 cases + 1.4 cases
 assert.match(row(r.order,"54").remarks,/Spare/);
 assert.equal(row(r.order,"manual-extra").quantity,2);
 assert.equal(row(r.order,"manual-extra").priceMissing,true);
 assert.equal(r.totals.unpriced,r.order.filter(x=>x.priceMissing).length);
 const unit=supplierItems(r,"Unit",indexIngredients(records(data.ingredients))).find(x=>x.id==="manual-extra");
 assert.deepEqual(unit,{id:"manual-extra",category:"Others",item:"Pallet labels",quantity:2,unit:"boxes",remarks:""});
 assert.throws(()=>validatePlan({manualItems:[{key:"a",catalogId:"1",quantity:-1}]}),/INVALID_MANUAL_ITEM/);
 assert.throws(()=>validatePlan({...input,manualItems:[input.manualItems[0],input.manualItems[0]]}),/INVALID_MANUAL_ITEM/);
});
test("Rounding never drops real positive demand or a fractional manual override",()=>{
 const master=indexIngredients(records(data.ingredients));
 assert.equal(row(finalOrders([],{"54":12.0000000005},{},master),"54").quantity,2);
 assert.equal(row(finalOrders([],{"54":1e-11},{},master),"54").quantity,1);
 assert.equal(row(finalOrders([],{"54":12},{},master,{}, {},{"54":1.4}),"54").quantity,2);
});
test("Only the chosen event contact syncs from D1 and manual numbers are kept",()=>{
 const contacts=[{name:"Duty Manager",phone:"07700000001"}];
 assert.equal(masterSelection(contacts,"","").phone,"");
 assert.equal(masterSelection(contacts,"Duty Manager","07700000002").phone,"07700000002");
});

test("A selected alcohol item without a guide stays editable in its source group",()=>{
 const input={guests:{Dinner:100},softPackage:"None",alcoholPackage:true,alcohol:[{id:"705",service:"Unknown service"}]};
 const missing=calculateOrder(data,validatePlan(input));
 assert.deepEqual(missing.unresolvedGuides,["705"]);
 assert.equal(row(missing.breakdownRows,"705").editable.Alcohol,true);
 assert.match(row(missing.breakdownRows,"705").warning,/No quantity guide/);
 assert.equal(row(missing.order,"705"),undefined);
 const resolved=calculateOrder(data,validatePlan({...input,componentOverrides:{"705":{Alcohol:3}}}));
 assert.deepEqual(resolved.unresolvedGuides,[]);
 assert.equal(row(resolved.breakdownRows,"705").warning,undefined);
 assert.equal(row(resolved.order,"705").quantity,3);
 assert.deepEqual(resolved.issues,[]);
 const manual=calculateOrder(data,validatePlan({...input,alcohol:[{...input.alcohol[0],override:2}]}));
 assert.deepEqual(manual.issues,[]);
 assert.deepEqual(manual.unresolvedGuides,[]);
 assert.equal(row(manual.order,"705").quantity,2);
});
