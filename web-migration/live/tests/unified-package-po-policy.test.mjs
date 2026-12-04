import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {reconcilePackageMeals} from "../po-engine.mjs";
const text=p=>readFileSync(new URL(p,import.meta.url),"utf8");
const master={"1":{item:"Selected orange juice",category:"Juices"},"2":{item:"Unselected apple juice",category:"Juices"},"3":{item:"Coca-Cola",category:"Soft Drinks"}};
const policy={scopes:[{packageId:"silver-soft",sessions:["Lunch","Reception"]}],items:[{kind:"product",ref:"product:1",label:"Selected orange juice",sessions:["Lunch","Reception"],formula:{method:"existing-po"}}]};
const rows=[{id:"1",meal:"Lunch",baseUnits:12},{id:"2",meal:"Lunch",baseUnits:24},{id:"2",meal:"Breakfast",baseUnits:24}];
test("Named package uses selected product formula and suppresses unrelated soft defaults only in its scope",()=>{
 const result=reconcilePackageMeals(policy,rows,master,{});
 assert.deepEqual(result.details,[rows[0],rows[2]]);
 assert.deepEqual(result.manual,[{iid:"1",session:"Reception"}]);
 assert.equal(result.issues.length,1);
 assert.deepEqual(reconcilePackageMeals(null,rows,master,{}).details,rows);
});
test("Explicit zero is a valid manual review and breakfast cola exclusions are retained",()=>{
 assert.equal(reconcilePackageMeals(policy,rows,master,{mealColumnOverrides:{"1":{Reception:0}}}).issues.length,0);
 const breakfast={scopes:[{packageId:"gold-soft",sessions:["Breakfast"]}],items:[{kind:"product",ref:"product:3",label:"Coca-Cola",sessions:["Breakfast"],formula:{method:"existing-po"}}]};
 const result=reconcilePackageMeals(breakfast,[{id:"3",meal:"Breakfast",baseUnits:12}],master,{});
 assert.deepEqual(result.details,[]);
 assert.deepEqual(result.manual,[]);
});
test("Calculation and saved snapshots use the server-owned package resolver",()=>{
 assert.match(text("../po-api.mjs"),/await resolvePOPackagePolicy\(env\.DB,body,input,session\)/);
 assert.match(text("../po-history.mjs"),/await resolvePOPackagePolicy\(env\.DB,input,plan,session\)/);
 const policy=text("../po-package-policy.mjs");
 assert.match(policy,/plannerOwnsEvent\(session,link\.event\)/);
 assert.match(policy,/link\.stamp!==body\.planningInputStamp/);
 assert.match(policy,/raw\.masterRevision!==master\.revision/);
 assert.match(policy,/if\(!approved&&body\.standalonePackageSelection\)/);
});

test("Combined alcohol package table juice belongs to dinner, not reception; genuine reception bar quantities remain editable",()=>{
 const p={scopes:[{type:"alcohol",packageId:"gold",sessions:["Reception","Dinner"]}],items:[
 {kind:"product",groupId:"table-juice",packageId:"gold",ref:"product:1",label:"Orange",sessions:["Reception","Dinner"],formula:{method:"existing-po"}},
 {kind:"product",groupId:"bar-juice",packageId:"gold",ref:"product:2",label:"Apple",sessions:["Reception"],formula:{method:"existing-po"}}
 ]};
 const dinner={id:"1",meal:"Dinner",baseUnits:10};
 const first=reconcilePackageMeals(p,[dinner],master,{});
 assert.deepEqual(first.details,[dinner]);
 assert.deepEqual(first.manual,[{iid:"2",session:"Reception"}]);
 assert.deepEqual(first.issues,["Apple / Reception: enter selected package quantity (purchase units)."]);
 assert.deepEqual(reconcilePackageMeals(p,[dinner],master,{mealColumnOverrides:{"2":{Reception:1}}}).issues,[]);
 const missing=reconcilePackageMeals({...p,items:[p.items[0]]},[],master,{});
 assert.deepEqual(missing.manual,[{iid:"1",session:"Dinner"}]);
 assert.equal(missing.issues.length,1);
});
