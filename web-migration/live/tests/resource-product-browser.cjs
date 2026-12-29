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
const v6Html=`<!doctype html><html><head><link rel="stylesheet" href="/operations-workspaces.css"></head><body class="ops-unified"><div id="workspace">
<main id="guide"></main><main id="drinks-package-panel"></main><form id="event-form"><main id="package"></main></form><main id="staff"></main><main id="zone" data-dispatch-zone="YELLOW"></main>
</div><script type="module" src="/version6-fixture.mjs"></script></body></html>`;
const v6Script=`
import {mountCalculationGuide} from "/calculation-guide.mjs";
import {mountStaffProfiles} from "/staff-profile-ui.mjs";
import {renderYellowDispatch} from "/yellow-ui.mjs";
import {mountEventPackagePicker,mountDrinksPackages} from "/drinks-package-ui.mjs";
mountCalculationGuide(document.querySelector("#guide"),"staffing");
const events=Array.from({length:8},(_,i)=>({id:"e"+i,no:String(i+1),date:"2026-12-26",venue:i===1?"A very long venue name that must not resize the fixed event column":"Addington Palace"}));
const rows=Array.from({length:40},(_,i)=>({id:"SKU-"+i,name:i===0?"A very long service item name that must not resize the fixed item column":"Service item "+i,category:"Crockery",source:"Kitchen",unit:"Each",events:{e0:{qty:0}}}));
document.querySelector("#zone").innerHTML=renderYellowDispatch({data:{ok:true,events,rows}});
await mountStaffProfiles({root:document.querySelector("#staff"),active:()=>true,call:async()=>({revision:1,teams:[],staffRecords:Array.from({length:40},(_,i)=>({id:"staff-"+i,name:"Staff member "+i,role:"Chef",active:true}))})});
const packageGroups=[{id:"spirits",name:"Spirits",kind:"product",fixed:false,limit:1,choices:[{label:"Example gin"},{label:"Example vodka"}]},{id:"mixers",name:"Mixers",kind:"product",fixed:true,limit:null,choices:[{label:"Example tonic"}]}];
const gold={id:"gold",type:"alcohol",name:"Gold",enabled:true,price:20,groups:packageGroups};
const customAlcoholBases=[{id:"gold",name:"Gold",groups:packageGroups.map(g=>({...g,choices:g.choices.map(c=>({...c,mapped:true}))}))}];
const softGroups=[{id:"fizzy",name:"Fizzy drinks",kind:"product",fixed:false,limit:1,choices:[{label:"Cola"},{label:"Lemonade"}]}];
const soft={id:"gold-soft",type:"soft",name:"Gold Soft",enabled:true,price:8,groups:softGroups};
const customSoftBases=[{id:soft.id,name:soft.name,groups:softGroups.map(g=>({...g,choices:g.choices.map(c=>({...c,mapped:true}))})),mixerFormats:[{format:"Canned",choices:[{label:"Canned tonic",mapped:true}]}]}];
let savedOffer=null;
const call=async(path,method="GET",body)=>{
 if(path==="/api/drinks-packages")return {canSelect:true,revision:1,packages:[gold,soft],requests:[],options:{products:[],recipes:[],recipeProducts:[]},customAlcoholBases,customSoftBases};
 if(path==="/api/ops/events")return {events:[{id:"fixture",no:"1",date:"2026-12-26",venue:"QA venue",title:"Synthetic fixture"}]};
 if(method==="GET")return {revision:savedOffer?.eventCustomSoft?2:savedOffer?1:0,event:{sessions:["Lunch","Dinner"]},canConfigureCustomAlcohol:true,eligibleSales:[],packageRows:[],draft:savedOffer};
 if(body.action==="configure-custom-alcohol"){window.customOfferWrite=body;const definition={id:"event-alcohol-test",name:body.offer.name,type:"alcohol",enabled:true,price:body.offer.price,manualCost:body.offer.cost,groups:packageGroups};savedOffer={eventCustomAlcohol:{eventId:"fixture",basis:"gold",definition},selection:{alcohol:{packageId:definition.id,selected:{}},soft:[],special:[]},classificationPending:true};return {ok:true,revision:1};}
 if(body.action==="configure-custom-soft"){window.customSoftWrite=body;const definition={id:"event-soft-test",name:body.offer.name,type:"soft",enabled:true,price:body.offer.price,manualCost:body.offer.cost,format:"Regular",mixersDefault:true,groups:[...softGroups,{id:"mixers",name:"Included Canned mixers",kind:"product",fixed:true,mixerGroup:true,limit:null,choices:[{label:"Canned tonic"}]}]};savedOffer={...savedOffer,eventCustomSoft:{eventId:"fixture",basis:soft.id,mixerFormat:"Canned",definition},selection:{...savedOffer.selection,soft:[{session:body.session,packageId:definition.id,selected:{},mixersRequired:true}]}};return {ok:true,revision:2};}
 throw Error("Unexpected fixture write "+body.action);
};
await mountEventPackagePicker({host:document.querySelector("#package"),eventId:"fixture",active:()=>true,call});
const gallery=mountDrinksPackages({call,$:id=>document.getElementById(id),getProfile:()=>"Planner",say:()=>{}});
await gallery.open();

`;
(async()=>{
 const server=http.createServer((req,res)=>{
  if(req.url==="/version6"){res.setHeader("Content-Security-Policy","default-src 'self'; style-src 'self'; script-src 'self'");res.setHeader("Content-Type","text/html");return res.end(v6Html);}
  if(req.url==="/version6-fixture.mjs"){res.setHeader("Content-Type","text/javascript");return res.end(v6Script);}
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
  const policyErrors=[];page.on("console",msg=>{if(msg.type()==="error"&&msg.text().includes("Content Security Policy"))policyErrors.push(msg.text());});
  await page.goto("http://127.0.0.1:"+server.address().port+"/version6");
  const guide=page.locator("#guide .unified-calculation-guide");
  await guide.waitFor();
  assert.equal(await guide.locator(":scope > details").evaluate(n=>n.open),false);
  await guide.getByText("How calculations work",{exact:true}).click();
  await guide.getByText(/Service staffing/).click();
  assert.match(await guide.innerText(),/minimum floor staffing \(default 5\)/);
  const custom=page.locator("#package");
  const gallery=page.locator("#drinks-package-panel");
  await gallery.getByRole("button",{name:"Custom Alcohol",exact:true}).click();
  await gallery.getByRole("button",{name:"Configure for an event",exact:true}).waitFor();
  await gallery.getByRole("button",{name:"Custom Soft Drinks",exact:true}).click();
  await gallery.getByRole("button",{name:"Configure for an event",exact:true}).waitFor();
  await gallery.getByRole("button",{name:"Plan event packages",exact:true}).click();
  await gallery.getByPlaceholder("Ref, venue, date, bride or groom").fill("Synthetic fixture");
  await gallery.getByRole("option",{name:/Synthetic fixture/}).click();
  await gallery.getByText("Configure one-off custom alcohol package",{exact:true}).waitFor();
  await gallery.getByText("Configure Custom Soft Drinks package",{exact:true}).waitFor();
  const alcoholConfig=custom.locator("details.dp-workflow-card").filter({has:page.locator("summary").filter({hasText:/^Configure one-off custom alcohol package$/})});
  const prices=custom.locator("details.dp-workflow-card input[type=number][required]");
  assert.equal(await prices.count(),4);
  assert.ok(await prices.evaluateAll(nodes=>nodes.every(n=>!n.form&&n.validity.valueMissing)));
  await alcoholConfig.locator("summary").click();
  await alcoholConfig.getByRole("button",{name:"Save private custom package",exact:true}).click();
  await alcoholConfig.getByText("Enter the selling price and estimated cost.",{exact:true}).waitFor();
  await alcoholConfig.getByLabel("Event package name",{exact:true}).fill("Wedding bespoke");
  await alcoholConfig.getByLabel("Selling price per guest ex VAT (£)",{exact:true}).fill("18.50");
  await alcoholConfig.getByLabel("Estimated cost per guest (£)",{exact:true}).fill("7.25");
  const spirits=alcoholConfig.locator("fieldset").filter({has:page.locator("legend").filter({hasText:/^Spirits$/})});
  await spirits.getByLabel("Example gin",{exact:true}).check();
  await spirits.getByLabel("Example vodka",{exact:true}).check();
  await spirits.getByLabel("Allowed selection count (0 = exclude)").fill("1");
  await alcoholConfig.locator("fieldset").filter({has:page.locator("legend").filter({hasText:/^Mixers$/})}).getByLabel("Example tonic",{exact:true}).check();
  page.once("dialog",d=>d.accept());
  await alcoholConfig.getByRole("button",{name:"Save private custom package",exact:true}).click();
  await page.waitForFunction(()=>window.customOfferWrite);
  assert.deepEqual((await page.evaluate(()=>window.customOfferWrite)).offer,{name:"Wedding bespoke",basis:"gold",price:18.5,cost:7.25,groups:[{id:"spirits",limit:1,optional:false,labels:["Example gin","Example vodka"]},{id:"mixers",limit:1,optional:false,labels:["Example tonic"]}]});
  await custom.getByText("Edit event custom alcohol package",{exact:true}).waitFor();
  const softConfig=custom.locator("details.dp-workflow-card").filter({has:page.locator("summary").filter({hasText:/^Configure Custom Soft Drinks package$/})});
  await softConfig.locator("summary").click();
  await softConfig.getByLabel("Event package name",{exact:true}).fill("Bespoke lunch drinks");
  await softConfig.getByLabel("Selling price per guest ex VAT (£)",{exact:true}).fill("9.50");
  await softConfig.getByLabel("Estimated cost per guest (£)",{exact:true}).fill("4.25");
  await softConfig.getByLabel(/^Apply first to meal/).selectOption("Lunch");
  await softConfig.getByLabel(/^Mixer format/).selectOption("Canned");
  await softConfig.getByLabel("Canned tonic",{exact:true}).check();
  await softConfig.getByLabel("Cola",{exact:true}).check();
  await softConfig.getByLabel("Lemonade",{exact:true}).check();
  await softConfig.getByLabel("Allowed selection count (0 = exclude)").fill("1");
  page.once("dialog",d=>d.accept());
  await softConfig.getByRole("button",{name:"Save private custom package",exact:true}).click();
  await page.waitForFunction(()=>window.customSoftWrite);
  assert.deepEqual((await page.evaluate(()=>window.customSoftWrite)).offer,{name:"Bespoke lunch drinks",basis:"gold-soft",price:9.5,cost:4.25,groups:[{id:"fizzy",limit:1,optional:false,labels:["Cola","Lemonade"]}],mixerFormat:"Canned",mixerLabels:["Canned tonic"]});
  assert.equal((await page.evaluate(()=>window.customSoftWrite)).session,"Lunch");
  await custom.getByText("Edit event Custom Soft Drinks package",{exact:true}).waitFor();
  await custom.getByText("Edit event custom alcohol package",{exact:true}).waitFor();
  console.log("PASS: permanent Custom package menu entries and independent event-private Alcohol and Soft Drinks configurations");
  const staffGrid=page.locator("#staff .staff-inline-grid");
  await staffGrid.getByText("Staff member 20",{exact:true}).waitFor();
  assert.equal(await staffGrid.evaluate(n=>getComputedStyle(n).containerType),"inline-size");
  assert.equal(await staffGrid.evaluate(n=>getComputedStyle(n).overflowY),"auto");
  assert.equal(await staffGrid.locator("th").first().evaluate(n=>getComputedStyle(n).position),"sticky");
  await page.setViewportSize({width:600,height:750});
  const grid=page.locator("#zone .ops-work-grid");
  const stacked=grid.locator("thead .ops-dispatch-event-header");
   assert.equal(await stacked.count(),8);
   assert.deepEqual(await stacked.first().locator(":scope > span").allTextContents(),["1","Addington Palace","26/12"]);
   assert.deepEqual(await stacked.nth(1).locator(":scope > span").allTextContents(),["2","A very long venue name that must not resize the fixed event column","26/12"]);
   const headingLayout=await grid.evaluate(n=>{
    const th=[...n.querySelectorAll("thead th")],lines=[...th[4].querySelectorAll(".ops-dispatch-event-header > span")].map(v=>v.getBoundingClientRect().top);
    return {widths:th.slice(4,12).map(v=>Math.round(v.getBoundingClientRect().width)),item:Math.round(th[1].getBoundingClientRect().width),unit:Math.round(th[3].getBoundingClientRect().width),stacked:lines[0]<lines[1]&&lines[1]<lines[2]};
   });
   assert.deepEqual(headingLayout,{widths:Array(8).fill(144),item:180,unit:76,stacked:true});
   assert.equal(await grid.locator("tbody .ops-dispatch-name").first().getAttribute("title"),"A very long service item name that must not resize the fixed item column");
  const dimensions=await grid.evaluate(n=>{
   n.scrollLeft=220;n.scrollTop=140;
   const [id,name]=n.querySelectorAll("thead th"),b=n.getBoundingClientRect(),a=id.getBoundingClientRect(),c=name.getBoundingClientRect();
   return {scrolled:n.scrollLeft>0&&n.scrollTop>0,header:Math.abs(a.top-b.top)<3,id:Math.abs(a.left-b.left)<3,name:Math.abs(c.left-a.right)<3};
  });
  assert.deepEqual(dimensions,{scrolled:true,header:true,id:true,name:true});
  assert.equal(await grid.locator("tbody strong").filter({hasText:/^0$/}).count(),40);
  assert.equal(policyErrors.length,0,policyErrors.join("\n"));
  assert.equal(errors.length,0,errors.join("\n"));
  console.log("PASS: compact formula guidance, CSP-compatible Staff Profiles, frozen Yellow axes, fixed-width stacked event headings, explicit zero quantities");

 }finally{await browser?.close();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1;});

