import test from "node:test";
import assert from "node:assert/strict";
import {previewMixerUpgrade} from "../drinks-mixer-commercial.mjs";
import {normalizePackageMaster,packageProjection} from "../public/drinks-package-master.mjs";

const products=[{id:"product:1",label:"Regular A",category:"Mixers"},{id:"product:2",label:"Regular B",category:"Mixers"},{id:"product:3",label:"Canned A",category:"Mixers"},{id:"product:4",label:"Canned B",category:"Mixers"},{id:"product:5",label:"Glass A",category:"Mixers"},{id:"product:6",label:"Glass B",category:"Mixers"}];
const groups=[{id:"mixers",name:"Mixers",kind:"product",fixed:true,limit:null,formula:{method:"existing-po",servingsPerGuest:null},choices:products.slice(0,2).map(x=>({label:x.label,ref:x.id}))}];
const mappings=refs=>groups[0].choices.map((c,i)=>({groupId:"mixers",label:c.label,ref:refs[i]}));
const pkg={id:"gold",name:"Gold",type:"alcohol",enabled:true,price:10,duration:0,minGuests:0,included:[],notes:"",mealAddOn:0,tableWineAddOn:0,groups,mixerUpgrades:[{format:"Canned",priceBasis:"per-guest",incrementPence:150,mappings:mappings(["product:3","product:4"])},{format:"Glass Btl",priceBasis:"fixed",incrementPence:45000,mappings:mappings(["product:5","product:6"])}]};
const input={selection:{alcohol:{packageId:"gold"}},packages:normalizePackageMaster([pkg]),sessions:[{name:"Lunch",pax:500},{name:"Reception",pax:150},{name:"Dinner",pax:250}],products,format:"Canned",vatBasis:"exclusive",vatBasisPoints:2000};
test("Premium mixer quote uses one shared alcohol scope and the configured incremental charge",()=>{
 const q=previewMixerUpgrade(input);
 assert.equal(q.pax,250);
 assert.equal(q.billableUnits,250);
 assert.equal(q.netPence,37500);
 assert.equal(q.vatPence,7500);
 assert.equal(q.grossPence,45000);
 assert.equal(q.approvalRequired,true);
 assert.equal(q.previewOnly,true);
 assert.deepEqual(q.sessions.map(x=>x.name),["Reception","Dinner"]);
 assert.deepEqual(q.replacements.map(x=>x.premiumRef),["product:3","product:4"]);
 assert.equal(input.packages[0].price,10);
 const fixed=previewMixerUpgrade({...input,format:"Glass Btl",vatBasis:"inclusive"});
 assert.equal(fixed.billableUnits,1);
 assert.equal(fixed.netPence,37500);
 assert.equal(fixed.vatPence,7500);
 assert.equal(fixed.grossPence,45000);
 const regular=previewMixerUpgrade({...input,format:"Regular"});
 assert.equal(regular.grossPence,0);assert.equal(regular.approvalRequired,false);
});
test("Missing catalogue mappings, invalid event context and unconfigured formats are rejected",()=>{
 assert.throws(()=>previewMixerUpgrade({...input,products:products.filter(x=>x.id!=="product:3")}),/INVALID_MIXER_FORMAT_PRODUCT_REFERENCE/);
 assert.throws(()=>previewMixerUpgrade({...input,products:products.filter(x=>x.id!=="product:1")}),/REGULAR_MIXER_MAPPING_REVIEW_REQUIRED/);
 assert.throws(()=>previewMixerUpgrade({...input,selection:{}}),/ALCOHOL_PACKAGE_REQUIRED/);
 assert.throws(()=>previewMixerUpgrade({...input,sessions:[{name:"Lunch",pax:100}]}),/INVALID_MIXER_UPGRADE_PAX/);
 assert.throws(()=>previewMixerUpgrade({...input,vatBasisPoints:1000}),/INVALID_DRINKS_VAT/);
 assert.throws(()=>previewMixerUpgrade({...input,packages:[{...pkg,mixerUpgrades:[]}]}),/MIXER_FORMAT_NOT_CONFIGURED/);
});
test("Only authorised package editor projection exposes configured premium format names",()=>{
 assert.equal(Object.hasOwn(packageProjection(input.packages)[0],"mixerFormats"),false);
 const p=packageProjection(input.packages,true)[0];
 assert.deepEqual(p.mixerFormats,["Canned","Glass Btl"]);
 assert.equal(Object.hasOwn(p,"mixerUpgrades"),false);
});
