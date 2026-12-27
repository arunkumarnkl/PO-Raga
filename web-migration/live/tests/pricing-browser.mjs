import chrome from '@sparticuz/chromium';
import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {salesPage} from '../sales-page.mjs';
const browser=await chromium.launch({executablePath:await chrome.executablePath(),args:chrome.args});
try{
 const p=await browser.newPage({viewport:{width:1536,height:1024}});
 p.setDefaultTimeout(6000);
 p.on('pageerror',e=>console.error('Page error',e.message));p.on('dialog',d=>d.accept());
 const response=salesPage(false,true,false,true),html=await response.text();
 await p.route('**/*',route=>route.request().method()==='GET'?route.fulfill({body:html,headers:Object.fromEntries(response.headers)}):route.fulfill({json:{}}));
 await p.goto('https://demo.test/');
 await p.evaluate(()=>{
  startPricing({title:'Example',date:'2027-06-01',venueId:'v',sessions:[{name:'Dinner',pax:80}],lines:[],schedule:[]},{venue:'Manor',capacity:250,mode:'guest',bands:[5000,4500,4000]},null,(q,l)=>window.applied=l,pricingCSS,studioMath,studioCharge)
 });
 const total=p.locator('.pricingModal .money');
 assert.match(await total.innerText(),/4,000/);
 await p.getByLabel('Guest count',{exact:true}).fill('101');await p.keyboard.press('Tab');
 assert.match(await total.innerText(),/4,545/);
 await p.locator('.pricingModal nav').getByText('Rooms').click();
 await p.locator('.pricingModal .card').first().dragTo(p.locator('.drop'));
 await p.getByLabel('Venue hire price').fill('100');
 assert.match(await total.innerText(),/4,645/);
 await p.getByText('Apply to proposal',{exact:true}).click();
 assert.equal(await p.evaluate(()=>window.applied.price),464500);
}finally{await browser.close()}
