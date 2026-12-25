import chromium from '@sparticuz/chromium';
import {chromium as pw} from 'playwright-core';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
const browser=await pw.launch({executablePath:await chromium.executablePath(),args:chromium.args,headless:true});
try{
 const page=await browser.newPage();
 page.setDefaultTimeout(2400);
 page.on("pageerror",e=>console.log(e.message));
 await page.route("**/*",route=>{
  const name=new URL(route.request().url()).pathname.slice(1);
  if(!name)return route.fulfill({contentType:"text/html",body:'<link rel="stylesheet" href="/planning.css"><span id="role-label"></span><nav id="navigation"></nav><div id="notice"></div><div id="screen"></div><dialog id="drawer"><h2 id="drawer-title"></h2><div id="drawer-content"></div></dialog><div id="print-area"></div>'});
  const path=new URL("../public/"+name,import.meta.url);
  if(!/^[a-z0-9.-]+$/.test(name)||!existsSync(path))return route.abort();
  return route.fulfill({path:path.pathname,contentType:name.endsWith(".css")?"text/css":"application/javascript"});
 });
 await page.goto("http://127.0.0.1:8787/");
 await page.evaluate(async()=>{
  const {mountPlanning}=await import("/planning.mjs");
  const state={plans:[{id:"p",start:"2026-12-21",end:"2026-12-27"}],events:[],people:[],venues:[],teams:[],suppliers:[],config:{},staff:[],temporaryVenues:[],items:[],stock:[],catalog:[]};
  state.events=["a","b"].map(id=>({...WeeklyPlanning.blankEvent(id,"p","2026-12-23",{}),no:id,calc:{},sessions:[{name:"Lunch",pax:100}]}));
  window.fetch=async(path,request)=>{if(request?.method==="POST")window.sent=JSON.parse(request.body);
   return Response.json(path==="/api/planning"||request?.method==="POST"?{state,revision:1,role:"OPM",rights:{edit:true,delete:true}}:{revision:1,token:"t",blockers:[],choices:["sheet","files","linen","finance"].map(key=>({key,label:key}))})};
  await mountPlanning({host:document,workspace:true,initialPlan:"p"});
 });
 const buttons=page.locator("tr[data-plan-row] td:last-child [data-op=remove]");
 assert.equal(await buttons.count(),2);
 await buttons.last().click();
 assert.match(await page.locator("#active-form").innerText(),/Event b/);
 await page.check("input[value=finance]");
 await page.check("input[value=linen]");
 await page.check("[name=confirm]");
 await page.click("#active-form button[type=submit]");
 assert.deepEqual(await page.evaluate(()=>window.sent),{revision:1,token:"t",selected:["linen","finance"],keepEvent:true,confirm:true});
 console.log("Weekly row and selected draft review passed");
}finally{await browser.close()}
