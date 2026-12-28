import test from "node:test";import assert from "node:assert/strict";import {matchingProductValues} from "../matching-product-create.mjs";import {applyMasterPatch} from "../admin-studio.mjs";
const matrix=[["id","sku","item","category","Bottle Size","unit","case size","Yield","Source","unit_price","price_basis"],[50,"100001","Coke","Soft Drinks",330,"ml",24,1,"Supplier",2,"Pack"]];
const input={kind:"variant",parentSku:"100001",masterType:"soft",item:"Coke",category:"Soft Drinks",size:1500,unit:"ml",pack:6,yield:1};
test("Matching creates a distinct variant without copying prices or modifying old identities",()=>{
 const v=matchingProductValues(matrix,input);assert.equal(v.unit_price,0);assert.equal(v.available_locations,"[]");
 const result=applyMasterPatch("ingredients",matrix,"add",{values:v});const h=result.rows[0];assert.equal(result.rows[1][h.indexOf("sku")],"100001");assert.notEqual(String(result.after[h.indexOf("sku")]),"100001");assert.ok(result.after[h.indexOf("sku")]);assert.equal(result.after[h.indexOf("Bottle Size")],1500);
});
test("Reject duplicate variants, category mismatch and invalid parents",()=>{
 for(const x of [{size:330,pack:24},{masterType:"alcohol"},{parentSku:"missing"},{item:"Coke Zero"},{kind:"product"},{yield:0}])assert.throws(()=>matchingProductValues(matrix,{...input,...x}));
 assert.equal(matchingProductValues(matrix,{...input,kind:"product",item:"Coke Zero"}).item,"Coke Zero");
});
