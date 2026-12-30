import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=name=>readFileSync(new URL("../public/"+name,import.meta.url),"utf8");
const html=read("index.html");
const app=read("app.mjs");
const dashboard=read("operations-dashboard.mjs");
const css=read("operations-theme.css");
const ui=read("po-ui.mjs");

test("Purchase Orders, Staffing, Menu Card and Menu Studio appear exactly once; Print Studio is removed",()=>{
 const sidebar=html.match(/<nav class="ops-side-nav"[^>]*>([\s\S]*?)<\/nav>/)?.[1]||"";
 for(const [target,count] of [["open-purchase-group",1],["open-staffing",1],["open-menu-group",1],["open-menu-studio",0],["open-stock",0],["open-kitchen-group",1],["open-event-print-studio",0],["open-basic-menu",0]]){
  assert.equal((sidebar.match(new RegExp('data-ops-target="'+target+'"',"g"))||[]).length,count,target);
 }
 for(const target of ["open-po","po-history-open","open-cclg","open-linen","open-furniture","open-ice","open-recipes"]){
  assert.doesNotMatch(sidebar,new RegExp('data-ops-target="'+target+'"'),target+" should be a nested tab, not a duplicate sidebar module");
 }
});

test("Group tab navigation retains all PO types and existing Saved PO type selector",()=>{
 assert.match(html,/id="ops-workspace-tabs"/);
 assert.match(html,/id="stored-po-type"/);
 assert.match(html,/id="po-start-new"/);
 for(const t of ["open-po","open-cclg","open-linen","open-furniture","open-ice"])
  assert.ok(app.includes('["'+t+'",'),"PO group missing "+t);
 assert.match(app,/availableTab\("po-history-open"\)/);
 assert.ok(app.includes('["open-staffing"')===false,"Staffing remains one page rather than a duplicate menu");
 assert.match(ui,/resume\(\)/);
 assert.match(ui,/po-start-new/);
 assert.match(css,/ops-workspace-tabs\[hidden\]/);
});

test("Menus keeps design and recipe workspaces in the permission-filtered selector",()=>{
 const tabs=app.match(/const menuTabs=\[([\s\S]*?)\];/)?.[1]||"";
 const sidebar=html.match(/<nav class="ops-side-nav"[^>]*>([\s\S]*?)<\/nav>/)?.[1]||"";
 for(const t of ["open-food-recipes","open-recipes","open-drinks-packages","open-recipe-book","open-basic-menu","open-menu-studio"])
  assert.ok(tabs.includes('["'+t+'",'),"Menu selector missing "+t);
 for(const t of ["open-menu-studio","open-basic-menu","open-stock","open-ops-routing"])
  assert.doesNotMatch(sidebar,new RegExp('data-ops-target="'+t+'"'));
 assert.match(app,/\.filter\(\(\[id\]\)=>availableTab\(id\)\)/);
 assert.match(app,/active==="ops-basic-menu-workspace"\)\{showWorkspaceTabs\("menu","open-basic-menu"\)/);
 assert.match(app,/active==="menu-workspace"\)\{showWorkspaceTabs\("menu","open-menu-studio"\)/);
 assert.match(dashboard,/module==="menu"\)return \$\("open-menu-studio"\)\?\.hidden===false/);
 assert.match(app,/basicMenuAccess\(profile,can,location\.origin\)/);
 assert.match(app,/recipeWorkspaceView="food"/);
 assert.match(app,/recipeWorkspaceView="drinks"/);
 assert.match(dashboard,/module==="menuGroup"/);
 assert.match(dashboard,/module==="purchaseGroup"/);
 assert.match(html,/id="recipe-tab-food"/);
 assert.match(html,/id="recipe-tab-drinks"/);
});

test("Sidebar presents seven primary areas and keeps operational shortcuts in workspaces",()=>{
 const nav=html.match(/<nav class="ops-side-nav"[^>]*>([\s\S]*?)<\/nav>/)?.[1]||"";
 const groups=[...nav.matchAll(/<div class="ops-nav-group">([\s\S]*?)<\/div>/g)].map(m=>m[1]);
 const primary=groups.map(g=>g.match(/<summary>([^<]+)<\/summary>/)?.[1]||
  ({dashboard:"Home",finance:"Finance",reports:"Reports"}[g.match(/data-ops-module="([^"]+)"/)?.[1]]));
 assert.deepEqual(primary,["Home","Events","Menus","Operations","Finance","Reports","Settings"]);
 assert.doesNotMatch(nav,/data-ops-target="(?:open-menu-studio|open-basic-menu|open-stock|open-ops-routing)"/);
 assert.match(read("operations-workspaces.mjs"),/warehouse-dispatch/);
 assert.match(read("sales-hub.mjs"),/Sales destinations live in the Sales workspace/);
});
