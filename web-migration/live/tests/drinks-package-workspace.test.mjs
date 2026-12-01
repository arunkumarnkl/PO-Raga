import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {
 catalogue,softPackageModes,softRulesVersion,softEntitlementFor,softOptions,selectionGroups,normalisePackageEntry,selectionProgress
} from "../public/drinks-package-rules.mjs";
const planning=readFileSync(new URL("../public/planning.mjs",import.meta.url),"utf8");
const app=readFileSync(new URL("../public/app.mjs",import.meta.url),"utf8");
const index=readFileSync(new URL("../public/index.html",import.meta.url),"utf8");
const server=readFileSync(new URL("../weekly-planning.mjs",import.meta.url),"utf8");
const embed=readFileSync(new URL("../scripts/embed-static.mjs",import.meta.url),"utf8");

test("Soft Drink packages remain separate from priced alcohol tiers",()=>{
 assert.deepEqual(softPackageModes.map(x=>x.id),["No drinks","Soft Drink Package","Table Drink Package"]);
 assert.deepEqual(catalogue.packages.map(x=>x.code),["GOLD","DIAMOND","PLATINUM"]);
 assert.equal(catalogue.packages[0].price_gbp_ex_vat_per_guest,16.99);
 const soft=selectionGroups("","Table Drink Package");
 assert.deepEqual(soft.map(x=>x.id),["water","juices"]);
 assert.equal(soft.every(x=>x.limit==null),true);
});

test("Confirmed Full Soft Drink Package includes unlimited bar and all table drinks",()=>{
 const full=softEntitlementFor("Soft Drink Package");
 assert.equal(full.barSoftDrinks,"unlimited");
 assert.equal(full.barChoiceLimit,null);
 assert.equal(full.tableJuices,true);
 assert.equal(full.stillWater,true);
 assert.equal(full.sparklingWater,true);
 assert.equal(full.poQuantityBasis,"existing_calculated_demand");
 assert.equal(softRulesVersion,"full-soft-unlimited-table-included-v1");
 assert.equal(softEntitlementFor("Table Drink Package").barSoftDrinks,"none");
 assert.equal(softEntitlementFor("Table Drink Package").tableJuices,true);
 assert.equal(softEntitlementFor("No drinks").tableJuices,false);
 assert.equal(softEntitlementFor("No drinks").stillWater,false);
 assert.equal(softEntitlementFor("No drinks").sparklingWater,false);
 const fullGroups=selectionGroups("","Soft Drink Package");
 assert.deepEqual(fullGroups.filter(g=>g.service==="bar").map(g=>g.id),["fizzy","mixers"]);
 assert.deepEqual(fullGroups.filter(g=>g.service==="table").map(g=>g.id),["water","juices"]);
 assert.equal(fullGroups.every(g=>g.limit===null),true,"Unlimited bar is not subject to a flavour-choice limit");
 assert.ok(softOptions.fizzy.includes("Fanta")&&softOptions.fizzy.includes("Sprite"));
 assert.ok(softOptions.juices.includes("Fruit juice (variety to confirm)"),"Previously saved draft flavours remain valid");
});

test("Full mode roundtrip keeps a legacy drink selection and its rule version",()=>{
 const entry=normalisePackageEntry({
  base:"Soft Drink Package",alcohol:false,
  selected:{fizzy:["Coke","Sprite","Fanta"],water:["Still water","Sparkling water"],juices:["Jug of juice on the table"]}
 });
 assert.equal(entry.base,"Soft Drink Package");
 assert.equal(entry.softRulesVersion,softRulesVersion);
 assert.equal(entry.selected.fizzy.length,3);
 assert.equal(entry.selected.water.length,2);
 assert.equal(entry.selected.juices.length,1);
 assert.throws(()=>normalisePackageEntry({base:"Table Drink Package",alcohol:false,selected:{fizzy:["Coke"]}}),/Invalid package choice group/);
});

test("Tier selections follow brochure count limits and available brands",()=>{
 const limits=tier=>Object.fromEntries(selectionGroups(tier,"No drinks").map(g=>[g.id,g.limit]));
 assert.deepEqual([limits("GOLD").beer,limits("DIAMOND").beer,limits("PLATINUM").beer],[1,2,2]);
 assert.deepEqual([limits("GOLD").spirits,limits("DIAMOND").spirits,limits("PLATINUM").spirits],[5,7,9]);
 assert.equal(limits("PLATINUM").wine_rose,1);
 assert.equal(limits("PLATINUM").shooters,1);
});

test("Manual event selections are saved as validated drafts, never auto-ordering",()=>{
 const entry=normalisePackageEntry({
  base:"Soft Drink Package",alcohol:true,tier:"GOLD",entryMode:"manual",
  selected:{fizzy:["Coke"],beer:["Corona"],spirits:["Jameson"]},
  cocktails:["Mojito"],mocktails:["Virgin Mojito"],notes:"Reception at main bar"
 });
 assert.equal(entry.entryMode,"manual");
 assert.equal(entry.catalogueVersion,"2026-v3-draft-1");
 assert.equal(entry.softRulesVersion,"full-soft-unlimited-table-included-v1");
 assert.equal(entry.selected.fizzy[0],"Coke");
 assert.equal(entry.selected.beer[0],"Corona");
 assert.equal(selectionProgress(entry).find(x=>x.id==="beer").count,1);
 assert.throws(()=>normalisePackageEntry({...entry,entryMode:"package"}),/not enabled/);
 assert.throws(()=>normalisePackageEntry({...entry,selected:{beer:["Corona","Budweiser"]}}),/Too many choices/);
 assert.throws(()=>normalisePackageEntry({...entry,selected:{beer:["Peroni"]}}),/not available/);
 assert.throws(()=>normalisePackageEntry({...entry,base:"Custom invented package"}),/Invalid soft drinks package/);
});

test("Legacy alcohol package flag persists without a named tier",()=>{
 const old=normalisePackageEntry({base:"Soft Drink Package",alcohol:true});
 assert.equal(old.alcohol,true);
 assert.equal(old.tier,"");
 assert.deepEqual(old.selected,{});
});

test("Dedicated navigation, event linkage and server validation are present",()=>{
 assert.match(index,/id="open-drinks-packages"/);
 assert.match(app,/openPlanningPanel\("Packages"\)/);
 assert.match(planning,/function drinksPackageWorkspace\(/);
 assert.match(planning,/function saveDrinksPackageDraft\(/);
 assert.match(planning,/tab==="Packages"\?drinksPackageWorkspace\(\)/);
 assert.match(planning,/case "event-packages"/);
 assert.match(planning,/Bar selection draft/);
 assert.match(server,/normalisePackageEntry\(v,packageSession\)/);
 assert.match(embed,/drinks-package-rules\.mjs/);
});
