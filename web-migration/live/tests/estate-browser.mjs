import chromium from '@sparticuz/chromium';
import {chromium as pw} from 'playwright-core';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
const browser=await pw.launch({executablePath:await chromium.executablePath(),args:chromium.args,headless:true});
try{
 const page=await browser.newPage();
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',route=>{
  const path=new URL(route.request().url()).pathname;
  if(path==='/')return route.fulfill({contentType:'text/html',body:readFileSync('public/index.html','utf8').replace(/<script[^>]*src="\.\/app.mjs"><\/script>/,'')});
  if(!/^\/[\w-]+\.(mjs|css)$/.test(path)||!existsSync('public'+path))return route.abort();
  return route.fulfill({contentType:path.endsWith('css')?'text/css':'application/javascript',body:readFileSync('public'+path)});
 });
 await page.goto('https://qa.test/');
 await page.evaluate(async()=>{
  const {mountOperationsDashboard}=await import('/operations-dashboard.mjs');
  const {mountPortfolioUI}=await import('/portfolio-ui.mjs');
  const $=id=>document.getElementById(id);
  document.body.classList.add('ops-unified');$('workspace').hidden=false;
  $('dashboard-home').hidden=false;
  const profile={username:"QA",role:"Standard user",portfolioRole:"Planner"};
  const event={id:'qa',no:'101',venueName:'Sample Hall',date:new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/London"}).format(new Date()),sessions:[{name:'Lunch',pax:125}]};
  const props={$,can:(_,k)=>k==='planning',getProfile:()=>profile,call:async path=>path==='/api/planning'?{state:{events:window.full?[event]:[]}}:path==='/api/ops/event-sections'?{events:window.full?[{id:'qa',no:'101',date:event.date,sections:[{label:'Menu',status:'Complete'}],percent:100,complete:1,total:1}]:[]}:{events:[],rows:[],role:'Planner',alerts:[]}};
  const dash=mountOperationsDashboard(props),overview=mountPortfolioUI(props);
  window.check=async full=>{window.full=full;dash.open(profile);await new Promise(resolve=>setTimeout(resolve,80))};
  window.overview=()=>overview.open(profile,'overview');
 });
 for(const width of [390,1440]){
  await page.setViewportSize({width,height:900});
  for(const full of [false,true]){
   await page.evaluate(full=>window.check(full),full);
   assert.equal(await page.locator('.estate-bars button').count(),7);
   assert.equal(await page.locator('.estate-readiness progress').count(),full?1:0);
   assert.equal(await page.locator('#ops-mobile-nav').isVisible(),width===390);
   assert.ok((await page.locator('#ops-insights').boundingBox()).width<=width);
   if(full){await page.locator('.estate-bars button:enabled').click();assert.match(await page.locator('#ops-kpi-detail').textContent(),/Sample Hall/)}
  }
  await page.evaluate(()=>window.overview());
  assert.equal(await page.locator('.estate-empty').count(),1,(await page.locator('#dashboard-portfolio-root').textContent()).slice(0,140));
 }
 assert.deepEqual(errors,[]);console.log("Verified populated and empty dashboard, daily drill-down, mobile navigation and empty overview at 390 and 1440");
}finally{await browser.close()}
