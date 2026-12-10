import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {applyMasterPatch,buildGuestGrid,adminStudioRoute} from "../admin-studio.mjs";
const ingredients=[["id","item","category","Bottle Size","unit","Source","Yield","case size","unit_price","price_basis"],
 [54,"Hildon Water","Water",1000,"ml","Supplier",1000,12,12,"Pack"],
 [72,"Orange Juice","Juices",1000,"ml","Supplier",1000,6,9,"Pack"],
 [705,"Vodka","Vodka",700,"ml","Majestics",700,1,25,"Pack"],
 [151,"Lime","Garnish",1,"No","Unit",8,1,0.3,"Pack"],
 [201,"Whisky tumbler","Glasses",1,"Rack","Unit",1,24,0.5,"Single"]];
const rules=[["rule_id","meal","group","package","ingredient_id","formula","enabled","quantity_basis"],
 ["B-54","Breakfast","Water","Any","54","TBL*2","TRUE","Individual"],
 ["B-J","Breakfast","Juices","Any","TABLE_JUICE","GST/100/PACK","TRUE","Purchase"]];
const alcohol=[["code","category","service","bottles_per_guide_unit","guide_unit","100","200","300","400","500","600"],
 ["V1","Vodka","Bar",1,"Bottles",8,14,20,26,31,36]];
const settings=[["Setting","Value","Purpose"],
 ["Tables_Per_Guests",12,"tables"],
 ["Breakfast_Juice_ID",72,"juice"],["Lunch_Juice_ID",72,"juice"],["Dinner_Juice_ID",72,"juice"]];
