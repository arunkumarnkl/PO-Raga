import test from "node:test";
import assert from "node:assert/strict";
import {withServicePackages,packageDisplayName,packageCalculationMode,legacySoftPackage,packageProjection,legacyServicePackageId} from "../public/drinks-package-master.mjs";
import {eventBarSettings} from "../public/alcohol-staff-logistics.mjs";
import {reconcilePackageMeals} from "../po-engine.mjs";
import {splitStyle,splitCode} from "../sales-split.mjs";
import {readFileSync} from "node:fs";
test("Soft package labels and calculation mapping preserve legacy records",()=>{
 const original=[{id:"standard-soft",name:"Standard Soft",type:"soft",enabled:true,groups:[],barLogisticsSettings:{transportPence:12345}},{id:"silver-soft",name:"Silver Soft",type:"soft",enabled:true,groups:[]}];
 const packages=withServicePackages(original);
 assert.equal(original[1].name,"Silver Soft");
 assert.equal(packages.find(p=>p.id==="silver-soft").name,"Silver Soft Drinks Package");
 assert.deepEqual(packages.find(p=>p.id==="silver-soft").barLogisticsSettings,{transportPence:12345});
 for(const [id,name] of [["no-drinks","No Drinks"],["table-only","Table Drinks Package"],["silver-soft","Silver Soft Drinks Package"],["gold-soft","Gold Soft Drink Package"]]){
  assert.equal(packageDisplayName({id,name:"old"}),name);
  assert.equal((new Function("return ("+packageDisplayName.toString()+")"))()({id,name:"old"}),name);
 }
 assert.equal(packageCalculationMode("silver-soft"),"Full");
 assert.equal(legacyServicePackageId("Standard Soft Drink Package"),"silver-soft");
 assert.equal(legacySoftPackage("standard-soft"),true);
 const projected=packageProjectionForTest(packages);
 assert.equal(projected.find(p=>p.id==="standard-soft").legacyOnly,true);
 assert.equal(projected.find(p=>p.id==="silver-soft").legacyOnly,undefined);
});
import {packageProjection as packageProjectionForTest} from "../public/drinks-package-master.mjs";
test("Silver uses selected products without adding unrelated default drinks",()=>{
 const rows=[{id:"1",meal:"Lunch",baseUnits:12},{id:"2",meal:"Lunch",baseUnits:24}];
 const master={"1":{item:"Orange juice",category:"Juices"},"2":{item:"Apple juice",category:"Juices"}};
 const policy={scopes:[{packageId:"silver-soft",sessions:["Lunch"]}],items:[{kind:"product",ref:"product:1",label:"Orange juice",sessions:["Lunch"],formula:{method:"existing-po"}}]};
 assert.deepEqual(reconcilePackageMeals(policy,rows,master,{}).details,[rows[0]]);
});
test("Proposal review and editing expose grid and preview controls",()=>{
 assert.match(splitCode,/function proposalGridControls/);
 assert.match(splitCode,/function reviewLayout[\s\S]*?Hide live proposal/);
 assert.match(splitCode,/function splitEditor[\s\S]*?proposalGridControls\(\)/);
 assert.match(splitStyle,/savedLayout>header/);
 assert.match(splitStyle,/sales-pane-resize/);
 const sales=readFileSync(new URL("../sales-page.mjs",import.meta.url),"utf8");
 assert.match(sales,/raga-sales-package-grid/);
});
