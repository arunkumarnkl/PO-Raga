import test from "node:test";
import assert from "node:assert/strict";
import {productMasterType,masterLocationColumns} from "../public/products-ui.mjs";
import {productLocationColumns} from "../warehouse-items.mjs";
test("Product master views classify known categories without guessing ambiguous records",()=>{
 for(const [category,type] of [["SoftDrinks Plastic Big","soft"],["Juices","soft"],["Beers","alcohol"],["Gin","alcohol"],["Glasses","cclg"],["Ice","cclg"],["Unknown","review"]])assert.equal(productMasterType({category}),type);
 assert.equal(productMasterType({category:"Beers",item:"Alcohol-free beer"}),"review");
});
test("Supplier columns respect routing and use configured supplier categories and preserve review visibility",()=>{
 const cols=productLocationColumns([["id","vendor_name","planning_types"],[1,"Champers","DRINKS"],[2,"Timesavers","DRINKS"],[3,"Capital H","CCLG"],[4,"Windsor","CCLG"],[5,"DJ","ENTERTAINMENT"],[6,"Multi","DRINKS|LINEN"]]);
 const names=type=>masterLocationColumns(cols,type).map(c=>c.name);
 assert.deepEqual(names("soft"),["Warehouse","Champers","Multi","Timesavers"]);
 assert.deepEqual(names("alcohol"),["Warehouse","Warehouse-ALC","Champers","Multi","Timesavers"]);
 assert.deepEqual(names("cclg"),["Warehouse","Capital H","Multi","Windsor"]);
 assert.ok(names("review").includes("DJ"));
 const unknown=productLocationColumns([["id","vendor_name","planning_types"],[7,"Unclassified supplier",""]]);
 for(const type of ["soft","alcohol","cclg","review"])assert.ok(masterLocationColumns(unknown,type).some(c=>c.key==="vendor:7"));
 assert.ok(!masterLocationColumns(unknown,"soft").some(c=>c.key==="warehouse-alc"));
});

import {groupProductVariants,productVariantGroup} from "../public/products-ui.mjs";
test("Exact-name variants stay adjacent, sorted by pack size, without rewriting identity",()=>{
 const rows=[{p:{id:"17",item:"Coke",category:"Soft Drinks", "Bottle Size":1500}},{p:{id:"9",item:"Coke Zero",category:"Soft Drinks","Bottle Size":330}},{p:{id:"8",item:" coke ",category:"Soft Drinks","Bottle Size":330}}];
 const before=structuredClone(rows),grouped=groupProductVariants(rows);
 assert.deepEqual(grouped.map(r=>r.p.id),["8","17","9"]);
 assert.equal(productVariantGroup(rows[0].p),productVariantGroup(rows[2].p));
 assert.notEqual(productVariantGroup(rows[0].p),productVariantGroup(rows[1].p));
 assert.deepEqual(rows,before);
});
