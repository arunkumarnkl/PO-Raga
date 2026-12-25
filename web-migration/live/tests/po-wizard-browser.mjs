// Offline smoke test using a local calculation response and no supplier requests.
import chromium from '@sparticuz/chromium';
import {chromium as pw} from 'playwright-core';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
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
  const row={id:"7",ingredient:"Juice",category:"Juices",source:"Supplier",computed:14,quantity:14,unit:"bottle",sessionQuantities:{Lunch:4,Dinner:10},sessionEditable:{Lunch:true,Dinner:true}};
  const call=async path=>path.endsWith("options")?{alcohol:[],catalog:[],recipes:[],juices:[{id:7,name:"Orange"}],venues:[],contacts:[]}:
    {breakdownRows:[row],issues:[],order:[row],totals:{net:10,vat:2,gross:12},meta:{}};
  await mountPoUI({$,call,say:console.log,showTool:()=>{},getProfile:()=>({role:"Admin"})}).openNew();
 });
 await page.fill("#po-l","100");await page.fill("#po-d","200");
 await page.waitForSelector('#po-output:not([aria-busy=true])',{state:'attached'});
 const buttons=page.locator(".meal-track button");
 assert.deepEqual(await buttons.allTextContents(),["Event","Event-wide","Lunch","Dinner","Combined PO"]);
 const meal=async name=>page.click('[data-page="'+name+'"]');
 await meal("Lunch");
 assert.equal(await page.locator("#po-juice-Lunch").isVisible(),true);
 await page.selectOption("#po-juice-Lunch","7");
 await page.waitForSelector('#po-output:not([aria-busy=true])',{state:'attached'});
 await page.locator('.meal-review').getByText('Confirm meal').click();
 await page.waitForSelector('[data-page="Dinner"][aria-current=step]');
 assert.equal(await page.locator('#po-juice-Lunch').isVisible(),false);
 assert.equal(await page.locator('[data-po-cell="7|Lunch"]').count(),0);
 assert.equal(await page.locator('[data-po-cell="7|Dinner"]').inputValue(),"10");
 await meal("combined");
 assert.equal(await page.locator('[data-po-cell="7|Lunch"]').inputValue(),"4");
 assert.equal(await page.locator('[data-po-cell="7|Order Qty"]').isEditable(),true);
 assert.equal(await page.locator("#po-juice-Lunch").inputValue(),"7");
 assert.deepEqual(errors,[]);
 console.log("Drinks wizard passed");
}finally{await browser.close();}
