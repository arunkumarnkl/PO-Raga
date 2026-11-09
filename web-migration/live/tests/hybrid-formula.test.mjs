import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {normalizeHybridGuide,hybridQuantity,mergeHybridMealDetails,HYBRID_GUEST_BANDS} from "../hybrid-engine.mjs";
import {calculateOrder} from "../po-engine.mjs";
import {buildGuestGrid,adminStudioRoute} from "../admin-studio.mjs";
const ingredients=[
 ["id","item","category","Bottle Size","unit","Source","Yield","case size","unit_price","price_basis"],
 [54,"Hildon","Water",1000,"ml","Supplier",1000,12,12,"Pack"],
 [705,"Vodka","Vodka",700,"ml","Majestics",700,1,25,"Pack"],
 [901,"Lime","Garnish",1,"No","Unit",8,1,0.5,"Pack"]
];
const rules=[["rule_id","meal","group","package","ingredient_id","formula","enabled","quantity_basis"],
 ["B-54","Breakfast","Water","Any","54","TBL*2","TRUE","Individual"]];
const settings=[["Setting","Value"],["Tables_Per_Guests",10],["Default_VAT_Percent",20],
 ["Breakfast_Juice_ID",54],["Lunch_Juice_ID",54],["Dinner_Juice_ID",54]];
const alcohol=[["code","category","service","bottles_per_guide_unit","guide_unit","100","200","300","400","500","600"],
 ["V1","Vodka","Bar",1,"Bottles",8,14,20,26,31,36]];
const data={ingredients,po_rules:rules,po_settings:settings,po_alcohol_matrix:alcohol,
 po_supplier_prices:[["Source","ingredient_id","net_price","price_basis"]],
 recipe:[["category","ID No:","54","705"],["category","Names","Hildon","Vodka"],["Mocktails","House Soda",200,0]]};
