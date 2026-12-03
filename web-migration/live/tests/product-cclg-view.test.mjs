
import test from "node:test";
import assert from "node:assert/strict";
import {isCCLGProduct} from "../public/products-ui.mjs";

test("CCLG catalogue includes all equipment categories",()=>{
 for(const category of [
  "Crockery","Cutlery","Glasses","Glass Ware",
  "Service Gears","Coffee/Tea","Linen","Furniture",
  "Ice","Unit List","Warehouse","Kitchen Equipment"
 ])
  assert.equal(isCCLGProduct({category}),true,category);
});

test("CCLG catalogue excludes drink ingredients",()=>{
 for(const category of [
  "Water","Juices","Beers","Gin","Garnish",
  "Coffee","Tea","Mixers-Plastic Btls"
 ])
  assert.equal(isCCLGProduct({category}),false,category);
});

test("CCLG view does not change product identity",()=>{
 const row={id:"205",sku:"180005",category:"Glasses",item:"SlimJim Glass"};
 const original=structuredClone(row);
 assert.equal(isCCLGProduct(row),true);
 assert.deepEqual(row,original);
});