test("All-master guest bands report exact meal rule consumption and only applicable items",()=>{
 const grid=buildGuestGrid({ingredients,po_rules:rules,po_alcohol_matrix:alcohol,po_settings:settings},{meal:"Breakfast",service:"Bar"});
 assert.deepEqual(grid.guestBands,[100,200,300,400,500,600,700]);
 const water=grid.rows.find(r=>r.id==="54"),juice=grid.rows.find(r=>r.id==="72");
 assert.equal(water.quantity[100],2);
 assert.equal(water.quantity[700],12);
 assert.equal(juice.quantity[100],1);
 const vodka=grid.rows.find(r=>r.id==="705");
 assert.equal(vodka.mode,"Alcohol guide");
 assert.equal(vodka.quantity[100],8);
 assert.equal(vodka.quantity[700],42);
 const garnish=grid.rows.find(r=>r.id==="151");
 assert.equal(garnish,undefined,"Recipe-only garnishes without an active formula must be hidden");
 const glass=grid.rows.find(r=>r.id==="201");
 assert.equal(glass,undefined,"Unconfigured glassware must be hidden");
 assert.ok(grid.rows.every(r=>["Meal rule","Alcohol guide","Hybrid"].includes(r.mode)));
 assert.equal(grid.tableRatio,10);
 assert.equal(juice.quantity[200],2);
});
test("Row edits preserve ingredient IDs and forbid unsupported fields",()=>{
 const patched=applyMasterPatch("ingredients",ingredients,"patch",{index:1,changes:{"Yield":10,"case size":6}});
 assert.equal(patched.rows[1][0],54);
 assert.equal(patched.rows[1][7],6);
 assert.equal(ingredients[1][7],12);
 assert.throws(()=>applyMasterPatch("ingredients",ingredients,"patch",{index:1,changes:{"id":8}}),/FIELD_NOT_EDITABLE/);
 assert.throws(()=>applyMasterPatch("ingredients",ingredients,"patch",{index:1,changes:{"Yield":0}}),/INVALID_INGREDIENT_MEASURES/);
 assert.throws(()=>applyMasterPatch("ingredients",ingredients,"delete",{index:1}),/DELETE_NOT_SUPPORTED/);
});
test("Meal formulas must use supported symbols and valid quantity basis",()=>{
 const okay=applyMasterPatch("po_rules",rules,"patch",{index:1,changes:{"formula":"max(TBL*2,GST/100)"}});assert.equal(okay.rows[1][5],"max(TBL*2,GST/100)");
 assert.throws(()=>applyMasterPatch("po_rules",rules,"patch",{index:1,changes:{"formula":"globalThis.document"}}),/INVALID_RULE_FORMULA/);
 assert.throws(()=>applyMasterPatch("po_rules",rules,"patch",{index:1,changes:{"quantity_basis":"Unknown"}}),/INVALID_RULE/);
});
test("700-pax anchor is filled for all guide rows, with explicit edited value",()=>{
 const changed=applyMasterPatch("po_alcohol_matrix",alcohol,"patch",{index:1,changes:{"700":45}});
 assert.equal(changed.rows[0].at(-1),"700");
 assert.equal(changed.rows[1].at(-1),45);
 assert.equal(alcohol[0].at(-1),"600");
 const direct=buildGuestGrid({ingredients,po_rules:rules,po_alcohol_matrix:changed.rows,po_settings:settings},{meal:"Dinner",service:"Bar"});
 assert.equal(direct.rows.find(x=>x.id==="705").quantity[700],45);
 assert.throws(()=>applyMasterPatch("po_alcohol_matrix",alcohol,"patch",{index:1,changes:{"700":-1}}),/INVALID_GUIDE_QUANTITY/);
});
test("Recipe matrix can edit ingredients but not the master ID headers",()=>{
 const recipe=[["category","ID No:","705","72"],["category","Names","Vodka","Orange Juice"],["Vodka","Test Drink",50,100]];
 const edited=applyMasterPatch("recipe",recipe,"patch",{index:2,changes:{"2":60}});
 assert.equal(edited.rows[2][2],60);
 assert.throws(()=>applyMasterPatch("recipe",recipe,"patch",{index:1,changes:{"2":60}}),/INVALID_ROW_INDEX/);
 assert.throws(()=>applyMasterPatch("recipe",recipe,"patch",{index:2,changes:{"9":100}}),/INVALID_RECIPE_COLUMN/);
 const created=applyMasterPatch("recipe",recipe,"add",{category:"Mocktails",name:"Juice Fizz"});
 assert.equal(created.rows.length,4);
 assert.throws(()=>applyMasterPatch("recipe",recipe,"add",{category:"Vodka",name:"Test Drink"}),/DUPLICATE_RECIPE_NAME/);
});
test("Missing session returns ADMIN_REQUIRED without reading D1",async()=>{
 const request=new Request("https://site.example/api/admin/studio/overview");
 const result=await adminStudioRoute(request,{DB:{prepare(){throw Error("DB should not be consulted");}}},null,()=>false);
 assert.equal(result.status,403);
 assert.equal((await result.json()).error,"ADMIN_REQUIRED");
});
test("Admin writes require CSRF and refuse stale revisions",async()=>{
 const request=new Request("https://site.example/api/admin/studio/master/ingredients",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({index:1,changes:{Yield:20},expectedRevision:12})});
 const session={role:"Admin",must_reset:false,id:"abc"};
 const badCsrf=await adminStudioRoute(request,{DB:{}},session,()=>false);
 assert.equal(badCsrf.status,403);
 const db={prepare(){return {bind(){return {first:async()=>({payload:JSON.stringify(ingredients),revision:13}),run:async()=>({meta:{changes:0}})}}};}};
 const stale=await adminStudioRoute(request, {DB:db},session,()=>true);
 assert.equal(stale.status,409);
});
test("Admin tabs are preserved with three calculation views and juice settings on Calculation",()=>{
 const html=fs.readFileSync("live/public/index.html","utf8");
 const app=fs.readFileSync("live/public/app.mjs","utf8");
 const start=html.indexOf('id="po-live-main"'),end=html.indexOf('id="po-recipe-inputs"');
 assert.ok(start>=0&&end>start);
 for(const id of ["po-small-water","po-juice-Breakfast","po-juice-Lunch","po-juice-Dinner"])assert.ok(html.indexOf('id="'+id+'"')>start&&html.indexOf('id="'+id+'"')<end);
 for(const tab of ["vendors","ingredients","recipes","formulas","users"])assert.ok(html.includes('data-admin-tab="'+tab+'"'));
 assert.ok(html.includes('id="admin-formula-columns"'));
 for(const view of ["meal","category","alcohol"])assert.ok(html.includes('data-formula-group="'+view+'"'));
 assert.ok(app.includes('!canManage(profile)'));
 assert.ok(app.includes("mountAdminUI"));
});

test("Ingredient creation allocates a category ID, and new alcohol guides accept a 700 band and product scope",()=>{
 const input=[["id","item","category","Bottle Size","unit","Source","Yield","case size","unit_price","price_basis"],
  [950,"Existing liqueur","Liqueur/Appretif",700,"ml","Supplier",700,1,12,"Single"],
  [951,"Other category","Other",700,"ml","Supplier",700,1,12,"Single"],
  [973,"Last liqueur","Liqueur/Appretif",700,"ml","Supplier",700,1,12,"Single"]];
 const created=applyMasterPatch("ingredients",input,"add",{values:{item:"Sambuca",category:"Liqueur/Appretif","Bottle Size":700,unit:"ml",Source:"Supplier",Yield:700,"case size":1,unit_price:18,price_basis:"Single"}});
 assert.equal(created.after[0],974);
 const matrix=[["code","category","service","bottles_per_guide_unit","guide_unit","100"]];
 const guide=applyMasterPatch("po_alcohol_matrix",matrix,"add",{values:{code:"T-900",category:"Tequila",ingredient_id:"900",service:"Bar",bottles_per_guide_unit:1,guide_unit:"Bottles",100:2,700:14}});
 assert.equal(guide.rows[0].at(-1),"ingredient_id");
 assert.equal(guide.after.at(-1),"900");
 assert.equal(guide.after[guide.rows[0].indexOf("700")],14);
});

