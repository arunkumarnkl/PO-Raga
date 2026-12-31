import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {resolve} from "node:path";
const require=createRequire(resolve(process.env.SOURCE_DIR)+"/package.json");
const {chromium}=require("playwright");
assert.equal(process.env.STAGING_ORIGIN,"https://ragasaan-po-menu-staging.arunkumarnkl.workers.dev");
assert.ok(process.env.STAGE_USERNAME&&process.env.STAGE_PASSWORD,"Staging test account required");
const browser=await chromium.launch({headless:true});
try{
 const page=await browser.newPage({viewport:{width:1440,height:900}});
 await page.goto(process.env.STAGING_ORIGIN,{waitUntil:"domcontentloaded"});
 const login=page.locator("#login-form");await login.waitFor({state:"visible",timeout:45000});
 await login.locator("[name=username]").fill(process.env.STAGE_USERNAME);
 await login.locator("[name=password]").fill(process.env.STAGE_PASSWORD);
 await login.locator("button[type=submit]").click();
 await page.locator("#raga-hub").waitFor({state:"visible",timeout:45000});
 for(const width of [1440,390,320]){
  await page.setViewportSize({width,height:900});
  if(width<600)await page.locator("#ops-mobile-nav").waitFor({state:"visible",timeout:15000});
  await page.evaluate(async()=>{
   document.querySelector("#bar-stage-test")?.remove();
   const {mountEventBarLogisticsControls}=await import("/alcohol-logistics-ui.mjs");
   const {dinnerCocktailTiming}=await import("/alcohol-staff-logistics.mjs");
   const {packageProjection}=await import("/drinks-package-master.mjs");
   const host=document.createElement("div");host.id="bar-stage-test";
   // Temporary synthetic UI only; never save or interact with real events.
   document.querySelector("#workspace").prepend(host);
   window.barStageControls=mountEventBarLogisticsControls(host,{serviceSettings:{},sessions:[{name:"Reception",pax:180},{name:"Dinner",pax:200}],cocktailCounts:{Reception:1,Dinner:1},timing:dinnerCocktailTiming({dinnerStart:"21:00",eventFinish:"01:30"})});
   const notes=packageProjection([{id:"standard-soft",name:"Soft drinks",type:"soft",enabled:true,groups:[],barLogisticsSettings:{transportRate:75000}}])[0].chargeNotes;
   if(!notes.some(x=>x.includes("Breakfast excluded"))||!notes.some(x=>x.includes("Reception only: no mixologist")))throw Error("Missing applicable charge notes");
  });
  const fixture=page.locator("#bar-stage-test"),mode=fixture.getByLabel("Cocktail service",{exact:true});
  await mode.selectOption("dinner");assert.equal(await fixture.getByText("Additional charges incl. VAT: £1,600.00",{exact:true}).isVisible(),true);
  assert.equal(await fixture.getByText("Dinner service · 3h 0m · Mixologist required",{exact:true}).isVisible(),true);
  assert.equal(await fixture.locator("input[type=time]").count(),0);
  assert.equal(await fixture.getByLabel("Bar staff override (blank = suggested)").count(),1);
  const chosen=await page.evaluate(()=>window.barStageControls.read());assert.equal(chosen.sessions[1].cocktails,1);assert.equal(chosen.sessions[1].minutes,180);
  await mode.selectOption("reception");assert.equal(await fixture.getByText("Additional charges incl. VAT: £1,200.00",{exact:true}).isVisible(),true);
  await page.evaluate(()=>document.querySelector("#bar-stage-test").remove());
 }
 console.log("Authenticated staging: event Bar mode and selected count, shared staffing, overnight timing and VAT totals passed at desktop, 390px and 320px. No real events written.");
}finally{await browser.close();}
