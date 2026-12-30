import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {visibleNavigationAreas,searchWorkspaceRows,workspaceHeading} from "../public/operations-dashboard.mjs";
const read=name=>readFileSync(new URL("../public/"+name,import.meta.url),"utf8");
const html=read("index.html"),css=read("operations-theme.css"),dashboard=read("operations-dashboard.mjs"),app=read("app.mjs");

test("the dashboard has direct actions instead of repeated module cards",()=>{
 assert.doesNotMatch(html,/class="ops-module-grid"/);
 for(const id of ["ops-new-drinks","ops-new-event","ops-search-dialog","ops-more-dialog","ops-mobile-nav"])assert.match(html,new RegExp('id="'+id+'"'));
 assert.match(html,/data-ops-target="po-history-open" data-ops-module="history"/);
 assert.ok(html.indexOf('id="ops-upcoming-events"')<html.indexOf('id="ops-event-progress"'));
 assert.match(html,/<details id="ops-event-progress"/);
 assert.match(html,/data-ops-module="newDrinks" hidden/);
 assert.match(html,/data-ops-module="newEvent" hidden/);
 assert.match(dashboard,/module==="newDrinks"\)return !profile\.planningOnly&&can\(profile,"orders","add"\)/);
 assert.match(dashboard,/module==="newEvent"\)return can\(profile,"planning","add"\)/);
 assert.match(app,/newDrinks:\(\)=>\{\$\("po-start-new"\)\.click\(\)/);
 assert.match(app,/planningUI\?\.startEvent\(\)/);
});
test("mobile navigation uses permitted areas and keeps the More dialog",()=>{
 const admin=["dashboard","planning","event","staffing","staffProfiles","venues","purchaseGroup","stock","suppliers","products","kitchen","menu","menuGroup","finance","reports","admin"];
 assert.deepEqual(visibleNavigationAreas(admin).map(([key])=>key),["home","events","menus","operations","finance","reports","settings"]);
 assert.deepEqual(visibleNavigationAreas(["dashboard","kitchen"]).map(([key])=>key),["home","operations"]);
 assert.deepEqual(visibleNavigationAreas(["dashboard","dashboard"]).map(([key])=>key),["home"]);
 assert.match(css,/#ops-more-dialog\{position:fixed;inset:auto 0 0/);
 assert.match(dashboard,/visible=navButtons\(\)\.filter\(b=>!b\.closest\("\[hidden\]"\)\)/);
});
test("workspace search matches multiple keywords in any order without returning unrelated rows",()=>{
 const rows=[{title:"Patel Wedding",search:"Patel Wedding EVT-026 North Mymms"},{title:"DRK-026",search:"DRK-026 Patel North Mymms"},{title:"Mocktail",search:"Mango Mule Mocktail ginger beer"}];
 assert.deepEqual(searchWorkspaceRows(rows,"Mymms Patel"),rows.slice(0,2));
 assert.deepEqual(searchWorkspaceRows(rows,"GINGER mango"),rows.slice(2));
 for(const term of ["","a","unmatched","<script>"])assert.deepEqual(searchWorkspaceRows(rows,term),[]);
 assert.match(dashboard,/if\(accessible\("history"\)\)jobs\.push/);
 assert.match(dashboard,/if\(accessible\("recipeBook"\)\)jobs\.push/);
 assert.match(dashboard,/ticket===searchEpoch&&profile===current/);
 assert.match(dashboard,/older Drinks POs|Older Drinks POs/);
 assert.match(dashboard,/e\.ctrlKey\|\|e\.metaKey/);
});
test("shared module names, SVG icons and keyboard and motion rules are present",()=>{
 assert.equal(workspaceHeading("planning").title,"Event Planning");
 assert.equal(workspaceHeading("staffing").title,"Staffing");
 assert.equal(workspaceHeading("kitchen").title,"Kitchen Dept");
 assert.match(html,/<svg class="ops-icon" aria-hidden="true"/);
 assert.match(read("style.css"),/prefers-reduced-motion:reduce/);
 assert.match(read("style.css"),/:focus-visible/);
 assert.match(html,/id="ops-search-open".*aria-haspopup="dialog"/);
});

test("Every workspace belongs to one of the seven navigation areas",async()=>{
 const {navigationAreas,navigationAreaFor}=await import("../public/operations-dashboard.mjs");
 assert.deepEqual(navigationAreas.map(([,label])=>label),["Home","Events","Menus","Operations","Finance","Reports","Settings"]);
 for(const [module,area] of Object.entries({tasks:"home",proposals:"events",tastings:"events",event:"events",menu:"menus",recipeBook:"menus",stock:"operations",kitchen:"operations",purchaseGroup:"operations",finance:"finance",reports:"reports",routing:"settings",admin:"settings"}))
  assert.equal(navigationAreaFor(module),area,module);
 assert.equal(navigationAreaFor("unknown"),"");
});

test("Home cards and date ranges use the selected period",async()=>{
 const {inHomePeriod,homeCards}=await import("../public/operations-dashboard.mjs");
 const bounds=["2026-12-30","2026-12-28","2027-01-03","2027-01-28"];
 assert.equal(inHomePeriod("2026-12-28","week",...bounds),true);
 assert.equal(inHomePeriod("2027-01-04","week",...bounds),false);
 assert.equal(inHomePeriod("2027-01-28","30",...bounds),true);
 assert.equal(inHomePeriod("2026-12-29","30",...bounds),false);
 assert.equal(inHomePeriod("","all",...bounds),false);
 for(const [key] of homeCards)assert.match(html,new RegExp('data-home-card="'+key+'"'));
 assert.match(dashboard,/raga\.home\.cards\.v1\./);
});
