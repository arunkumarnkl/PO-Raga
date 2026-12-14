import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {supplierActive,supplierPlanningTypes,supplierWithPlanningProfile} from "../public/supplier-record-groups.mjs";
import {productLocationColumns,poLocations} from "../warehouse-items.mjs";
import {masterLocationColumns,categoryLocationColumns} from "../public/products-ui.mjs";
import {priceSupplierOptions} from "../admin-studio.mjs";
import {eventSheetPrintDocument} from "../public/event-seating-ui.mjs";
const matrix=[["id","vendor_name","planning_types","category","status"],[25,"Timesaver","DRINKS","","active"],[26,"New vendor","","Beverages","active"],[27,"Review supplier","","","active"],[28,"Old vendor","DRINKS","","inactive"],[29,"Linen company","LINEN","","active"]];
const records=matrix.slice(1).map(row=>Object.fromEntries(matrix[0].map((k,i)=>[k,row[i]])));
test("Supplier metadata, not names, controls eligibility and unclassified records remain visible",()=>{
 assert.deepEqual(supplierPlanningTypes(records[0]),["DRINKS"]);
 assert.deepEqual(supplierPlanningTypes({...records[0],vendor_name:"Renamed supplier"}),["DRINKS"]);
 assert.deepEqual(supplierPlanningTypes(records[1]),["DRINKS"]);
 assert.deepEqual(supplierPlanningTypes(records[2]),[]);
 assert.equal(supplierActive(records[3]),false);
 const cols=productLocationColumns(matrix);
 const keys=masterLocationColumns(cols,"soft").map(x=>x.key);
 for(const key of ["vendor:25","vendor:26","vendor:27"])assert.ok(keys.includes(key),key);
 assert.ok(!keys.includes("vendor:28"));assert.ok(!keys.includes("vendor:29"));
 assert.ok(categoryLocationColumns(cols,"Water",[{category:"Water",item:"Still water"}]).some(x=>x.key==="vendor:25"));
 const prices=priceSupplierOptions(records);
 assert.ok(prices.some(x=>x.vendorId==="25"));assert.ok(prices.some(x=>x.vendorId==="26"));
 assert.ok(!prices.some(x=>["27","28","29"].includes(x.vendorId)));
});
test("Named supplier routing preserves IDs after rename and excludes inactive suppliers without inventing availability",()=>{
 const ingredients=[["id","item","category","Source","available_locations","Bottle Size","case size","unit"],[100,"Still water","Water","Supplier",'["vendor:25","vendor:28"]',1000,12,"ml"],[101,"Juice","Juice","Unit",'["warehouse"]',1000,6,"ml"]];
 const routes=poLocations(ingredients,records.map(v=>v.id===25?{...v,vendor_name:"Renamed supplier"}:v));
 assert.deepEqual(routes["100"].map(x=>[x.source,x.name]),[["vendor:25","Renamed supplier"]]);
 assert.deepEqual(routes["101"].map(x=>x.source),["Unit"]);
});
test("Package name belongs to overview; Bar prints item choices and instructions only",()=>{
 const e={id:"e",sessions:[{name:"Dinner",pax:100,hall:"Main hall"}]};
 const sheet={revision:1,status:"Draft",data:{hallSetup:[{session:"Dinner",hall:"Main hall",stage:"Main bar"}],approvedDrinksPackages:[{name:"Test Platinum",sessions:["Dinner"],items:[{group:"Wine",label:"Test Merlot"}]}]}};
 const h=eventSheetPrintDocument("planner",e,sheet),bar=h.slice(h.indexOf('data-bar-service-table'),h.indexOf('</table>',h.indexOf('data-bar-service-table')));
 assert.match(h,/<th>Drinks package<\/th>/);
 assert.match(h,/Test Platinum/);assert.match(bar,/<th>Selected drinks<\/th>/);assert.match(bar,/Test Merlot/);assert.match(bar,/Main bar/);assert.doesNotMatch(bar,/Test Platinum/);
 const ui=readFileSync(new URL("../public/drinks-package-ui.mjs",import.meta.url),"utf8");
 // The Event Details table retains the selector only; editing and commercial
 // actions now belong to the Drinks section, not the overview.
 assert.ok(ui.includes("control.hidden=true"));
 assert.ok(ui.includes("legacy.after(detailControl)"));
 assert.ok(ui.includes("host.closest('[data-doc-section=\"drinks\"]')"));
 assert.ok(ui.includes("drinksActions.append(actions)"));
 assert.ok(ui.includes("x.drinkSummary.textContent"));
 assert.ok(!ui.includes("overviewActions.append(actions)"));
 assert.ok(!ui.includes("x.detailSummary"));
 assert.ok(!ui.includes("x.detailView"));
});

test("Unclassified legacy supplier inherits only a unique matching saved planning profile",()=>{
 const v={id:1,vendor_name:"Timesaver"},profile={id:"vendor-1",name:"Timesaver",types:["DRINKS"]};
 const classified=supplierWithPlanningProfile(v,[profile]);
 assert.deepEqual(supplierPlanningTypes(classified),["DRINKS"]);
 assert.ok(priceSupplierOptions([classified]).some(x=>x.vendorId==="1"));
 assert.deepEqual(supplierPlanningTypes(supplierWithPlanningProfile({...v,vendor_name:"Renamed supplier"},[profile])),["DRINKS"]);
 assert.deepEqual(supplierPlanningTypes(supplierWithPlanningProfile({...v,planning_types:"LINEN"},[profile])),["LINEN"]);
 assert.deepEqual(supplierPlanningTypes(supplierWithPlanningProfile({...v,planning_types:"-"},[profile])),[]);
 assert.deepEqual(supplierPlanningTypes(supplierWithPlanningProfile(v,[profile,{...profile,types:["CCLG"]}])),[]);
 assert.deepEqual(supplierPlanningTypes(supplierWithPlanningProfile(v,[])),[]);
 assert.equal(v.planning_types,undefined);
});
