import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {resolve} from "node:path";
const require=createRequire(resolve(process.env.SOURCE_DIR)+"/package.json");
const {chromium}=require("playwright");
assert.equal(process.env.STAGING_ORIGIN,"https://ragasaan-po-menu-staging.arunkumarnkl.workers.dev");
const browser=await chromium.launch({headless:true});
try{
 const page=await browser.newPage({viewport:{width:390,height:844}});
 await page.goto(process.env.STAGING_ORIGIN,{waitUntil:"domcontentloaded"});
 const login=page.locator("#login-form");await login.waitFor({state:"visible",timeout:45000});
 await login.locator("[name=username]").fill(process.env.STAGE_USERNAME);
 await login.locator("[name=password]").fill(process.env.STAGE_PASSWORD);
 await login.locator("button[type=submit]").click();
 await page.locator("#raga-hub").waitFor({state:"visible",timeout:45000});
 await page.locator("#ops-mobile-nav").waitFor({state:"visible",timeout:15000});
 const result=await page.evaluate(async()=>{
  const m=await import("/alcohol-staff-logistics.mjs");
  const session={name:"Dinner",pax:200},input={transport:true,sessions:[{name:"Dinner",tables:7,cocktails:2,minutes:180,wineWaiters:3}]};
  const q=m.alcoholLogisticsQuote({},input,[session],2000);
  const ui=await fetch("/alcohol-logistics-ui.mjs");
  const master=await import("/drinks-package-master.mjs"),cards=await import("/drinks-package-ui.mjs");
  const pkg={id:"test",name:"Gold",type:"alcohol",enabled:true,groups:[],serviceSettings:{mixologistRate:45000}};
  const projected=master.packageProjection([pkg])[0],card=cards.drinksCard(document,projected,{});
  const picker=document.createElement("div");cards.renderPackagePicker(picker,{packages:[projected],sessions:["Dinner"]},{alcohol:{packageId:"test",selected:{}}});
  return {bar:q.sessions[0].bar,mix:q.sessions[0].mix,wine:q.sessions[0].suggestedWine,gross:q.grossPence,ui:ui.ok,notes:card.textContent.includes("£450 per person per session")&&card.textContent.includes("Additional applicable charges")&&picker.textContent.includes("£450 per person per session")};
 });
 assert.deepEqual(result,{bar:2,mix:2,wine:3,gross:260000,ui:true,notes:true});
 console.log("Alcohol logistics mobile login, embedded modules and selling calculations passed");
}finally{await browser.close();}
