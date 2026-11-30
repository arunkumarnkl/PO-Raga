import test from "node:test";
import assert from "node:assert/strict";
import {catalogueMasters,cleanSupplierOffer} from "../review22-supplier-catalogue.mjs";
const masters=[{sku:"100001",name:"Dinner plate"}],suppliers=[{id:"1",name:"Supplier A"},{id:"2",name:"Supplier B"}];
const input={masterSku:"100001",supplierId:"1",supplierName:"Dinner plate",supplierCode:"DP01",variety:"White",packSize:12,minimumQuantity:24,packPricePence:600,priceBasis:"hire",available:true,effectiveDate:"2026-11-30",calculationCode:"C103",confirmCalculationMapping:true};
test("multiple suppliers share an existing master SKU while offer codes remain scoped",()=>{
 const a=cleanSupplierOffer(input,masters,suppliers,"offer-a"),b=cleanSupplierOffer({...input,supplierId:"2",packSize:10,packPricePence:null},masters,suppliers,"offer-b");
 assert.equal(a.masterSku,b.masterSku);assert.notEqual(a.offerKey,b.offerKey);assert.equal(a.calculationCode,"C103");assert.equal(b.packPricePence,null);
});
test("unconfirmed mappings and unknown suppliers or products are rejected",()=>{
 for(const change of [{masterSku:"missing"},{supplierId:"missing"},{confirmCalculationMapping:false},{calculationCode:"c103"},{packSize:0},{packPricePence:-1}])assert.throws(()=>cleanSupplierOffer({...input,...change},masters,suppliers,"a"));
});
test("catalogue uses existing numeric product SKUs only",()=>{
 const data=[["id","sku","item","category","case size"],[1,"100001","Dinner plate","Crockery",12],[2,"100002","Wine glass","Glasses",6],[3,"100003","Water","Water",12],[4,"","Fork","Cutlery",1]];
 assert.deepEqual(catalogueMasters(data).map(p=>p.sku),["100001","100002"]);
});
