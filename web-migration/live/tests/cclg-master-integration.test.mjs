
import test from "node:test";
import assert from "node:assert/strict";
import {
 cclgMasterReady,mappedProductOptions,newCCLGProductIds,
 validateMappedDelivery
} from "../cclg-product-links.mjs";

test("New catalogue is inactive before master installation",()=>{
 assert.equal(cclgMasterReady({}),false);
 assert.deepEqual(mappedProductOptions({}),{});
});

test("All staged product identities are required",()=>{
 const products=Object.fromEntries(newCCLGProductIds.map(id=>[
  id,{id,item:"Test product",unit:"Each","case size":1}
 ]));
 assert.equal(cclgMasterReady(products),true);
 delete products[newCCLGProductIds[0]];
 assert.equal(cclgMasterReady(products),false);
});

const delivery={
 id:"G105",name:"Coupe Glass",qty:100,
 source:"Warehouse / Unit",pack:24,order:5
};

const product={
 id:"10084",name:"Coupe Glass",pack:24,
 requiresAvailability:true,
 requiresCrateConfirmation:false,
 locations:["Warehouse / Unit"]
};

test("Unknown glass crate sizes block finalisation",()=>{
 const options={G105:[{...product,requiresCrateConfirmation:true}]};
 assert.match(validateMappedDelivery(delivery,{sku:product.id},options),
  /Confirm glassware crate size/);
});

test("Unassigned product availability blocks finalisation",()=>{
 const options={G105:[{...product,locations:[]}]};
 assert.match(validateMappedDelivery(delivery,{sku:product.id},options),
  /Confirm product availability/);
});

test("Verified crate rounding and linked product are accepted",()=>{
 const options={G105:[product]};
 assert.equal(validateMappedDelivery(delivery,{sku:product.id},options),"");
 assert.match(validateMappedDelivery({...delivery,order:4},
  {sku:product.id},options),/crate rounding/);
 assert.match(validateMappedDelivery(delivery,{},options),/linked product variety/);
});

test("Venue-provided equipment needs no external crate order",()=>{
 assert.equal(validateMappedDelivery({...delivery,source:"Venue provided"},
  {},{G105:[]}),"");
});

test("Raga-Unit and historical warehouse aliases are equivalent for configured availability",()=>{
 const options={G105:[{...product,locations:["Warehouse-ALC"]}]};
 assert.equal(validateMappedDelivery(delivery,{sku:product.id},options),"");
 assert.equal(validateMappedDelivery({...delivery,source:"Raga-Unit"},{sku:product.id},options),"");
 assert.match(validateMappedDelivery({...delivery,source:"Unknown supplier"},{sku:product.id},options),/Confirm product availability/);
});
