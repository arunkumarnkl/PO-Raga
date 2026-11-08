import test from "node:test";
import assert from "node:assert/strict";
import {IMPORTABLE_DATASETS,renderCatalog,getCatalog} from "../catalog.mjs";
const rows=[["category","ID No:","700","100"],["category","Names","Vodka","Lime Juice"],["Vodka","Example Cocktail",50,25]];
test("Recipe format follows original two-header matrix and never exposes prices",()=>{
 const cat=renderCatalog("recipes",rows,"Bartenders");
 assert.equal(cat.items.length,1);
 assert.equal(cat.items[0].name,"Example Cocktail");
 assert.deepEqual(cat.items[0].ingredients,[{id:"700",qty:50,name:"Vodka"},{id:"100",qty:25,name:"Lime Juice"}]);
 assert.equal(JSON.stringify(cat).includes("unit_price"),false);
});
test("Ingredient master preserves IDs, yield, case size and source in protected view",()=>{
 const input=[["id","item","Source","case size","Yield","unit_price"],[705,"Grey Goose","Majestics",1,700,25]];
 const cat=renderCatalog("ingredients",input,"Admin");assert.equal(cat.items[0].id,705);assert.equal(cat.items[0]["case size"],1);
 assert.equal(cat.items[0].Source,"Majestics");
});
test("Bartenders cannot request raw ingredients or supplier master; staff cannot view admin master",async()=>{
 const requests=[];
 const env={DB:{prepare(sql){return {bind(dataset){requests.push(dataset);return {first:async()=>({payload:JSON.stringify(rows),imported_at:"2026-11-08",row_count:1})};}};}}};
 const req=name=>new Request("https://example.com/api/catalog/"+name);
 const b={role:"Bartenders",must_reset:0},staff={role:"Standard user",must_reset:0};
 assert.equal((await getCatalog(req("ingredients"),env,b)).status,403);
 assert.equal((await getCatalog(req("vendor_data"),env,staff)).status,403);
 assert.equal(requests.length,0,"Rejected roles must not query the database");
 const view=await getCatalog(req("recipes"),env,b);assert.equal(view.status,200);
 const payload=await view.json();assert.equal(payload.items[0].name,"Example Cocktail");
 assert.equal((await getCatalog(req("unknown"),env,{role:"Admin",must_reset:0})).status,404);
});
test("Catalog database is an explicit allowlist, never accounts",()=>{
 assert.ok(IMPORTABLE_DATASETS.includes("ingredients"));
 assert.ok(!IMPORTABLE_DATASETS.includes("users"));
});
