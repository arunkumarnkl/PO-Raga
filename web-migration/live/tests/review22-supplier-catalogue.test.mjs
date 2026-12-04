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

import {allCatalogueMasters,catalogueSupplier} from "../review22-supplier-catalogue.mjs";
test("All catalogue masters retain distinct identities and exclude cross-category SKU conflicts",()=>{
 const rows=[["id","sku","item","category","case size"],[1,"100001","Dinner plate","Crockery",12],[2,"100002","Water","Water",24],[3,"100003","Gin","Gin",6],[4,"100004","Review item","Unknown",1],[5,"100005","Duplicate","Gin",6],[6,"100005","Duplicate","Water",6]];
 const all=allCatalogueMasters(rows);
 assert.deepEqual(all.map(p=>[p.sku,p.masterType]),[["100001","cclg"],["100002","soft"],["100003","alcohol"]]);
 const drinks=catalogueSupplier({id:"1",vendor_name:"Example",planning_types:"DRINKS"}),equipment=catalogueSupplier({id:"2",vendor_name:"Hire",planning_types:"CCLG"});
 const soft={...input,masterSku:"100002",calculationCode:null,priceBasis:"purchase"};
 assert.equal(cleanSupplierOffer(soft,all,[drinks,equipment],"a").packSize,12);
 assert.throws(()=>cleanSupplierOffer({...soft,supplierId:"2"},all,[drinks,equipment],"a"),/SUPPLIER_SCOPE/);
 assert.throws(()=>cleanSupplierOffer({...soft,priceBasis:"hire"},all,[drinks,equipment],"a"),/INVALID_OFFER_STATUS/);
 assert.throws(()=>cleanSupplierOffer({...soft,calculationCode:"C103"},all,[drinks,equipment],"a"),/CALCULATION_MAPPING/);
});
