import chrome from '@sparticuz/chromium';
import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const browser=await chromium.launch({executablePath:await chrome.executablePath(),args:chrome.args});
try{
 const p=await browser.newPage();
 await p.route('https://qa.test/**',r=>r.fulfill(r.request().url().endsWith('v7.mjs')?{body:readFileSync('public/v7.mjs'),contentType:'text/javascript'}:{body:'<main></main>',contentType:'text/html'}));
 await p.goto('https://qa.test/');
 await p.addStyleTag({content:readFileSync('public/v7.css','utf8')});
 for(const width of [390,1440]){
  await p.setViewportSize({width,height:900});
  await p.evaluate(async()=>{
   const {venueGrid,teamGrid,bookingReview}=await import('/v7.mjs');
   const el=document.querySelector('main');el.replaceChildren();
   await venueGrid(el,async()=>({venues:[{venueId:'1',venue:'Long venue name in the country',code:'TEST',rev:1,capacity:150,bands:[100,200]}]}),()=>{},()=>{});
   const wrap=document.createElement('div');el.append(wrap);
   wrap.innerHTML='<table><thead><tr><th>Role</th><th>Action</th></tr></thead><tbody><tr><td></td><td><button></button></td></tr></tbody></table>';
   const grid=teamGrid({wrap,head:wrap.querySelector('tr'),m:{headers:['team_role']},cols:['team_role'],labels:{team_role:'Team role'},roles:['Planner','Sales'],modes:['Email']});
   grid.row(wrap.querySelector('tbody tr'),['Sales'],0,wrap.querySelector('button'));
   const f=document.createElement('form');el.append(f);
   f.innerHTML='<select name="venue"><option value="v">Hall</option></select><datalist id="v7packages"></datalist><input name="date"><input name="title"><input name="bookingPackage"><input name="roomBilling"><div class="actions"><button type="submit" class="primary">Save</button></div>';
   bookingReview(f,{},null,{});f.requestSubmit()
  });
  assert.equal(await p.locator('.v7review').count(),1);
  assert.equal(await p.locator('input[aria-label$=" · 300"]').isDisabled(),true);
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  assert.equal(await p.locator('[aria-label="Team role"]').inputValue(),'Sales')
 }
}finally{await browser.close()}