test("Vendor master records carry explicit multiple planning types and preserve their IDs",()=>{
 const original=[["id","vendor_name","contact1_name"],[4,"Example Drinks","Old Contact"]];
 const edited=applyMasterPatch("vendor_data",original,"patch",{index:1,changes:{contact1_name:"New Contact",planning_types:"ICE|DRINKS"}});
 assert.deepEqual(edited.rows,[["id","vendor_name","contact1_name","planning_types","mail_group","whatsapp","communication_mode","whatsapp_opt_in"],[4,"Example Drinks","New Contact","ICE|DRINKS"]]);
 assert.equal(original[0].length,3);
 const furniture=applyMasterPatch("vendor_data",edited.rows,"patch",{index:1,changes:{planning_types:"CCLG|FURNITURE"}});
 assert.equal(furniture.rows[1][3],"CCLG|FURNITURE","Existing CapitalH-style suppliers must accept Furniture alongside CCLG");
 const furnitureNew=applyMasterPatch("vendor_data",edited.rows,"add",{values:{vendor_name:"New Furniture Supplier",planning_types:"FURNITURE"}});
 assert.equal(furnitureNew.rows[2][furnitureNew.rows[0].indexOf("planning_types")],"FURNITURE","New Furniture suppliers must save");
 const unassigned=applyMasterPatch("vendor_data",edited.rows,"patch",{index:1,changes:{planning_types:"-"}});
 assert.equal(unassigned.rows[1][3],"-");
 const added=applyMasterPatch("vendor_data",edited.rows,"add",{values:{vendor_name:"Table Hire",planning_types:"CCLG|LINEN"}});
 assert.ok(added.rows[2][0]>4);
 assert.deepEqual(added.rows[2].slice(1),["Table Hire","","CCLG|LINEN","","","",""]);
 assert.throws(()=>applyMasterPatch("vendor_data",original,"patch",{index:1,changes:{planning_types:"ICE|ICE"}}),/INVALID_SUPPLIER_ROUTING/);
 assert.throws(()=>applyMasterPatch("vendor_data",original,"add",{values:{id:"4",vendor_name:"Duplicate"}}),/DUPLICATE_DIRECTORY_ID/);
});
test("Ragasaan Team directory roles do not alter contact IDs or existing data",()=>{
 const original=[["id","name","phone","email"],[11,"Event Lead","07700000011","lead@example.test"]];
 const edited=applyMasterPatch("contacts",original,"patch",{index:1,changes:{team_role:"Planner"}});
 assert.deepEqual(edited.rows,[["id","name","phone","email","team_role","team_status","whatsapp","communication_mode","whatsapp_opt_in"],[11,"Event Lead","07700000011","lead@example.test","Planner"]]);
 const added=applyMasterPatch("contacts",edited.rows,"add",{values:{name:"Duty Manager",team_role:"Management"}});
 assert.ok(added.rows[2][0]>11);
 assert.deepEqual(added.rows[2].slice(1),["Duty Manager","","","Management","","","",""]);
 assert.throws(()=>applyMasterPatch("contacts",original,"patch",{index:1,changes:{team_role:"Administrator"}}),/INVALID_TEAM_ROLE/);
});

test("communication preferences preserve supplier ID and validate WhatsApp numbers",()=>{const original=[["id","vendor_name"],[4,"Supplier"]];const updated=applyMasterPatch("vendor_data",original,"patch",{index:1,changes:{whatsapp:"07700 900123",communication_mode:"Both",whatsapp_opt_in:"Yes"}});const h=updated.rows[0],r=updated.rows[1];assert.equal(r[0],4);assert.equal(r[h.indexOf("whatsapp")],"+447700900123");assert.equal(r[h.indexOf("communication_mode")],"Both");assert.equal(r[h.indexOf("whatsapp_opt_in")],"Yes");assert.throws(()=>applyMasterPatch("vendor_data",original,"patch",{index:1,changes:{whatsapp:"bad"}}),/INVALID_WHATSAPP_NUMBER/);assert.throws(()=>applyMasterPatch("vendor_data",original,"patch",{index:1,changes:{communication_mode:"Other"}}),/INVALID_COMMUNICATION_MODE/);});
