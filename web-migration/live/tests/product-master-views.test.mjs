import test from "node:test";
import assert from "node:assert/strict";
import {productMasterType,masterLocationColumns} from "../public/products-ui.mjs";
import {productLocationColumns} from "../warehouse-items.mjs";
test("Product master views classify known categories without guessing ambiguous records",()=>{
 for(const [category,type] of [["SoftDrinks Plastic Big","soft"],["Juices","soft"],["Beers","alcohol"],["Gin","alcohol"],["Glasses","cclg"],["Ice","cclg"],["Unknown","review"]])assert.equal(productMasterType({category}),type);
 assert.equal(productMasterType({category:"Beers",item:"Alcohol-free beer"}),"review");
});
test("Supplier columns respect routing and preserve named defaults and review visibility",()=>{
 const cols=productLocationColumns([["id","vendor_name","planning_types"],[1,"Champers","DRINKS"],[2,"Timesavers",""],[3,"Capital H","CCLG"],[4,"Windsor",""],[5,"DJ","ENTERTAINMENT"],[6,"Multi","DRINKS|LINEN"]]);
 const names=type=>masterLocationColumns(cols,type).map(c=>c.name);
 assert.deepEqual(names("soft"),["Warehouse","Champers","Multi","Timesavers"]);
 assert.deepEqual(names("alcohol"),["Warehouse","Warehouse-ALC","Champers","Multi","Timesavers"]);
 assert.deepEqual(names("cclg"),["Warehouse","Capital H","Multi","Windsor"]);
 assert.ok(names("review").includes("DJ"));
});
