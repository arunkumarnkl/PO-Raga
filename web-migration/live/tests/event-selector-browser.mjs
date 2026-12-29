import chromium from '@sparticuz/chromium';
import {chromium as pw} from 'playwright-core';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const browser=await pw.launch({executablePath:await chromium.executablePath(),args:chromium.args,headless:true});
try{
 const page=await browser.newPage();
 page.setDefaultTimeout(4500);
 for(const width of [390,1440]){
  await page.setViewportSize({width,height:820});
  await page.setContent('<!doctype html><main id="workspace"><div class="ops-work-tools"><label>Event<select><option value="">Choose event</option></select></label></div></main>');
  for(const css of ['style','operations-workspaces','operations-theme','po-wizard'])await page.addStyleTag({path:'public/'+css+'.css'});
  await page.addScriptTag({type:'module',content:readFileSync('public/event-search.mjs','utf8')+'\nwindow.mount=mountEventSelector;'});
  await page.evaluate(()=>{
   const s=document.querySelector('select');
   const events=Array.from({length:2502},(_,i)=>({id:String(i),bookingCode:'EV-'+i,no:'R'+i,date:'2027-07-08',venue:'Róyal Hall',brideName:i===2499?'Nisha':'Other',groomName:'Sam'}));
   for(const e of events.slice(0,2501))s.add(new Option(e.no,e.id));
   s.lastElementChild.disabled=true;s.options[2499].hidden=true;
   window.changes=0;s.onchange=()=>window.changes++;
   window.mount(s,events);window.mount(s,events);
  });
  const q=page.locator('.eventQuery'),choices=page.locator('.eventChoice');
  await q.focus();assert.equal(await choices.count(),30);
  for(const term of ['R2498','R2500','R2501']){await q.fill(term);assert.equal(await choices.count(),0)}
  await q.fill('royal nisha sam 8/7/2027');
  assert.equal(await choices.count(),1);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await q.press('Enter');assert.equal(await page.locator('select').inputValue(),'2499');
  await q.fill('EV-1245');await choices.first().click();
  assert.equal(await page.locator('select').inputValue(),'1245');assert.equal(await page.evaluate(()=>window.changes),2);
  console.log(width,'event selector passed');
 }
}finally{await browser.close()}
