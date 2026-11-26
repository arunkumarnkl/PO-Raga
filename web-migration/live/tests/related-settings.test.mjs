import test from "node:test";
import assert from "node:assert/strict";
import {can,defaults} from "../public/permissions.mjs";
import {relatedSettingsFor} from "../public/related-settings.mjs";

test("Admin receives module-specific settings",()=>{
 const admin={role:"Admin"};
 const warehouse=relatedSettingsFor("ops-dispatch-workspace",admin,can);
 assert.deepEqual(warehouse.map(x=>x.label),[
  "Products & availability","Smart routing","Additional packing records"
 ]);
 assert.ok(warehouse.every(x=>x.access==="Manage"));
});

test("Planner and Kitchen cannot see privileged settings",()=>{
 for(const profile of [{role:"Planner"},{role:"Kitchen"},{role:"Standard user"}]){
  const settings=relatedSettingsFor("ops-dispatch-workspace",profile,can);
  assert.equal(settings.length,0);
  assert.equal(relatedSettingsFor("ops-finance-workspace",profile,can).length,0);
  assert.equal(relatedSettingsFor("dashboard-home",profile,can).length,0);
 }
});

test("Read-only master access shows View, not Manage",()=>{
 const profile={role:"Standard user",permissions:{
  ...defaults("Standard user"),
  ingredients:["view"],
  formulas:["view","add","edit"],
  prices:["view"]
 }};
 const rows=relatedSettingsFor("po-workspace",profile,can);
 assert.deepEqual(rows.map(x=>[x.label,x.access]),[
  ["Products & availability","View"],
  ["Calculation formulas","Manage"],
  ["Supplier prices","View"]
 ]);
 assert.ok(rows.every(x=>x.pane!=="email"));
});

test("Password-reset sessions cannot see settings",()=>{
 assert.deepEqual(relatedSettingsFor("po-workspace",{role:"Admin",mustReset:true},can),[]);
 assert.deepEqual(relatedSettingsFor("planning-workspace",null,can),[]);
});
