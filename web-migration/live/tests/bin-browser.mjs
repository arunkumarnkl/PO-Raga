import chromium from '@sparticuz/chromium';
import {chromium as pw} from 'playwright-core';
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
const browser=await pw.launch({executablePath:await chromium.executablePath(),args:chromium.args,headless:true});
try{
 const page=await browser.newPage();
 page.setDefaultTimeout(2400);
 page.on("pageerror",e=>console.log(e.message));
 await page.route("**/*",route=>{
  const name=new URL(route.request().url()).pathname.slice(1);
  if(!name)return route.fulfill({contentType:"text/html",body:'<link rel="stylesheet" href="/planning.css"><link rel="stylesheet" href="/po-wizard.css"><span id="role-label"></span><nav id="navigation"></nav><div id="notice"></div><div id="screen"></div><dialog id="drawer"><h2 id="drawer-title"></h2><div id="drawer-content"></div></dialog><div id="print-area"></div>'});
  const path=new URL("../public/"+name,import.meta.url);
  if(!/^[a-z0-9.-]+$/.test(name)||!existsSync(path))return route.abort();
  return route.fulfill({path:path.pathname,contentType:name.endsWith(".css")?"text/css":"application/javascript"});
 });
 await page.goto("http://127.0.0.1:8787/");
 await page.evaluate(async()=>{
  const {mountPlanning}=await import("/planning.mjs");
  const state={plans:[{id:"p",start:"2026-12-21",end:"2026-12-27"}],events:[],people:[],venues:[{id:"v1",name:"Test Hall"}],teams:[],suppliers:[],config:{},staff:[],temporaryVenues:[],items:[],stock:[],catalog:[]};
  state.events=["a","b"].map(id=>({...WeeklyPlanning.blankEvent(id,"p","2026-12-23",{}),no:id,title:id==="a"?"Gala":"Wedding",venueId:"v1",calc:{},sessions:id==="a"?[{name:"Lunch",pax:120}]:[{name:"Dinner",pax:150},{name:"Breakfast",pax:100},{name:"Lunch",pax:120}]}));
  window.fetch=async(path,request)=>{if(request?.method==="POST")window.sent=JSON.parse(request.body);
   return Response.json(path==="/api/planning"||request?.method==="POST"?{state,revision:1,role:"OPM",rights:{edit:true,delete:true,eventView:true,batchFields:["floorAgency","barAgency","barLead","plannerId"]}}:{revision:1,token:"t",fingerprint:"test",blockers:path.endsWith("/a")?["Issued order"]:[],choices:["sheet","files","linen","finance"].map(key=>({key,label:key}))})};
  await mountPlanning({host:document,workspace:true,initialPlan:"p"});
 });
 const buttons=page.locator("tr[data-plan-row] td:last-child [data-op=remove]");
 assert.equal(await buttons.count(),2);
 await buttons.last().click();
 assert.match(await page.locator("#active-form").innerText(),/Event b/);
 await page.check("input[value=finance]");
 await page.check("input[value=linen]");
 assert.equal(await page.locator("[name=confirm]").count(),0);await page.locator(".auto-recovery").waitFor();
 await page.click("#active-form button[type=submit]");
 assert.deepEqual(await page.evaluate(()=>window.sent),{revision:1,token:"t",selected:["linen","finance"],keepEvent:true,confirm:true});
 await page.click('[data-op=event-view][data-id=register]');
 await page.selectOption("[data-month]","");
 assert.equal(await page.locator("[data-record]").count(),2);
 assert.deepEqual(await page.locator(".meal-pax").allTextContents(),["—/120/—","100/120/150"]);
 await page.selectOption('[data-column="1"]',{index:1});
 assert.equal(await page.locator("[data-record]").count(),1);
 for(const ext of ["csv","xlsx"]){
  const [file]=await Promise.all([page.waitForEvent("download"),page.click('[data-file="'+ext+'"]')]);
  await page.click("[data-upload]");
  await page.setInputFiles("#booking-file",{name:"test."+ext,mimeType:"application/octet-stream",buffer:readFileSync(await file.path())});
  await page.locator(".import-row.possible-match").waitFor();
  assert.equal(await page.locator(".import-row").count(),1);
  await page.selectOption('[name=action]',"merge");
  await page.fill('[name=title]',"Changed");
  await page.fill('[name=Lunch]',"");
  await page.click('#import-form [type=submit]');
  await page.locator("[data-review]").waitFor();
  assert.match(await page.locator("[data-review]").innerText(),/Gala → Changed/);
  assert.equal(await page.locator("#import-form [data-review]").getByText(/Lunch/).count(),0);
  if(ext==="csv"){
   await page.click("#import-form [type=submit]");
   assert.equal(await page.evaluate(()=>window.sent.state.events.find(e=>e.id==="a").sessions[0].pax),120);
   await page.selectOption('[data-column="1"]',{index:1});
  }else await page.click('#import-form [data-op=close]');
 }
 await page.click('[data-reset]');
 await page.click('[data-single="a"]');
 await page.fill('[aria-label="Event title"]',"New gala");
 await page.getByRole("button",{name:"Save",exact:true}).click();
 assert.equal(await page.evaluate(()=>window.sent.state.events.find(e=>e.id==="a").title),"New gala");
 await page.check("[data-all]");
 await page.click("[data-edit]");
 assert.equal(await page.locator('[name=batchEvent]:checked').count(),2);
 assert.equal(await page.locator('[name=batch_barAgency]').count(),1);
 await page.click('#active-form [data-op=close]');
 await page.click("[data-delete]");
 await page.check('[value="finance"]');
 await page.click('#active-form button[type=submit]');
 await page.getByText("Issued order").waitFor();
 assert.equal(await page.locator("[name=confirm]").count(),0);await page.locator(".auto-recovery").waitFor();
 await page.click('#active-form button[type=submit]');
 await page.getByText("1 of 2 events processed.").waitFor();
 assert.deepEqual(await page.evaluate(()=>window.sent.selected),["finance"]);
 console.log("Weekly row and selected draft review passed");
}finally{await browser.close()}
