import test from "node:test";
import assert from "node:assert/strict";
import {settingsContextFor} from "../public/related-settings.mjs";
import {settingsSections} from "../public/admin-ui.mjs";
test("workspace tabs resolve to existing settings sections",()=>{
 for(const group of ["purchase","menu","resource","staffing"]){
  const scope=settingsContextFor(group);
  assert.ok(settingsSections(scope,()=>true).length,group);
 }
 assert.equal(settingsContextFor("purchase","planning-workspace"),"purchaseGroup");
});
test("standalone workspaces resolve and unknown workspaces stay clear",()=>{
 for(const workspace of ["dashboard-home","planning-workspace","menu-workspace","ops-basic-menu-workspace","ops-event-workspace","ops-dispatch-workspace","ops-kitchen-workspace","ops-finance-workspace","ops-routing-workspace"]){
  const scope=settingsContextFor("",workspace);
  assert.ok(settingsSections(scope,()=>true).length,workspace);
 }
 assert.equal(settingsContextFor("","admin-studio"),"");
 assert.equal(settingsContextFor("unknown","planning-workspace"),"");
});
