// Offline smoke test using a local calculation response and no supplier requests.
import chromium from '@sparticuz/chromium';
import {chromium as pw} from 'playwright-core';
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
const browser=await pw.launch({executablePath:await chromium.executablePath(),args:chromium.args,headless:true});
try{
 const page=await browser.newPage(),errors=[];
 page.on("pageerror",e=>errors.push(e.message));
 page.setDefaultTimeout(4000);
 await page.route('**/*',route=>{
  const name=new URL(route.request().url()).pathname.slice(1);
  const path=new URL('../public/'+name,import.meta.url);
  if(!/^[a-z0-9.-]+$/.test(name)||name==="app.mjs"||!existsSync(path))return route.fulfill({body:"",contentType:"application/javascript"});
  return route.fulfill({path:path.pathname,contentType:name.endsWith('.mjs')?'application/javascript':name.endsWith('.css')?'text/css':'text/html'});
 });
 await page.goto('http://127.0.0.1:8787/index.html');
 await page.evaluate(async()=>{
  document.body.classList.add("ops-unified");document.querySelector("#ops-sidebar")?.remove();
  const {mountPoUI}=await import("/po-ui.mjs"),$=id=>document.getElementById(id);
  $("workspace").hidden=$("po-workspace").hidden=false;
  const row={id:"7",ingredient:"Small Water Plastic AVENT Bottle 330ml",category:"Juices",source:"Supplier",computed:14,quantity:14,unit:"bottle",sessionQuantities:{Lunch:4,Reception:2,Dinner:10},sessionEditable:{Lunch:true,Dinner:true}};
  const {DEFAULT_PACKAGES,withServicePackages}=await import("/drinks-package-master.mjs");
  const sessions=["Breakfast","Lunch","Dinner"],selection={alcohol:{packageId:"diamond",selected:{}},soft:sessions.slice(0,2).map(session=>({session,packageId:"standard-soft",selected:{}})),special:[]};
  const call=async path=>path==="/api/drinks-packages"?{canSelect:true,packages:withServicePackages(DEFAULT_PACKAGES),options:{},requests:[],revision:1}:path.startsWith("/api/drinks-packages/event/")?{event:{sessions},draft:{selection},revision:1}:path.endsWith("options")?{alcohol:[],catalog:[{id:"8",name:"Water",category:"Water",source:"Supplier"},{id:"9",name:"Soda",category:"Mixers",source:"Supplier"}],recipes:[],juices:[{id:7,name:"Orange"}],venues:[],contacts:[]}:
    {breakdownRows:[row],issues:[],order:[row],totals:{net:10,vat:2,gross:12},meta:{}};
  await mountPoUI({$,call,say:console.log,showTool:()=>{},getProfile:()=>({role:"Admin"})}).openNew({event:{id:"test",no:"2",date:"2026-12-22",sessions:sessions.map(name=>({name,pax:name==="Lunch"?120:100,pack:"None"}))},venue:{name:"Test venue"},stamp:"sample"});
 });

 await page.locator('[data-linked-meal="Dinner"]').getByText(/Diamond/).waitFor();
 assert.equal(await page.locator("#po-b").inputValue(),"100");
 assert.equal(await page.locator("#po-hall-Reception").isVisible(),false);
 assert.match(await page.locator('[data-linked-meal="Lunch"]').innerText(),/Standard Soft/);
 await page.click('#po-linked-editor summary');
 for(const width of [1000,691,390]){
  await page.setViewportSize({width,height:820});
  const boxes=page.locator('.dp-premium-layout,.dp-category-layout,.dp-premium-main');
  assert.ok(await boxes.count()>=3);
  assert.ok(await boxes.evaluateAll(ns=>ns.every(n=>n.clientWidth>=240&&n.scrollWidth<=n.clientWidth+1)));
 }
 await page.locator(".dp-meal-row select").first().selectOption("table-only");
 assert.match(await page.locator('[data-linked-meal="Breakfast"]').innerText(),/Table Only/);
 assert.equal(await page.locator("#po-linked-picker").evaluate(n=>n.readPackagePreview().find(r=>r.session==="Breakfast").name),"Table Only");
 // Exercise the production preview listener with a saved draft response.
 const app=readFileSync(new URL("../public/app.mjs",import.meta.url),"utf8");
 const start=app.lastIndexOf('document.addEventListener("click"',app.indexOf("n?.dataset?.sheetPreview"));
 const handler=app.slice(start,app.indexOf("},true);",start)+8);
 await page.addScriptTag({content:`{
  const signedIn={},say=msg=>{throw Error(msg)},loadWorkspaceModule=(_,load)=>load();
  const call=async()=>({event:{id:"test",sessions:["Breakfast","Lunch","Dinner"].map(name=>({name,pax:100}))},sheet:{status:"Draft",revision:1,data:{}}});
  ${handler}
 }`});
 const [popup]=await Promise.all([page.waitForEvent("popup"),page.click("[data-sheet-preview]")]);
 await popup.locator("iframe").waitFor();
 assert.match(await popup.locator("body").innerText(),/Breakfast · Table Only/);
 assert.match(await popup.locator("body").innerText(),/Dinner · Diamond/);
 await popup.frameLocator("iframe").getByText(/LIVE REFERENCE PREVIEW/).waitFor();
 await popup.close();
 await page.click('[data-page="Lunch"]');
 await page.locator('.po-product-line').first().waitFor();
 for(const width of [390,691,1000]){
  await page.setViewportSize({width,height:820});
  assert.ok(await page.locator('.po-product-line').evaluateAll(ns=>ns.every(n=>n.clientWidth>=180&&n.scrollWidth<=n.clientWidth+1)));
 }
 await page.click('[data-page="combined"]');
 assert.deepEqual(await page.locator('#po-order-table table').first().locator('thead th.po-num').allTextContents(),["Bf","L","Dinner"]);
 assert.ok(await page.getByText(/Review · Reception 2/).count());
 assert.deepEqual(errors,[]);
 console.log("Linked PO meal, draft package and layout checks passed");
}finally{await browser.close();}
