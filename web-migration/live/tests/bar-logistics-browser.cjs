// Synthetic rendering of the same Bar quote controls and server calculation.
// No customer event, live D1 write or external network request.
const {chromium}=require("playwright");
const fs=require("node:fs"),http=require("node:http"),path=require("node:path"),assert=require("node:assert/strict");
const root=path.resolve(__dirname,"../public");
const html='<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/style.css"><link rel="stylesheet" href="/operations-theme.css"></head><body class="ops-unified"><main id="workspace"><div id="host"></div></main><script type="module" src="/fixture.mjs"></script></body></html>';
const fixture=`import {mountEventBarLogisticsControls} from "/alcohol-logistics-ui.mjs";
import {dinnerCocktailTiming} from "/alcohol-staff-logistics.mjs";
window.controls=mountEventBarLogisticsControls(document.querySelector("#host"),{serviceSettings:{},sessions:[{name:"Reception",pax:180},{name:"Dinner",pax:200}],cocktailCounts:{Reception:1,Dinner:1},timing:dinnerCocktailTiming({dinnerStart:"21:00",eventFinish:"01:30"})});`;
(async()=>{
 const server=http.createServer((req,res)=>{
  if(req.url==="/"){res.setHeader("Content-Type","text/html");return res.end(html);}
  if(req.url==="/fixture.mjs"){res.setHeader("Content-Type","text/javascript");return res.end(fixture);}
  if(!/^\/[a-z0-9_-]+\.(mjs|css)$/.test(req.url)||!fs.existsSync(root+req.url))return res.writeHead(404).end();
  res.setHeader("Content-Type",req.url.endsWith(".css")?"text/css":"text/javascript");res.end(fs.readFileSync(root+req.url));
 });
 await new Promise(r=>server.listen(0,"127.0.0.1",r));
 let browser;
 try{
  browser=await chromium.launch({headless:true,executablePath:process.env.PO_TEST_CHROMIUM||undefined,args:["--no-sandbox"]});
  const page=await browser.newPage();
  for(const width of [1440,390,320]){
   await page.setViewportSize({width,height:900});await page.goto("http://127.0.0.1:"+server.address().port);await page.waitForFunction(()=>!!window.controls);
   const mode=page.getByLabel("Cocktail service",{exact:true});
   await mode.selectOption("dinner");
   assert.equal(await page.getByText("Additional charges incl. VAT: £1,600.00",{exact:true}).isVisible(),true);
   assert.equal(await page.getByText("Dinner service · 3h 0m · Mixologist required",{exact:true}).isVisible(),true);
   const out=await page.evaluate(()=>window.controls.read());assert.equal(out.sessions[1].cocktails,1);assert.equal(out.sessions[1].minutes,180);
   assert.equal(await page.getByLabel("Bar staff override (blank = suggested)").count(),1);
   assert.equal(await page.locator("input[type=time]").count(),0);
   await mode.selectOption("reception");
   assert.equal(await page.getByText("Additional charges incl. VAT: £1,200.00",{exact:true}).isVisible(),true);
   assert.equal(await page.getByText("Reception only · no mixologist",{exact:true}).isVisible(),true);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),true,"No page overflow at "+width);
  }
  console.log("Event Bar service desktop and mobile: mode, actual count, shared team, cutoff and totals verified.");
 }finally{if(browser)await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
