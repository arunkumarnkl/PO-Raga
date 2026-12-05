import test from "node:test";
import assert from "node:assert/strict";
import {supplierCategories,validSupplierCategories,categorySuppliers,vendorProfileCategories} from "../public/supplier-profiles.mjs";
test("supplier profiles inherit configured PO routing without changing it",()=>{
 assert.deepEqual(vendorProfileCategories({id:1,vendor_name:"Hire Co",planning_types:"CCLG|LINEN"}),["CCLG","Linen"]);
 assert.deepEqual(vendorProfileCategories({id:2,vendor_name:"Wine Co",category:"wine"}),["Drinks"]);
 assert.deepEqual(vendorProfileCategories({id:3,vendor_name:"Wine Co",planning_types:"-"}),[]);
 assert.deepEqual(vendorProfileCategories({id:4,vendor_name:"Hire Co"},[{id:"vendor-4",types:["FURNITURE"]}]),["Furniture"]);
});
test("multi-category suppliers keep one ID and filter by exact event category",()=>{
 const directory=[{id:"vendor-1",categories:supplierCategories("Decor|Florist",["CCLG"])},{id:"vendor-2",categories:["Drinks"]},{id:"vendor-3",categories:[]},{id:"agency-1",categories:["Staffing"]}];
 for(const category of ["Decor","Florist","CCLG"])assert.deepEqual(categorySuppliers(directory,category).map(x=>x.id),["vendor-1"]);
 assert.deepEqual(categorySuppliers(directory,"Drinks").map(x=>x.id),["vendor-2"]);
 assert.deepEqual(categorySuppliers(directory,"Staffing").map(x=>x.id),["agency-1"]);
 assert.deepEqual(categorySuppliers(directory,"Other"),[]);
});
test("category values reject unknown, duplicate and staffing vendor entries",()=>{
 assert.equal(validSupplierCategories("DJ|Decor|Food"),true);
 assert.equal(validSupplierCategories(""),true);
 for(const bad of ["Unknown","DJ|DJ","Staffing"])assert.equal(validSupplierCategories(bad),false);
});
