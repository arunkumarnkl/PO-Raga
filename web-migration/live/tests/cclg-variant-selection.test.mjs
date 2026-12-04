import test from "node:test";
import assert from "node:assert/strict";
import {cclgVariantLabel,defaultCCLGVariant,cclgRouteAvailable} from "../public/cclg-variant-selection.mjs";
const forks=[{id:"gold",name:"Forks Main - Gold"},{id:"regular",name:"Forks Main - Regular"},{id:"silver",name:"Forks Main - Silver"}];
test("Regular is selected regardless of catalogue order",()=>{
 assert.equal(defaultCCLGVariant(forks,"Forks Main"),"regular");
 assert.equal(cclgVariantLabel(forks[0],"Forks Main"),"Gold");
});
test("Existing explicit SKU and previously chosen varieties are preserved",()=>{
 assert.equal(defaultCCLGVariant(forks,"Forks Main",{savedSku:"silver"}),"silver");
 assert.equal(defaultCCLGVariant(forks,"Forks Main",{savedVariety:"Gold"}),"gold");
 assert.equal(defaultCCLGVariant(forks,"Forks Main",{savedVariety:"Custom"}),"");
});
test("Do not silently substitute when no Regular or multiple Regular options exist",()=>{
 assert.equal(defaultCCLGVariant(forks.filter(p=>p.id!=="regular"),"Forks Main"),"");
 assert.equal(defaultCCLGVariant([...forks,{id:"other",name:"Forks Main - Regular"}],"Forks Main"),"");
 assert.equal(defaultCCLGVariant([{id:"one",name:"Special glass"}],"Glass",{allowSingle:false}),"");
});
test("Raga-Unit aliases match existing availability without inventing it",()=>{
 assert.equal(cclgRouteAvailable(["Warehouse-ALC"],"Raga-Unit"),true);
 assert.equal(cclgRouteAvailable(["Warehouse / Unit"],"Unit"),true);
 assert.equal(cclgRouteAvailable([],"Raga-Unit"),false);
 assert.equal(cclgRouteAvailable(["Capital H"],"Raga-Unit"),false);
});
