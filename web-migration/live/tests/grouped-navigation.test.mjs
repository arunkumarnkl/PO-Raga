import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=name=>readFileSync(new URL("../public/"+name,import.meta.url),"utf8");
const html=read("index.html");
const app=read("app.mjs");
const dashboard=read("operations-dashboard.mjs");
const css=read("operations-theme.css");
const ui=read("po-ui.mjs");

test("Purchase Orders, Staffing, Menu & Recipe Book appear exactly once in main sidebar",()=>{
 const sidebar=html.match(/<nav class="ops-side-nav"[^>]*>([\s\S]*?)<\/nav>/)?.[1]||"";
 for(const [target,count] of [["open-purchase-group",1],["open-staffing",1],["open-menu-group",1]]){
  assert.equal((sidebar.match(new RegExp('data-ops-target="'+target+'"',"g"))||[]).length,count,target);
 }
 for(const target of ["open-po","po-history-open","open-cclg","open-linen","open-furniture","open-ice","open-menu-studio","open-recipes"]){
  assert.doesNotMatch(sidebar,new RegExp('data-ops-target="'+target+'"'),target+" should be a nested tab, not a duplicate sidebar module");
 }
});

test("Group tab navigation retains all PO types and existing Saved PO type selector",()=>{
 assert.match(html,/id="ops-workspace-tabs"/);
 assert.match(html,/id="stored-po-type"/);
 assert.match(html,/id="po-start-new"/);
 for(const t of ["open-po","open-cclg","open-linen","open-furniture","open-ice","po-history-open"])
  assert.ok(app.includes('["'+t+'",'),"PO group missing "+t);
 assert.ok(app.includes('["open-staffing"')===false,"Staffing remains one page rather than a duplicate menu");
 assert.match(ui,/resume\(\)/);
 assert.match(ui,/po-start-new/);
 assert.match(css,/ops-workspace-tabs\[hidden\]/);
});

test("Menu group links to canonical Menu Studio, food and drinks recipe screens",()=>{
 for(const t of ["open-menu-studio","open-food-recipes","open-recipes"])
  assert.ok(app.includes('["'+t+'",'),"Menu group missing "+t);
 assert.match(app,/recipeWorkspaceView="food"/);
 assert.match(app,/recipeWorkspaceView="drinks"/);
 assert.match(dashboard,/module==="menuGroup"/);
 assert.match(dashboard,/module==="purchaseGroup"/);
 assert.match(html,/id="recipe-tab-food"/);
 assert.match(html,/id="recipe-tab-drinks"/);
});
