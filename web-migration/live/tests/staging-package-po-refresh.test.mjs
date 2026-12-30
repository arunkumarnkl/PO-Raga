import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {hasPlanningPackage,eventPackageRows,packagePOPrefill,reconcilePackagePOSelection} from "../public/drinks-package-master.mjs";
const product=(id,groupId="beer")=>({kind:"product",ref:"product:"+id,groupId,label:"Product "+id,sessions:["Reception","Dinner"],formula:{method:"existing-po"}});
const recipe=(name,rate=1)=>({kind:"recipe",productName:name,label:name,sessions:["Reception","Dinner"],formula:{method:"servings-per-guest",servingsPerGuest:rate}});
const options={alcohol:["1","2","3"].map(id=>({id})),recipes:["Mocktail","Other"].map(name=>({name}))};
const sessions=[{name:"Reception",pax:120},{name:"Dinner",pax:200}];
test("approved per-guest recipe is prefilled for each real applicable meal, not only reception",()=>{
 const result=packagePOPrefill({items:[recipe("Mocktail",0.5)]},sessions,options);
 assert.deepEqual(result.drinks,[{name:"Mocktail",session:"Reception",servings:60},{name:"Mocktail",session:"Dinner",servings:100}]);
 assert.equal(packagePOPrefill({items:[recipe("Mocktail")]},[{name:"Dinner",pax:22}],options).drinks.length,1);
});
test("updated package removes previous auto alcohol, adds current products, updates proven recipe servings and preserves independent quantities",()=>{
 const previous={items:[product("1"),recipe("Mocktail",0.5)]},next={items:[product("2","wine-red"),recipe("Mocktail",1)]};
 const previousPrefill=packagePOPrefill(previous,sessions,options),prefill=packagePOPrefill(next,sessions,options);
 const result=reconcilePackagePOSelection({alcohol:[...previousPrefill.alcohol,{id:"3",service:"Bar",override:5}],drinks:[...previousPrefill.drinks,{name:"Other",session:"Dinner",servings:50}],previous,next,previousPrefill,prefill});
 assert.deepEqual(result.alcohol,[{id:"3",service:"Bar",override:5},{id:"2",service:"From Bar",override:null}]);
 assert.deepEqual(result.drinks,[{name:"Mocktail",session:"Reception",servings:120},{name:"Mocktail",session:"Dinner",servings:200},{name:"Other",session:"Dinner",servings:50}]);
 assert.deepEqual(result.warnings,[]);
});
test("manual and uncertain former selections are retained with explicit review warnings, not guessed",()=>{
 const previous={items:[product("1"),recipe("Mocktail")]},next={items:[]},prefill=packagePOPrefill(next,sessions,options);
 const alcohol=[{id:"1",service:"Bar",override:null}];
 const drinks=[{name:"Mocktail",session:"Dinner",servings:33}];
 const result=reconcilePackagePOSelection({alcohol,drinks,previous,next,previousPrefill:null,prefill,hasOverride:()=>true});
 assert.deepEqual(result.alcohol,alcohol);assert.deepEqual(result.drinks,drinks);assert.equal(result.warnings.length,2);
});
test("open PO refresh watches approved package updates and blocks stale draft saves without overwriting dirty or newer records",()=>{
 const ui=readFileSync(new URL("../public/po-ui.mjs",import.meta.url),"utf8"),picker=readFileSync(new URL("../public/drinks-package-ui.mjs",import.meta.url),"utf8");
 assert.match(ui,/fresh.order.revision!==savedDraft.revision/);
 assert.match(ui,/if\(!remoteChanged&&!dirty&&hasPlanningPackage\(fresh\)\)refreshPlanningDraft\(\)/);
 assert.match(ui,/Apply the latest Planning and package details or reopen the newer saved PO before saving/);
 assert.match(ui,/window.addEventListener\("focus",\(\)=>void checkLatestPlanningPackages\(\)\)/);
 assert.match(picker,/notifyPackageApproval\(\);if\(!active\(\)\)return false;/);
});

test("saved Planning packages refresh linked drafts without consuming private selections",()=>{
 const event={sessions:[{name:"Lunch",pax:100},{name:"Dinner",pax:120}],drinkPackages:{"Breakfast + Lunch":{base:"table-only"},Dinner:{base:"standard-soft"}}};
 const context={event,order:{status:"Draft"}};
 assert.equal(hasPlanningPackage(context),true);
 assert.deepEqual(eventPackageRows(event).map(x=>x.mode),["TableOnly","Full"]);
 assert.equal(hasPlanningPackage({...context,order:{status:"Sent"}}),false);
 assert.equal(hasPlanningPackage({...context,event:{...event,drinkPackages:null}}),false);
 assert.equal(hasPlanningPackage({...context,event:{...event,drinkPackages:{Dinner:{base:"unknown"}}}}),false);
 event.approvedDrinksPackages={scopes:[{packageId:"no-drinks",sessions:["Dinner"]}]};
 assert.deepEqual(eventPackageRows(event).map(x=>x.mode),["None","None"]);
});

test("Linked draft restoration establishes its approved event context before rendering meal-specific fields",()=>{
 const ui=readFileSync(new URL("../public/po-ui.mjs",import.meta.url),"utf8");
 const open=ui.slice(ui.indexOf("async function openDraft("),ui.indexOf("const archivePath="));
 assert.match(open,/if\(fromPlanning\)\{planningContext=\{\.\.\.context,apply:false\}/);
 assert.ok(open.indexOf("planningContext={...context,apply:false}")<open.indexOf("populateOptions()"));
 assert.match(ui,/openDraft\(context\.order,true,context\)/);
});
test("Eligible Planner sees the full custom package configurator directly, without the catalogue detour",()=>{
 const picker=readFileSync(new URL("../public/drinks-package-ui.mjs",import.meta.url),"utf8");
 const event=readFileSync(new URL("../public/operations-workspaces.mjs",import.meta.url),"utf8");
 assert.match(picker,/if\(saved\.eventCustomAlcohol\|\|saved\.eventCustomSoft\|\|event\.canConfigureCustomAlcohol\)\{/);
 assert.match(picker,/event\.canConfigureCustomAlcohol&&!locked&&!draft\.commercialWrite&&!draft\.shareWithClient&&!draft\.alcoholService/);
 assert.match(event,/Custom packages are configured in Bar & Drinks Service after creating the event/);
 assert.match(event,/requestedCustomType:state\.pendingCreateCustom/);
});
