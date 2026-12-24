// Offline QA. Optional QA_LEADS uses a populated test copy of the Sale Leads template.
import chromium from '@sparticuz/chromium';
import {chromium as pw} from 'playwright-core';
import assert from 'node:assert/strict';
import {salesRoute} from '../sales.mjs';
import {fixture} from './sales-fixture.mjs';
import {readFileSync} from 'node:fs';
const {env,staff,db}=fixture();
staff.session.role='Admin';
staff.brand=async()=>({name:'Example Catering',email:'team@example.test'});
const browser=await pw.launch({executablePath:await chromium.executablePath(),args:chromium.args,headless:true});
try{
 let ctx=staff,bookings=0;
 staff.create=async()=>({ok:true,id:"test-event-"+(++bookings)});
 const page=await browser.newPage({viewport:{width:Number(process.env.QA_WIDTH||390),height:844}});
 page.setDefaultTimeout(4000);
 page.on('dialog',d=>d.accept());
 page.on('pageerror',e=>console.error(e.message));
 await page.route('**/*',async route=>{
  const r=route.request(),url=new URL(r.url());
  if(url.pathname==='/api/auth/me')return route.fulfill({json:{csrf:'test'}});
  if(url.pathname==='/planning-import.mjs')return route.fulfill({contentType:'text/javascript',body:readFileSync(new URL('../public/planning-import.mjs',import.meta.url))});
  const req=new Request(r.url(),{method:r.method(),headers:{...r.headers(),Origin:url.origin},body:r.postData()||undefined});
  const res=await salesRoute(req,env,url.pathname==='/proposal'?{}:ctx);
  if(!res.ok)console.log(await res.clone().text());
  await route.fulfill({status:res.status,headers:Object.fromEntries(res.headers),body:await res.text()});
 });
 await page.goto('https://example.test/api/sales');
 const click=name=>page.getByText(name,{exact:true}).click();
 const fit=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await click('Settings');
 await page.getByText('Example Catering').waitFor();await click('Cancel');
 if(process.env.QA_LEADS){
  await click('Import sales leads · Excel or CSV');
  await page.locator('input[type=file]').first().setInputFiles(process.env.QA_LEADS);
  await click('Read leads');await click('Review enquiry');
 }else{
  await click('Create proposal');
  await page.getByLabel('Client email').fill('sample@example.test');
  await page.getByRole('combobox',{name:'Venue',exact:true}).selectOption('v');
  await page.getByLabel('Guests',{exact:true}).fill('10');
  await page.getByLabel('Client name').fill('A Sample');
  await page.getByLabel('Event date').fill('2030-07-02');
 }
 await page.getByLabel('Contract terms, cancellation policy and exclusions').fill('TEST ONLY. No contract or booking.');
 await fit();
 await page.getByRole('button',{name:'+ Add line'}).nth(1).click();
 await page.getByLabel('Course or item').fill('Dinner');
 await page.getByLabel('Unit price £ incl. VAT').fill('1000');
 await page.getByLabel('First function name (multi-day only)').fill('Sangeet');
 await click('+ Add function');
 await page.getByLabel('Function name',{exact:true}).fill('Wedding');
 await page.getByLabel('Function guests').fill('50');
 await page.getByLabel('Function date').fill('2030-07-04');
 await page.getByLabel('Function venue').selectOption('v');
 await page.getByLabel('Function price £ incl. VAT').fill('700');
 await click('Browse the food menu & drinks packages');
 await click('Load available choices');
 await page.getByRole('combobox',{name:'Meal',exact:true}).selectOption({index:1});
 await click('Choose');
 await page.getByText('Choose package',{exact:true}).first().evaluate(b=>{b.closest('details').open=true;b.click()});
 await fit();await click('Save & preview');
 await page.getByText('About Ragasaan',{exact:true}).waitFor();
 await fit();
 const d=JSON.parse(db.prepare('select data from sales_cases').get().data);
 assert.equal(d.schedule[0].amount,42500);
 assert.equal(d.menu.food[0].name,'Pea samosa');assert.equal(d.menu.drinks.length,1);
 console.log('Combined catalogue and multi-day booking passed')
}finally{await browser.close()}
