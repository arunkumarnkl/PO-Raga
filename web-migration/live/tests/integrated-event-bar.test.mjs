import test from "node:test";
import assert from "node:assert/strict";
import {buildApprovedPackagePlan} from "../public/drinks-package-master.mjs";
import {hallSetupGroups,barServiceTable,groupedSetupPrint} from "../public/event-seating-ui.mjs";
import {mealDemand} from "../po-engine.mjs";
test("Mixer exclusion removes standalone package mixer mapping and preserves mocktail",()=>{
 const packages=[{id:"soft-test",name:"Soft",type:"soft",enabled:true,groups:[{id:"mixers",name:"Mixers",fixed:true,limit:null,kind:"product",choices:[{label:"Tonic",ref:"product:10"}],formula:{method:"existing-po"}},{id:"mocktails",name:"Mocktails",fixed:false,limit:1,kind:"recipe",choices:[{label:"Virgin",ref:"recipe:Virgin"}],formula:{method:"manual-review"}}]}];
 const selection={alcohol:null,soft:[{session:"Dinner",packageId:"soft-test",selected:{mocktails:["Virgin"]},mixersRequired:false}],special:[]};
 const plan=buildApprovedPackagePlan(selection,packages,[{name:"Dinner",pax:100}],{products:[{id:"product:10",label:"Tonic",category:"Mixers"}],recipes:[{id:"recipe:Virgin",label:"Virgin",category:"Mocktail"}],requests:[]});
 assert.equal(plan.scopes[0].mixersRequired,false);assert.deepEqual(plan.items.map(i=>i.label),["Virgin"]);assert.deepEqual(plan.missing,[]);
 const rule={rule_id:"tonic",meal:"Dinner",group:"Mixers",ingredient_id:"10",formula:"GST",quantity_basis:"individual"};
 assert.equal(mealDemand({rules:[rule],guests:{Dinner:100},mealPackages:{Dinner:"Full"},packagePolicy:plan},{10:{item:"Tonic",category:"Mixers","case size":24,unit:"Bottle"}}).details.length,0);
});
test("Shared Bar table has one primary selector per session and prints shared selections once",()=>{
 const sessions=[{name:"Reception",hall:"Foyer",pax:200},{name:"Dinner",hall:"Ballroom",pax:240}];
 const groups=hallSetupGroups(sessions,[{session:"Reception",hall:"Foyer",stage:"Welcome"}]);
 const table=barServiceTable(sessions,groups,{editable:true,packageCell:(x,m,p)=>p?"SELECT":"",instructionCell:x=>x.stage||""});
 assert.equal((table.match(/data-bar-package-session=/g)||[]).length,2);assert.match(table,/Foyer/);assert.match(table,/Ballroom/);
 const data={approvedDrinksPackages:[{name:"Gold",packageId:"gold",sessions:["Reception","Dinner"],items:[{group:"Beer",label:"Corona"}]}]};
 const output=groupedSetupPrint(sessions,data,{},true,false);assert.equal((output.match(/Corona/g)||[]).length,1);assert.doesNotMatch(output,/>Approved</);
});
