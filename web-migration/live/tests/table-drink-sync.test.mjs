import test from "node:test";
import assert from "node:assert/strict";
import {tableDrinkSessions,packageTableDrinkRows,tableDrinksForSession,approvedPackageSummary} from "../public/drinks-package-master.mjs";
import {alcoholDemand} from "../po-engine.mjs";
const scope={packageId:"gold",name:"Gold",type:"alcohol",tableWine:true,sessions:["Reception","Dinner"]};
const items=[
 {packageId:"gold",groupId:"wine-red",group:"Red wine",label:"Merlot",sessions:scope.sessions},
 {packageId:"gold",groupId:"wine-white",group:"White wine",label:"Chardonnay",sessions:scope.sessions},
 {packageId:"gold",groupId:"table-juice",group:"Table juice",label:"Apple",sessions:scope.sessions},
 {packageId:"gold",groupId:"juice",group:"Fruit juices",label:"Orange",sessions:scope.sessions}
];
test("Shared Reception and Dinner table drinks are shown only at Dinner",()=>{
 assert.deepEqual(tableDrinkSessions(scope.sessions),["Dinner"]);
 const plans=approvedPackageSummary({scopes:[scope],items});
 assert.deepEqual(tableDrinksForSession(plans,"Reception"),[]);
 assert.deepEqual(tableDrinksForSession(plans,"Dinner").map(r=>r.label),["Merlot","Chardonnay","Apple"]);
 assert.deepEqual(packageTableDrinkRows({...scope,tableWine:false},items).map(r=>r.label),["Apple"]);
});
test("Table juice follows the selected meal; ordinary bar juice is excluded",()=>{
 const lunch={type:"soft",sessions:["Lunch"]};
 assert.deepEqual(packageTableDrinkRows(lunch,items.slice(2)).map(({session,label})=>[session,label]),[["Lunch","Apple"]]);
 assert.deepEqual(tableDrinkSessions(["Reception"]),["Reception"]);
});
test("Wine on tables uses meal guest count rather than shared alcohol guest count",()=>{
 const masters={"1":{item:"Merlot",category:"Red wine"},"2":{item:"Chardonnay",category:"White wine"}};
 const matrix=[
 {category:"Red wine",service:"On Table",ingredient_id:"1",bottles_per_guide_unit:1,"100":20,"200":40},
 {category:"White wine",service:"From Bar",ingredient_id:"2",bottles_per_guide_unit:1,"100":20,"200":40}
 ];
 const selected=[{id:"1",service:"On Table"},{id:"2",service:"From Bar"}];
 const result=alcoholDemand(selected,matrix,masters,200,[0.7,0.3],{session:"Dinner",guests:100});
 assert.equal(result.raw["1"],20);
 assert.equal(result.raw["2"],40);
 assert.equal(result.sessions["1"],"Dinner");
});