const input={guests:{Breakfast:100,Lunch:0,Dinner:0},tables:{Breakfast:10},drinks:[],alcohol:[],alcoholPackage:false};
const masters={"54":{id:54,item:"Hildon",category:"Water","case size":12},"705":{id:705,item:"Vodka",category:"Vodka","case size":1}};
const config={ingredient_id:"54",meal:"Breakfast",method:"per_guest",rate:0.3,fixed_units:0,active:true};
test("Only ingredient IDs present in the master can receive a hybrid rule",()=>{
 const valid=normalizeHybridGuide(config,masters);
 assert.equal(valid.ingredient_id,"54");
 assert.equal(valid.method,"per_guest");
 assert.throws(()=>normalizeHybridGuide({...config,ingredient_id:"404"},masters),/INVALID_HYBRID_INGREDIENT/);
 assert.throws(()=>normalizeHybridGuide({...config,method:"execute"},masters),/INVALID_HYBRID_METHOD/);
 assert.throws(()=>normalizeHybridGuide({...config,rate:-1},masters),/INVALID_HYBRID_RATE/);
 assert.throws(()=>normalizeHybridGuide({...config,method:"guest_band",bands:{"100":20}},masters),/INCOMPLETE_HYBRID_BANDS/);
});
test("Hybrid modes yield individual items and interpolate the seven bands",()=>{
 assert.deepEqual(HYBRID_GUEST_BANDS,[100,200,300,400,500,600,700]);
 const rule=normalizeHybridGuide(config,masters);
 assert.equal(hybridQuantity(rule,100,10),30);
 assert.equal(hybridQuantity({...rule,method:"per_table",rate:2},100,10),20);
 assert.equal(hybridQuantity({...rule,method:"fixed",fixed_units:7},100,10),7);
 assert.equal(hybridQuantity({...rule,method:"fixed",fixed_units:7},0,0),0);
 const values=Object.fromEntries(HYBRID_GUEST_BANDS.map(g=>[g,g/5]));
 const band=normalizeHybridGuide({...config,method:"guest_band",bands:values},masters);
 assert.equal(hybridQuantity(band,150,15),30);
 assert.equal(hybridQuantity(band,50,5),10);
 assert.equal(hybridQuantity(band,750,75),150);
});
test("Hybrid rule replaces legacy meal formula before case rounding without double counting",()=>{
 const old=calculateOrder(data,input);
 assert.equal(old.order.find(r=>r.id==="54").quantity,2);
 const guides=[normalizeHybridGuide(config,masters)];
 const revised=calculateOrder({...data,hybridGuides:guides},input);
 assert.equal(revised.order.find(r=>r.id==="54").quantity,3);
 assert.equal(revised.mealRows.find(r=>r.id==="54").Breakfast,2.5);
 const grid=buildGuestGrid({...data,hybridGuides:guides},{meal:"Breakfast"});
 const item=grid.rows.find(x=>x.id==="54");
 assert.equal(item.mode,"Hybrid");
 assert.equal(item.quantity[100],3);
 assert.ok(!grid.rows.some(x=>x.id==="901"),"No formula means no guest-band row");
 const disabled=calculateOrder({...data,hybridGuides:[{...guides[0],active:false}]},input);
 assert.equal(disabled.order.find(r=>r.id==="54").quantity,2);
});
test("Alcohol Package OFF blocks hybrid alcoholic products",()=>{
 const alcoholGuide=normalizeHybridGuide({...config,ingredient_id:"705",meal:"Dinner",method:"fixed",fixed_units:8},masters);
 const off=calculateOrder({...data,hybridGuides:[alcoholGuide]},{...input,guests:{Breakfast:0,Lunch:0,Dinner:100},alcoholPackage:false});
 assert.equal(off.order.find(r=>r.id==="705"),undefined);
 const on=calculateOrder({...data,hybridGuides:[alcoholGuide]},{...input,guests:{Breakfast:0,Lunch:0,Dinner:100},alcoholPackage:true});
 assert.equal(on.order.find(r=>r.id==="705").quantity,8);
});
test("Original recipe demand and hybrid meal demand are consolidated then rounded once",()=>{
 const guides=[normalizeHybridGuide({...config,rate:0.15},masters)];
 const result=calculateOrder({...data,hybridGuides:guides},{...input,drinks:[{name:"House Soda",servings:25}]});
 const row=result.order.find(x=>x.id==="54");
 assert.equal(row.quantity,2); // 15 individual meal items + 5 bottles from 25*200/1000 => 20/12 => 2 cases
});
test("Formula UI is category-filtered and includes before-after save controls",()=>{
 const html=fs.readFileSync("live/public/index.html","utf8");
 const js=fs.readFileSync("live/public/admin-ui.mjs","utf8");
 assert.ok(html.includes('id="admin-formula-category"'));
 assert.ok(html.includes('id="admin-formula-type"'));
 assert.ok(html.includes('id="admin-hybrid-preview"'));
 assert.ok(html.includes('id="admin-hybrid-save"'));
 assert.ok(html.includes('data-hybrid-band="700"'));
 assert.ok(js.includes("hybridDesigner.open"));
 assert.ok(js.includes("function mountHybridDesigner"));
 assert.ok(!js.includes('from "./hybrid-ui.mjs"'));

 assert.ok(js.includes('No active formula items match these filters'));
});
test("Hybrid Admin endpoints cannot be accessed by anonymous or non-Admin users",async()=>{
 const url="https://example.com/api/admin/studio/hybrid";
 for(const session of [null,{role:"Standard user",must_reset:false}]){
  const res=await adminStudioRoute(new Request(url),{DB:{prepare(){throw Error("Should not access D1");}}},session,()=>true);
  assert.equal(res.status,403);
 }
 const res=await adminStudioRoute(new Request(url,{method:"POST"}),{DB:{prepare(){throw Error("Should not access D1");}}},{role:"Admin",must_reset:false,id:"x"},()=>false);
 assert.equal(res.status,403);
});
