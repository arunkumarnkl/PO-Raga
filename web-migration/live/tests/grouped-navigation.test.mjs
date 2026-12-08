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
 for(const [target,count] of [["open-purchase-group",1],["open-staffing",1],["open-menu-group",1],["open-menu-studio",1],["open-event-print-studio",0],["open-basic-menu",0]]){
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
 for(const t of ["open-po","open-cclg","open-linen","open-furniture","open-ice","po-history-open"])
  assert.ok(app.includes('["'+t+'",'),"PO group missing "+t);
 assert.ok(app.includes('["open-staffing"')===false,"Staffing remains one page rather than a duplicate menu");
 assert.match(ui,/resume\(\)/);
 assert.match(ui,/po-start-new/);
 assert.match(css,/ops-workspace-tabs\[hidden\]/);
});

test("Menu Card contains catalogue tabs only; Menu Studio is independent and Basic creation belongs to Event Sheet",()=>{
 const tabs=app.match(/const menuTabs=\[([\s\S]*?)\];/)?.[1]||"";
 for(const t of ["open-food-recipes","open-recipes","open-drinks-packages"])
  assert.ok(tabs.includes('["'+t+'",'),"Recipe Book group missing "+t);
 assert.doesNotMatch(tabs,/"open-menu-studio"/);
 assert.doesNotMatch(tabs,/"open-event-print-studio"/);
 assert.match(app,/active==="ops-basic-menu-workspace"\)\{showWorkspaceTabs\(null\);dashboard.highlight\("event","Basic Menu · Menu creation"\)/);
 assert.match(html,/data-ops-target="open-menu-studio" data-ops-module="menu"/);
 assert.match(dashboard,/module==="menu"\)return \$\("open-menu-studio"\)\?\.hidden===false/);
 assert.match(app,/basicMenuAccess\(profile,can,location\.origin\)/);
 assert.match(app,/side\.hidden=\$\("open-menu-studio"\)\.hidden/);
 assert.match(app,/showTool\("menu-workspace"\);\$\("ops-menu-design-workspace"\)\.hidden=!\(linkedMenuAccess\(signedIn,can,location\.origin\)\|\|basicMenuAccess\(signedIn,can,location\.origin\)\);menuArchive\.open\(\)/);
 assert.match(app,/recipeWorkspaceView="food"/);
 assert.match(app,/recipeWorkspaceView="drinks"/);
 assert.match(dashboard,/module==="menuGroup"/);
 assert.match(dashboard,/module==="purchaseGroup"/);
 assert.match(html,/id="recipe-tab-food"/);
 assert.match(html,/id="recipe-tab-drinks"/);
});
