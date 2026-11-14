// Real browser smoke test using synthetic plans. No production credentials or writes.
const assert=require("node:assert/strict");
const fs=require("node:fs");
const http=require("node:http");
const path=require("node:path");
const {chromium}=require("playwright");
const root=path.join(__dirname,"../public");
const order={id:"22222222-2222-4222-8222-222222222222",number:"RAG-2026-00420",revision:1,status:"Draft",
 eventName:"Sample reception",eventDate:"2026-11-21",venue:"Sample Hall"};
const options={venues:[{name:"Sample Hall",address:"Sample Hall, 14 Sample Road, London",contactName:"Duty Manager"}],
 contacts:[{id:"10",name:"Duty Manager",phone:"07700000002"},{id:"11",name:"Event Lead",phone:"07700000011"}],recipes:[{name:"Virgin Mojito",category:"Mocktails"}],
 alcohol:[{id:"705",name:"Example Vodka",category:"Vodka",categoryKey:"vodka",services:["Bar"]},{id:"706",name:"Second Vodka",category:"Vodka",categoryKey:"vodka",services:["Bar"]},{id:"999",name:"No Guide Gin",category:"Gin",categoryKey:"gin",services:[]},
  {id:"501",name:"Corona · 24 bottles per case",category:"Beers",categoryKey:"beers",services:["Bar"]},
  {id:"300",name:"Prosecco 750 ml",category:"Sparkling Wine / Champagne",categoryKey:"sparkling wine / champagne",services:["Reception Only"]}],
 juices:[{id:"70",name:"Tropical Juice"},{id:"72",name:"Orange Juice"}],
 catalog:[{id:"54",name:"Still Water",source:"Supplier",softPackageProduct:true}],defaults:{juiceIds:{Breakfast:"72",Lunch:"70",Dinner:"70"}}};
