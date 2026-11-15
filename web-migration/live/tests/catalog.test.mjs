import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {PHOTO_FIELDS,validPhotoData,fingerprint} from "../recipe-photos.mjs";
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

test("Recipe Book separates garnish and glassware, and matches distinct photos only for unchanged recipes",()=>{
 const dir=new URL("../../../database/",import.meta.url);
 const load=name=>JSON.parse(fs.readFileSync(new URL(name+".json",dir))).rows;
 const recipes=load("recipe"),masters=load("ingredients");
 const view=renderCatalog("recipes",recipes,"Bartenders",masters);
 const photographed=view.items.filter(r=>r.photo?.reference);
 assert.equal(photographed.length,4);
 assert.equal(new Set(photographed.map(r=>r.photo.path)).size,4);
 const rob=view.items.find(r=>r.name==="Rob Roy");
 assert.match(rob.glassware[0].name,/Martini Glass/i);
 assert.match(rob.garnish[0].name,/Cherry/i);
 assert.ok(!rob.ingredients.some(x=>x.id===rob.garnish[0].id));
 const copy=structuredClone(recipes);
 const row=copy.find(r=>r[1]==="Rob Roy"),pos=copy[0].findIndex(x=>String(x)==="552");
 row[pos]=55;
 assert.equal(renderCatalog("recipes",copy,"Bartenders",masters).items.find(r=>r.name==="Rob Roy").photo,undefined);
 const digest=fingerprint([...rob.ingredients,...rob.garnish,...rob.glassware]);
 const hidden=[PHOTO_FIELDS,["Rob Roy","","","hidden","","",digest]];
 assert.equal(renderCatalog("recipes",recipes,"Bartenders",masters,hidden).items.find(r=>r.name==="Rob Roy").photo,undefined);
 const photo="data:image/jpeg;base64,"+fs.readFileSync(new URL("../public/recipe-photos/rob-roy.jpg",import.meta.url)).toString("base64");
 assert.equal(validPhotoData(photo),true);
 assert.equal(validPhotoData("https://example.org/p.jpg"),false);
 assert.equal(validPhotoData("data:image/svg+xml;base64,PHN2Zz4="),false);
 const uploaded=[PHOTO_FIELDS,["Rob Roy",photo,"","upload","","",digest]];
 assert.deepEqual(renderCatalog("recipes",recipes,"Bartenders",masters,uploaded).items.find(r=>r.name==="Rob Roy").photo,{path:photo,credit:"",reference:false});
});

test("An image upload is Admin-only, CSRF-protected and checks the current recipe fingerprint",async()=>{
 const {adminStudioRoute}=await import("../admin-studio.mjs");
 const photo="data:image/jpeg;base64,"+fs.readFileSync(new URL("../public/recipe-photos/rob-roy.jpg",import.meta.url)).toString("base64");
 const request=(overrides={})=>new Request("https://po.example/api/admin/studio/recipe-image",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({name:"Example Cocktail",action:"upload",fingerprint:"100:25,700:50",data:photo,...overrides})});
 let saved,auditRows=0;
 const env={DB:{prepare(sql){return {bind(...args){return {
  async first(){return {payload:JSON.stringify(args[0]==="recipe"?rows:[PHOTO_FIELDS]),revision:0};},
  async run(){
   if(sql.startsWith("UPDATE"))saved=JSON.parse(args[0]);
   if(sql.includes("po_master_audit")){auditRows++;assert.ok(!JSON.stringify(args).includes("base64"));}
   return {meta:{changes:1}};
  }
 };}};}}};
 const admin={role:"Admin",id:"admin",must_reset:false};
 assert.equal((await adminStudioRoute(request(),env,{role:"Bartenders"},()=>true)).status,403);
 assert.equal((await adminStudioRoute(request(),env,admin,()=>false)).status,403);
 assert.equal((await adminStudioRoute(request({fingerprint:"stale"}),env,admin,()=>true)).status,409);
 assert.equal((await adminStudioRoute(request({data:"https://example.org/image.jpg"}),env,admin,()=>true)).status,422);
 assert.equal((await adminStudioRoute(request(),env,admin,()=>true)).status,200);
 assert.equal(saved[1][1],photo);
 assert.equal(auditRows,1);
});


test("Every current recipe has a distinct bundled photo or illustration",async()=>{
 const dir=new URL("../../../database/",import.meta.url);
 const load=name=>JSON.parse(fs.readFileSync(new URL(name+".json",dir))).rows;
 const recipes=renderCatalog("recipes",load("recipe"),"Bartenders",load("ingredients")).items;
 const {default:worker}=await import("../worker.mjs");
 assert.ok(recipes.length>=100);
 assert.equal(new Set(recipes.map(recipe=>recipe.photo?.path)).size,recipes.length);
 for(const recipe of recipes){
  assert.ok(recipe.photo?.path,recipe.name);
  assert.doesNotMatch(recipe.photo.path,/^https?:/);
  const image=await worker.fetch(new Request(new URL(recipe.photo.path,"https://po.test/")),{});
  assert.equal(image.status,200,recipe.name);
  assert.equal(image.headers.get("Content-Type"),"image/jpeg",recipe.name);
  const bytes=new Uint8Array(await image.arrayBuffer());assert.ok(bytes.length>100,recipe.name);
  assert.deepEqual([...bytes.slice(0,3)],[255,216,255],recipe.name);
 }
});
