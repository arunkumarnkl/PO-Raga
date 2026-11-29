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
