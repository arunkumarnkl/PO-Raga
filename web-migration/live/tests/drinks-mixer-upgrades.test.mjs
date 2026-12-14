import test from "node:test";
import assert from "node:assert/strict";
import {normalizePackageMaster,normalizeMixerUpgrades,mixerUpgradeIncrement,packageProjection,buildApprovedPackagePlan} from "../public/drinks-package-master.mjs";

const products=[{id:"product:1",label:"Regular A",category:"Mixers"},{id:"product:2",label:"Regular B",category:"Mixers"}];
const groups=[{id:"mixers",name:"Mixers",kind:"product",fixed:true,limit:null,formula:{method:"existing-po",servingsPerGuest:null},choices:products.map(x=>({label:x.label,ref:x.id}))}];
const canned={format:"Canned",priceBasis:"per-guest",incrementPence:150,mappings:[{groupId:"mixers",label:"Regular A",ref:"product:3"},{groupId:"mixers",label:"Regular B",ref:"product:4"}]};
const glass={format:"Glass Btl",priceBasis:"fixed",incrementPence:45000,mappings:[{groupId:"mixers",label:"Regular A",ref:"product:5"},{groupId:"mixers",label:"Regular B",ref:"product:6"}]};
const pkg={id:"gold",name:"Gold",type:"alcohol",enabled:true,price:10,duration:0,minGuests:0,included:[],notes:"",mealAddOn:0,tableWineAddOn:0,groups,mixerUpgrades:[canned,glass]};

test("Premium mixer configuration persists as a distinct incremental charge",()=>{
 const [saved]=normalizePackageMaster([pkg]);
 assert.deepEqual(saved.mixerUpgrades,[canned,glass]);
 assert.equal(saved.price,10);
 assert.equal(mixerUpgradeIncrement(saved,"Regular",250),0);
 assert.equal(mixerUpgradeIncrement(saved,"Canned",250),37500);
 assert.equal(mixerUpgradeIncrement(saved,"Glass Btl",250),45000);
 assert.equal(mixerUpgradeIncrement(saved,"Glass Btl",100),45000);
 assert.throws(()=>mixerUpgradeIncrement(saved,"Unknown",100),/MIXER_FORMAT_NOT_CONFIGURED/);
 assert.throws(()=>mixerUpgradeIncrement(saved,"Canned",-1),/INVALID_MIXER_UPGRADE_PAX/);
});
test("Incomplete, duplicate, free or self-referencing replacements are rejected",()=>{
 const bad=(x)=>normalizeMixerUpgrades([x],groups);
 assert.throws(()=>bad({...canned,incrementPence:0}),/INVALID_MIXER_UPGRADE/);
 assert.throws(()=>bad({...canned,mappings:canned.mappings.slice(0,1)}),/INVALID_MIXER_UPGRADE/);
 assert.throws(()=>bad({...canned,mappings:[canned.mappings[0],{...canned.mappings[1],ref:"product:3"}]}),/DUPLICATE_MIXER_FORMAT_PRODUCT/);
 assert.throws(()=>bad({...canned,mappings:[{...canned.mappings[0],ref:"product:1"},canned.mappings[1]]}),/INVALID_MIXER_FORMAT_MAPPING/);
 assert.throws(()=>normalizeMixerUpgrades([canned,canned],groups),/DUPLICATE_PACKAGE_ENTRY/);
 assert.throws(()=>normalizePackageMaster([{...pkg,type:"soft"}]),/INVALID_MIXER_UPGRADES/);
});
test("Pending integration does not expose internal mappings or substitute regular procurement products",()=>{
 const packages=normalizePackageMaster([pkg]);
 assert.equal(Object.hasOwn(packageProjection(packages)[0],"mixerUpgrades"),false);
 const selection={alcohol:{packageId:pkg.id,selected:{}},soft:[],special:[]};
 const plan=buildApprovedPackagePlan(selection,packages,[{name:"Reception",pax:100},{name:"Dinner",pax:250}],{products,recipes:[],requests:[]});
 assert.deepEqual(plan.items.map(i=>i.ref),["product:1","product:2"]);
 assert.equal(plan.scopes.length,1);
 assert.equal(plan.missing.length,0);
});
