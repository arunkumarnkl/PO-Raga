import test from "node:test";
import assert from "node:assert/strict";
import {resolveCclgOffer,supplierOfferKey,cclgMatchCandidates,uniqueCclgSku} from "../review22-cclg-identity.mjs";
const masters=[{sku:"existing-plate",name:"Dinner Plate",calculationCode:"C103"},{sku:"unique-1",name:"Exclusive Bowl",exclusiveSupplierId:"a"},{sku:"legacy-1",name:"Teaspoon",calculationCode:"C117s"},{sku:"legacy-2",name:"Teaspoon",calculationCode:"C117S"}];
test("common product shares master SKU while offers stay supplier scoped",()=>{
 const a=resolveCclgOffer({supplierId:"a",offerId:"1",masterSku:"existing-plate",supplierCode:"P01"},masters);
 const b=resolveCclgOffer({supplierId:"b",offerId:"1",masterSku:"existing-plate",supplierCode:"P01",variety:"Gold"},masters);
 assert.equal(a.masterSku,b.masterSku);assert.notEqual(a.offerKey,b.offerKey);assert.equal(b.calculationCode,"C103");assert.equal(b.variety,"Gold");
});
test("exclusive supplier product is protected",()=>{assert.throws(()=>resolveCclgOffer({supplierId:"b",offerId:"1",masterSku:"unique-1"},masters));assert.equal(resolveCclgOffer({supplierId:"a",offerId:"1",masterSku:"unique-1"},masters).masterSku,"unique-1");});
test("name suggestions do not merge ambiguous legacy codes",()=>{assert.deepEqual(cclgMatchCandidates(" teaspoon ",masters),["legacy-1","legacy-2"]);assert.equal(resolveCclgOffer({supplierId:"a",offerId:"2",masterSku:"legacy-2"},masters).calculationCode,"C117S");assert.throws(()=>resolveCclgOffer({supplierId:"a",offerId:"3",masterSku:"unknown"},masters));});
test("new unique SKU collision protection and stable offer identity",()=>{assert.equal(uniqueCclgSku("abc",[]),"CCLG-U-abc");assert.throws(()=>uniqueCclgSku("abc",["cclg-u-abc"]));assert.notEqual(supplierOfferKey("a:b","c"),supplierOfferKey("a","b:c"));});
