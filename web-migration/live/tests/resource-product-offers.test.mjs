import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {productViewMatches,productMasterType,productInlineChanges} from "../public/products-ui.mjs";
import {exactOfferProduct,filterOffers} from "../public/supplier-catalogue-ui.mjs";
import {applyMasterPatch} from "../admin-studio.mjs";

test("Resource tabs separate linen, furniture, CCLG and both drink groups without reclassifying catalogue records",()=>{
 const p=[{category:"Linen"},{category:"Furniture"},{category:"Glassware"},{category:"Water"},{category:"Gin"},{category:"Unclassified"}];
 const tabs=["linen","furniture","cclg","soft","alcohol","review"];
 for(const [i,row] of p.entries()){
  assert.deepEqual(tabs.filter(t=>productViewMatches(row,t)),[tabs[i]]);
  assert.equal(productViewMatches(row,"all"),true);
 }
 assert.equal(productMasterType(p[0]),"cclg");
 assert.equal(productMasterType(p[1]),"cclg");
});
test("Exact supplier offer navigation distinguishes product ID from catalogue SKU and same-name variants",()=>{
 const masters=[{productId:"10",sku:"100",name:"Dinner plate",masterType:"cclg"},{productId:"11",sku:"101",name:"Dinner plate",masterType:"cclg"}];
 const offers=[{master_sku:"100",supplier_id:"1"},{master_sku:"101",supplier_id:"1"},{master_sku:"100",supplier_id:"2"}];
 const scoped=exactOfferProduct(masters,{id:"11",sku:"101",name:"Dinner plate"});
 assert.equal(scoped,masters[1]);
 assert.deepEqual(filterOffers(offers,masters,[],{masterSku:scoped.sku}),[offers[1]]);
 assert.deepEqual(filterOffers(offers,masters,[],{masterSku:"100",supplier:"2"}),[offers[2]]);
 for(const scope of [{id:"10",sku:"101"},{id:"101",sku:"101"},{id:"11",sku:""},{id:"",sku:"101"},{name:"Dinner plate"}])assert.equal(exactOfferProduct(masters,scope),null);
 assert.equal(exactOfferProduct([...masters,{...masters[1],productId:"12"}],{id:"11",sku:"101"}),null);
});
test("In-cell editing preserves IDs, changed fields only and crate validations",()=>{
 const p={id:10,sku:"100001",item:"Whisky glass",category:"Glassware",unit:"crate","case size":12,"Bottle Size":1,Yield:1,Source:"Unit",unit_price:0,price_basis:"Single"};
 const values={...p,item:"Whisky glass · large","case size":"24",id:99,sku:"999","Bottle Size":5};
 const changes=productInlineChanges(p,values);
 assert.deepEqual(changes,{item:"Whisky glass · large","case size":24});
 const header=Object.keys(p),rows=[header,Object.values(p)];
 const result=applyMasterPatch("ingredients",rows,"patch",{index:1,changes});
 assert.equal(result.rows[1][0],10);
 assert.equal(String(result.rows[1][1]),"100001");
 assert.equal(result.rows[1][6],1);
 assert.deepEqual(productInlineChanges(p,{...p,"case size":"12"}),{});
 for(const n of ["",0,-1,12.5,100001,"NaN"])assert.throws(()=>productInlineChanges(p,{...p,"case size":n}),/size/);
 assert.throws(()=>productInlineChanges(p,{...p,item:" "}),/valid item/);
});
test("Product offer access remains permission-gated and uses existing revision-checked batch save",()=>{
 const read=n=>readFileSync(new URL("../public/"+n,import.meta.url),"utf8");
 assert.match(read("admin-ui.mjs"),/openOffers:allowed\("supplierCatalogue"\)\?p=>showProductView\("supplier",p\)/);
 assert.match(read("admin-ui.mjs"),/operation:"batch",expectedRevision:m.revision,operations/);
 assert.match(read("supplier-catalogue-ui.mjs"),/master.disabled=!!r.offer_id\|\|!!scoped/);
 assert.match(read("supplier-catalogue-ui.mjs"),/if\(!scoped&&data.editable&&data.mayEditPrices\)mountCatalogueImport/);
 assert.match(read("products-ui.mjs"),/await batch\(\[\{operation:"patch",index:index\+m.rowStart,changes\}\]\)/);
});

test("Reclassifying a product preserves the commercial SKU and other product identities; new records still receive unique numbers",()=>{
 const h=["id","sku","item","category","Bottle Size","unit","Source","Yield","case size","unit_price","price_basis"];
 const r=(id,sku,item,category)=>[id,sku,item,category,1,"Each","Unit",1,1,0,"Single"];
 const rows=[h,r(10,"100001","Tray","Crockery"),r(11,"100002","Plate","Crockery"),r(12,"110001","Cloth","Linen")];
 const updated=applyMasterPatch("ingredients",rows,"patch",{index:1,changes:{category:"Linen"}});
 assert.deepEqual(updated.rows.slice(1).map(row=>[row[0],row[1],row[3]]),[[10,"100001","Linen"],[11,"100002","Crockery"],[12,"110001","Linen"]]);
 const values=Object.fromEntries(h.slice(2).map((k,i)=>[k,r(0,"","Napkin","Linen")[i+2]]));
 const added=applyMasterPatch("ingredients",updated.rows,"add",{values});
 assert.deepEqual(added.rows.slice(1,4).map(row=>row[1]),["100001","100002","110001"]);
 assert.equal(added.rows.at(-1)[1],"110002");
});