const allMeals=["Breakfast","Lunch","Dinner"];
let savedPlan=null,savedSnapshot=null,calcCount=0,slowStarted=false,deleted=false;
const server=http.createServer(async(req,res)=>{
 const url=new URL(req.url,"http://localhost"),p=url.pathname;
 const json=x=>{res.setHeader("Content-Type","application/json");res.end(JSON.stringify(x));};
 try{
  let data;
  if(req.method!=="GET"){const chunks=[];for await(const c of req)chunks.push(c);data=JSON.parse(Buffer.concat(chunks));}
  if(p==="/api/auth/me")return json({role:"Standard user",username:"tester",csrf:"local"});
  if(p==="/api/po/options")return json(options);
  if(p==="/api/po/calculate"){
   calcCount++;
   if(data.guests.Breakfast===120){slowStarted=true;await new Promise(r=>setTimeout(r,950));}
   return json(snapshot(data));
  }
  if(p==="/api/po/orders"&&req.method==="POST"){savedPlan=data;savedSnapshot=snapshot(data);return json({order,snapshot:savedSnapshot});}
  if(p==="/api/po/orders"&&req.method==="GET")return json({orders:savedPlan&&deleted===(url.searchParams.get("deleted")==="1")?[{...order,status:deleted?"Cancelled":"Draft"}]:[],nextOffset:null});
  if(p.endsWith("/cancel")||p.endsWith("/restore")){assert.equal(data.expectedRevision,1);deleted=p.endsWith("/cancel");return json({ok:true});}
  if(p==="/api/po/orders/"+order.id)return json({order,plan:savedPlan,snapshot:savedSnapshot});
  if(p.endsWith("/export-options"))return json({sources:["Unit"],vendors:[],eventDate:order.eventDate,eventNumber:savedPlan.eventNumber});
  if(p.endsWith("/preview"))return json({items:[{category:"Others",item:"Extra boxes",quantity:2,unit:"boxes"}],
   revision:1,poNumber:order.number,eventName:order.eventName,venue:order.venue,eventNumber:savedPlan.eventNumber});
  if(p.endsWith("/docx")){
   assert.equal(data.source,"Unit");assert.equal(data.eventNumber,"EVT-24");assert.equal(data.vendorId,"");
   const {createSupplierDocx}=await import("../supplier-docx.mjs");
   const bytes=createSupplierDocx({order:{po_number:order.number,event_name:order.eventName,venue:order.venue},
    snapshot:{order:[{id:"manual-extra",category:"Others",ingredient:"Extra boxes",quantity:2,unit:"boxes",source:"Unit"}]},
    source:"Unit",delivery:data});
   res.setHeader("Content-Type","application/vnd.openxmlformats-officedocument.wordprocessingml.document");
   res.setHeader("Content-Disposition",'attachment; filename="warehouse.docx"');return res.end(bytes);
  }
  if(p==="/api/catalog/recipes")return json({items:[{name:"Virgin Mojito",category:"Mocktails",ingredients:[]}]});
  if(p==="/api/auth/logout")return json({ok:true});
  if(!["/","/index.html","/app.mjs","/po-ui.mjs","/admin-ui.mjs","/style.css"].includes(p)){res.statusCode=404;return res.end();}
  const f=p==="/"?"/index.html":p;
  res.setHeader("Content-Type",f.endsWith("html")?"text/html":f.endsWith("css")?"text/css":"text/javascript");
  res.setHeader("Content-Security-Policy","default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:");
  res.end(fs.readFileSync(path.join(root,f)));
 }catch(e){res.statusCode=500;res.end(String(e));}
});
function snapshot(data){
 const make=(id,ingredient,quantity,category,source,components,unit="Case")=>({
  id,ingredient,quantity,computed:quantity,category,source,unit,components,
  editable:Object.fromEntries(Object.keys(components).map(k=>[k,true])),net:0
 });
 const {Breakfast:b,Lunch:l,Dinner:d}=data.guests,rows=[];
 if(data.softPackage!=="None"&&(b||l||d))rows.push(make("54","Still Water",data.quantityOverrides?.["54"]??Math.ceil((b+l+d)/50),"Water","Supplier",{Breakfast:b,Lunch:l,Dinner:d}));
 if(data.softPackage!=="None"&&data.drinks.length)rows.push(make("72","Orange Juice",2,"Juices","Supplier",{RecDrinks:2}));
 if(data.alcoholPackage&&data.alcohol.some(x=>x.id==="705"))rows.push(make("705","Example Vodka",8,"Spirits","Majestics",{Alcohol:8},"Bottle"));
 if(data.alcoholPackage&&data.alcohol.some(x=>x.id==="501")){
  const receptionHall=data.halls.Reception||data.halls.Default||"",dinnerHall=data.halls.Dinner||data.halls.Default||"";
  const splitHalls=receptionHall!==dinnerHall,total=splitHalls?4:3;
  rows.push({...make("501","Corona · 24 bottles per case",total,"Beer","Supplier",{Alcohol:3}),
   sessionQuantities:{Reception:1.5,Dinner:1.5},sessionEditable:{Reception:true,Dinner:true},
   beerService:{splitHalls,receptionHall,dinnerHall},hallRounding:splitHalls?{allocations:[{hall:receptionHall,quantity:2},{hall:dinnerHall,quantity:2}],total,pooled:3,difference:1}:null});
 }
 if(data.alcoholPackage&&data.alcohol.some(x=>x.id==="300"))rows.push({...make("300","Prosecco 750 ml",24,"Sparkling Wine / Champagne","Majestics",{Alcohol:24},"Bottle"),
  sessionQuantities:{Reception:24,Dinner:0},sessionEditable:{Reception:true,Dinner:false}});
 const unresolvedGuides=[];
 if(data.alcoholPackage&&data.alcohol.some(x=>x.id==="999")){
  const qty=data.mealColumnOverrides?.["999"]?.Dinner;
  if(qty===undefined)unresolvedGuides.push("999");
  rows.push({...make("999","No Guide Gin",qty??0,"Spirits","Majestics",{Dinner:qty??0},"Bottle"),warning:qty===undefined?"No quantity guide. Enter a manual Dinner quantity.":undefined});
 }
 for(const item of data.manualItems)rows.push({...make("manual-"+item.key,item.name,Math.ceil(item.quantity),item.category,item.source,{},item.unit),
  priceMissing:true,manualQuantity:item.quantity});
 return {breakdownRows:rows,totals:{net:0,vat:0,gross:0,unpriced:data.manualItems.length},issues:[],excludedAlcohol:[],unresolvedGuides,
  meta:{guestCount:data.guests,tableCount:Object.fromEntries(allMeals.map(m=>[m,data.tables[m]??Math.ceil(data.guests[m]/data.guestsPerTable)]))}};
}
async function verify(){
 await new Promise(r=>server.listen(0,"127.0.0.1",r));
 const browser=await chromium.launch({headless:true,args:["--no-sandbox"]});
 try{
  const page=await browser.newPage({viewport:{width:1100,height:900}}),errors=[];
  page.on("pageerror",e=>errors.push(String(e)));
  const $=s=>page.locator(s);
  const upToDate=()=>page.locator('#po-live-status[data-state="ready"]').waitFor();
  await page.goto("http://127.0.0.1:"+server.address().port);
  await page.getByRole("button",{name:"Build PO"}).click();
  await upToDate();
  assert.equal(await $(".po-table-scroller").count(),0,"no nested table scroller");
  await $("#po-name").fill(order.eventName);
  await $("#po-event-no").fill("EVT-24");
  await $("#po-venue").fill(order.venue);
  await $("#po-date").fill(order.eventDate);
  assert.equal(await $("#po-contact-phone").inputValue(),"","venue must not assign the event contact");
  await $("#po-contact-name").fill("Event");
  const choices=$("#po-contact-name-results");
  await choices.waitFor();
  assert.equal(await choices.getByRole("option").count(),1,"filtered matches appear while typing");
  await page.getByRole("option",{name:/Event Lead/}).click();
  assert.equal(await $("#po-contact-phone").inputValue(),"07700000011");
  assert.equal(calcCount,1,"metadata alone does not rerun quantities");
  await $("#po-b").fill("120");
  for(let i=0;i<30&&!slowStarted;i++)await new Promise(r=>setTimeout(r,40));
  assert.equal(slowStarted,true);
  await $("#po-b").fill("140");
  await page.getByText("Breakfast · 140 guests · 14 tables",{exact:true}).waitFor();
  await new Promise(r=>setTimeout(r,700));
  assert.equal(await $('[data-po-summary="Breakfast"]').textContent(),"Breakfast · 140 guests · 14 tables","late responses never replace the newest plan");
  await $("#po-guests-per-table").fill("8");
  await page.getByText("Breakfast · 140 guests · 18 tables",{exact:true}).waitFor();
  await $("#po-drink-filter").fill("Virgin Mojito");
  await page.getByRole("button",{name:"Add cocktail or mocktail"}).click();
  await $("#po-order-table").getByText("Orange Juice",{exact:true}).waitFor();
  await $("#po-hall-Default").fill("Main hall");
  await $("#po-hall-Reception").fill("Garden hall");
  await $("#po-drink-reception").waitFor();
  await page.getByRole("button",{name:"Split servings"}).waitFor();
  await $("#po-drink-filter").fill("Virgin Mojito");
  await $("#po-drink-reception").fill("15");
  await $("#po-drink-dinner").fill("35");
  await page.getByRole("button",{name:"Add cocktail or mocktail"}).click();
  await $("#po-drink-selected").getByText(/Reception · 15 servings/).waitFor({timeout:7000}).catch(async e=>{
   throw Error(e.message+" | "+await $("#po-drink-selected").innerText()+" | "+await $("#status").innerText());
  });
  await $("#po-drink-selected").getByText(/Dinner · 35 servings/).waitFor();
  await $("#po-soft").selectOption("None");
  await $("#po-order-table").getByText("Still Water",{exact:true}).waitFor({state:"hidden"});
  assert.equal(await $("#po-soft-options").isVisible(),false);
  await $("#po-alcohol-enabled").selectOption("yes");
  await $("#po-alcohol-category-slots").waitFor();
  assert.equal(await $(".po-alcohol-category").count(),4);
  assert.equal(await $(".po-alcohol-slot").count(),8);
  await page.getByLabel("Beers product 1",{exact:true}).selectOption("501");
  const beerRow=$("#po-order-table tr").filter({hasText:"Corona"});
  await beerRow.getByText("Garden hall · 1.5 before rounding",{exact:true}).waitFor();
  await beerRow.getByText("Main hall · 1.5 before rounding",{exact:true}).waitFor();
  assert.equal(await beerRow.getByLabel(/^Reception quantity/).inputValue(),"2");
  assert.equal(await beerRow.getByLabel(/^Dinner quantity/).inputValue(),"2");
  assert.equal(await beerRow.getByLabel(/^Order Qty quantity/).inputValue(),"4");
  await beerRow.getByText(/pooled: 3 \(\+1\)/).waitFor();
  assert.ok(await page.getByLabel("Beers service 1",{exact:true}).isDisabled());
  await page.getByLabel("Sparkling Wine / Champagne product 1",{exact:true}).selectOption("300");
  const sparklingRow=$("#po-order-table tr").filter({hasText:"Prosecco 750 ml"});
  await sparklingRow.getByLabel(/^Reception quantity/).waitFor();
  assert.equal(await sparklingRow.getByLabel(/^Reception quantity/).inputValue(),"24");
  assert.equal(await sparklingRow.getByLabel(/^Dinner quantity/).count(),0);
  assert.ok(await page.getByLabel("Sparkling Wine / Champagne service 1",{exact:true}).isDisabled());
  await $("#po-hall-Reception").fill("");
  await beerRow.locator(".po-hall-note").waitFor({state:"hidden"});
  assert.equal(await beerRow.getByLabel(/^Order Qty quantity/).inputValue(),"3");
  await $("#po-hall-Reception").fill("Garden hall");
  await page.getByLabel("Beers product 1",{exact:true}).selectOption("");
  await page.getByLabel("Sparkling Wine / Champagne product 1",{exact:true}).selectOption("");
  await $("#po-soft").selectOption("Regular");
  await $("#po-order-table").getByText("Still Water",{exact:true}).waitFor();
  assert.equal(await page.getByLabel("Vodka product 1",{exact:true}).inputValue(),"");
  await page.getByLabel("Vodka product 1",{exact:true}).selectOption("705");
  await $("#po-order-table").getByText("Example Vodka",{exact:true}).waitFor();
  assert.equal(await page.getByLabel("Vodka product 2",{exact:true}).locator('option[value="705"]').isDisabled(),true);
  const supplier=$("#po-order-table [data-source=Supplier]"),maj=$("#po-order-table [data-source=Majestics]");
  assert.ok((await maj.boundingBox()).y>=(await supplier.boundingBox()).y+(await supplier.boundingBox()).height);
  await page.getByLabel("Vodka product 1",{exact:true}).selectOption("");
  await $("#po-order-table").getByText("Example Vodka",{exact:true}).waitFor({state:"hidden"});
  await $("#po-alcohol-filter").fill("Example Vodka");
  await page.getByRole("button",{name:"Add alcohol item"}).click();
  await $("#po-order-table").getByText("Example Vodka",{exact:true}).waitFor();
  await $("#po-alcohol-filter").fill("No Guide");
  await $("#po-alcohol-filter-results").getByRole("option",{name:"No Guide Gin"}).click();
  await page.getByRole("button",{name:"Add alcohol item"}).click();
  const red=$("#po-order-table .po-row-warning");
  await red.getByText("No quantity guide. Enter a manual Dinner quantity.",{exact:true}).waitFor();
  await page.getByLabel("Dinner quantity for No Guide Gin",{exact:true}).fill("3");
  await page.getByLabel("Dinner quantity for No Guide Gin",{exact:true}).press("Tab");
  await red.waitFor({state:"hidden"});
  await $("#po-alcohol-enabled").selectOption("no");
  await $("#po-order-table").getByText("Example Vodka",{exact:true}).waitFor({state:"hidden"});
  await $("#po-line-details").click();
  await $("#po-order-table.po-show-details").waitFor();
  assert.equal(await $("#po-line-details").getAttribute("aria-expanded"),"true");
  await page.getByLabel("Source for Still Water",{exact:true}).waitFor({state:"visible"});
  await $("#po-line-details").click();
  await $("#po-toggle-ribbon").click();
  assert.equal(await $("#po-ribbon").isVisible(),false);
  await $("#po-toggle-ribbon").click();
  await page.getByText("Add a manual item",{exact:true}).click();
  await $("#po-manual-kind").selectOption("custom");
  await $("#po-manual-name").fill("Extra boxes");
  await $("#po-manual-qty").fill("1.4");
  await $("#po-manual-add").click();
  await $("#po-order-table").getByText("Extra boxes",{exact:false}).waitFor();
  await page.getByRole("button",{name:"Preview & Save"}).click();
  await $("#po-save-draft").click();
  await page.getByText("Warehouse PO",{exact:true}).waitFor();
  assert.equal(savedPlan.guestsPerTable,8);assert.equal(savedPlan.halls.Reception,"Garden hall");assert.deepEqual(savedPlan.drinks.map(x=>[x.session,x.servings]),[["Reception",15],["Dinner",35]]);assert.equal(savedPlan.contactOnDayId,"11");assert.equal(savedPlan.manualItems[0].quantity,1.4);
  assert.equal(await $("#po-export-sources select").count(),0);
  await $("#po-export-time").fill("17:00");
  await page.getByRole("button",{name:"Preview saved purchase order for Unit"}).click();
  await page.getByText("Event No: EVT-24",{exact:true}).waitFor();
  const filePromise=page.waitForEvent("download");
  await page.getByRole("button",{name:"Download Word"}).click();
  assert.equal((await filePromise).suggestedFilename(),"warehouse.docx");
  await page.getByRole("button",{name:"Stored POs"}).click();
  await $("#po-history").waitFor();
  await $("#po-workspace").waitFor({state:"hidden"});
  for(const label of ["2026","November","Sat, 21 Nov","Sample Hall"])await $("#po-history").getByText(label,{exact:true}).click();
  page.once("dialog",dialog=>dialog.accept());
  await page.getByRole("button",{name:"Delete "+order.number}).click();
  await page.getByText("No saved purchase orders.",{exact:true}).waitFor();
  await page.getByRole("button",{name:"Deleted POs",exact:true}).click();
  for(const label of ["2026","November","Sat, 21 Nov","Sample Hall"])await $("#po-history").getByText(label,{exact:true}).click();
  await page.getByRole("button",{name:"Restore "+order.number}).click();
  await page.getByText("No deleted purchase orders.",{exact:true}).waitFor();
  await page.getByRole("button",{name:"Back to Stored POs",exact:true}).click();
  for(const label of ["2026","November","Sat, 21 Nov","Sample Hall"])await $("#po-history").getByText(label,{exact:true}).click();
  await page.getByRole("button",{name:"Open",exact:true}).click();
  await $("#po-order-table").getByText("Extra boxes",{exact:false}).waitFor();
  await page.getByText("Saved quantities shown",{exact:true}).waitFor();
  await page.getByRole("button",{name:"Recipe Book",exact:true}).click();
  await $("#recipe-catalogue").waitFor();
  assert.equal(await $("#po-workspace").isVisible(),false);
  await page.getByRole("button",{name:"Build PO"}).click();
  await $("#po-workspace").waitFor();
  const mealQty=page.getByLabel("Breakfast quantity for Still Water",{exact:true});
  await mealQty.fill("1234");
  assert.equal(await mealQty.inputValue(),"1234");
  assert.ok((await mealQty.boundingBox()).width>=34,"meal input has room for four digits");
  await mealQty.press("Tab");
  await page.setViewportSize({width:390,height:844});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true,"mobile table scrolls inside its container");
  assert.equal(await $("#po-ribbon").isVisible(),true);
  assert.deepEqual(errors,[]);
  console.log("Live Split browser smoke test passed");
 }finally{await browser.close();}
}
verify().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>server.close());
