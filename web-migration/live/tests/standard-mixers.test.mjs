import test from "node:test";
import assert from "node:assert/strict";
import {withServicePackages,DEFAULT_PACKAGES,normalizePackageMaster,buildApprovedPackagePlan} from "../public/drinks-package-master.mjs";
import {softCardSections} from "../public/drinks-package-ui.mjs";
const id="standard-soft-mixers",packages=normalizePackageMaster(withServicePackages(structuredClone(DEFAULT_PACKAGES)));
const pkg=packages.find(x=>x.id===id);
const plan=overrides=>buildApprovedPackagePlan({soft:[{session:"Dinner",packageId:id,selected:{},...overrides}],alcohol:null,special:[]},packages,[{name:"Dinner",pax:120}],{});
test("Standard soft plus mixers has no recipe groups and retains Full PO calculation",()=>{
 assert.deepEqual(pkg.groups,[]);
 assert.equal(plan().scopes[0].calculationMode,"Full");
 assert.equal(plan().scopes[0].mixersRequired,true);
 assert.deepEqual(plan().items,[]);
 assert.throws(()=>plan({mixersRequired:false}),/MIXERS_REQUIRED/);
 assert.equal(withServicePackages(packages).filter(p=>p.id===id).length,1);
});
test("Standard soft plus mixers shows the mixer-inclusive menu",()=>{
 const items=[{name:"Mixers",value:"Tonic"}];
 const options={softPackageInclusions:{[id]:{Dinner:{true:items,false:[]}}}};
 assert.deepEqual(softCardSections(pkg,options).at(-1).items,items);
});
