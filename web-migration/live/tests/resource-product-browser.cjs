// Browser smoke test with synthetic catalogue records. No live data or writes.
const assert=require("node:assert/strict");
const http=require("node:http");
const fs=require("node:fs");
const path=require("node:path");
const {chromium}=require("playwright");
const root=path.join(__dirname,"../public");
const html=`<!doctype html><html><body><main id="products"></main><main id="offers" hidden></main><script type="module">
import {renderProductCatalog} from "/products-ui.mjs";
import {mountSupplierCatalogue} from "/supplier-catalogue-ui.mjs";
const products=document.querySelector("#products"),offers=document.querySelector("#offers");
const rows=[[10,"100001","Dinner plate","Crockery",1,"Each",12],[11,"100002","Dinner plate","Crockery",1,"Each",6],[12,"110001","Cloth","Linen",1,"Each",1],[13,"120001","Chair","Furniture",1,"Each",1]];
const headers=["id","sku","item","category","Bottle Size","unit","case size"];
const masters=rows.map(r=>({productId:String(r[0]),sku:r[1],name:r[2],category:r[3],masterType:"cclg",packSize:r[6],unit:r[5]}));
const data={masters,suppliers:[{id:"1",name:"Example Hire",masterTypes:["cclg"]}],calculationCodes:[],editable:true,mayViewPrices:true,mayEditPrices:true,
 offers:[{master_sku:"100001",supplier_id:"1",offer_id:"a",revision:1,supplier_name:"Plate 12",supplier_code:"P12",variety:"White",pack_size:12,minimum_quantity:0,price_basis:"hire",pack_price_pence:600,available:1,effective_date:"2026-12-22"},{master_sku:"100002",supplier_id:"1",offer_id:"b",revision:2,supplier_name:"Plate 6",supplier_code:"P6",variety:"White",pack_size:6,minimum_quantity:0,price_basis:"hire",pack_price_pence:300,available:1,effective_date:"2026-12-22"}]};
function draw(reviewIds=[]){
 products.hidden=false;offers.hidden=true;
 renderProductCatalog({m:{rows,headers,rowStart:1,productAvailability:{columns:[],availability:{}}},container:products,query:"",reviewIds,mayEdit:true,mayAdd:false,mayMatch:false,
 toolbar:host=>{const tools=document.createElement("div");tools.className="admin-edit-toolbar";const label=document.createElement("label");const input=document.createElement("input");input.type="search";label.append(input);tools.append(label);host.append(tools);return input;},
 batch:async ops=>{window.lastOps=ops;for(const {index,changes} of ops)for(const [key,v] of Object.entries(changes))rows[index-1][headers.indexOf(key)]=v;draw([String(rows[ops[0].index-1][0])]);},
 openOffers:async scope=>{window.scope=scope;products.hidden=true;offers.hidden=false;await mountSupplierCatalogue({host:offers,active:()=>!offers.hidden,call:async(_p,method,payload)=>{if(method==="POST"){window.offerWrite=payload;return {ok:true};}return data;},productScope:scope,onBack:()=>draw([scope.id])});}});
}
draw();
</script></body></html>`;
(async()=>{
 const server=http.createServer((req,res)=>{
  if(req.url==="/"){res.setHeader("Content-Type","text/html");return res.end(html);}
  const file=path.join(root,req.url);if(!file.startsWith(root+path.sep)||!fs.existsSync(file)){res.statusCode=404;return res.end();}
  res.setHeader("Content-Type",req.url.endsWith(".css")?"text/css":"text/javascript");res.end(fs.readFileSync(file));
 });
 await new Promise(r=>server.listen(0,"127.0.0.1",r));
 let browser;
 try{
  browser=await chromium.launch({headless:true,executablePath:process.env.PO_TEST_CHROMIUM||undefined,args:["--no-sandbox"]});
  const page=await browser.newPage({viewport:{width:1280,height:900}});
  const errors=[];page.on("pageerror",e=>errors.push(e.message));
  await page.goto("http://127.0.0.1:"+server.address().port);
  const products=page.locator("#products"),offers=page.locator("#offers");
  await products.getByRole("button",{name:"Linen",exact:true}).click();
  assert.equal(await products.locator("tr").filter({hasText:"SKU 110001"}).count(),1);
  assert.equal(await products.locator("tr").filter({hasText:"SKU 120001"}).count(),0);
  await products.getByRole("button",{name:"Furniture",exact:true}).click();
  assert.equal(await products.locator("tr").filter({hasText:"SKU 120001"}).count(),1);
  await products.getByRole("button",{name:"CCLG",exact:true}).click();
  assert.equal(await products.locator("tr").filter({hasText:"SKU 110001"}).count(),0);
  const plate=products.locator("tr").filter({hasText:"SKU 100002"});
  await plate.getByRole("button",{name:"Edit cells for Dinner plate",exact:true}).click();
  await plate.getByLabel("item · Dinner plate",{exact:true}).fill("Dinner plate small");
  await plate.getByRole("button",{name:"Save",exact:true}).click();
  await products.getByRole("button",{name:"Edit cells for Dinner plate small",exact:true}).waitFor();
  assert.deepEqual(await page.evaluate(()=>window.lastOps),[{operation:"patch",index:2,changes:{item:"Dinner plate small"}}]);
  await products.getByRole("button",{name:"Supplier offers for Dinner plate small · ID 11",exact:true}).click();
  await offers.getByText("Plate 6",{exact:true}).waitFor();
  assert.equal(await offers.getByText("Plate 12",{exact:true}).count(),0);
  assert.deepEqual(await page.evaluate(()=>window.scope),{id:"11",sku:"100002",name:"Dinner plate small"});
  await offers.getByRole("button",{name:"+ Add supplier offer",exact:true}).click();
  const selected=offers.getByRole("combobox",{name:"Master product",exact:true});
  assert.equal(await selected.inputValue(),"100002");
  assert.equal(await selected.isDisabled(),true);
  await offers.getByRole("combobox",{name:"Supplier",exact:true}).selectOption("1");
  await offers.getByRole("button",{name:"Save",exact:true}).click();
  await page.waitForFunction(()=>window.offerWrite);
  assert.equal((await page.evaluate(()=>window.offerWrite)).masterSku,"100002");
  assert.equal(errors.length,0,errors.join("\n"));console.log("PASS: product tabs, exact inline patch, same-name SKU scoped supplier offers and locked product identity");
 }finally{await browser?.close();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1;});
