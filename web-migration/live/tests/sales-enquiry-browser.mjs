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
 const page=await browser.newPage({viewport:{width:Number(process.env.QA_WIDTH||390),height:844}});
 page.setDefaultTimeout(4000);
 page.on('dialog',d=>d.accept());
 page.on('pageerror',e=>console.error(e.message));
 await page.route('**/*',async route=>{
  const r=route.request(),url=new URL(r.url());
  if(url.pathname==='/api/auth/me')return route.fulfill({json:{csrf:'test'}});
  if(url.pathname==='/planning-import.mjs')return route.fulfill({contentType:'text/javascript',body:readFileSync(new URL('../public/planning-import.mjs',import.meta.url))});
  const req=new Request(r.url(),{method:r.method(),headers:{...r.headers(),Origin:url.origin},body:r.postData()||undefined});
  const res=await salesRoute(req,env,staff);
  if(!res.ok)console.log(await res.clone().text());
  await route.fulfill({status:res.status,headers:Object.fromEntries(res.headers),body:await res.text()});
 });
 await page.goto('https://example.test/api/sales');
 const click=name=>page.getByText(name,{exact:true}).click();
 const fit=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await click('Settings · Event proposals');
 await page.getByText('Example Catering').waitFor();await click('Cancel');
 if(process.env.QA_LEADS){
  await click('Import sales leads · Excel or CSV');
  await page.locator('input[type=file]').first().setInputFiles(process.env.QA_LEADS);
  await click('Read leads');await click('Review enquiry');
 }else{
  await click('+ New enquiry');
  await page.getByLabel('Client name').fill('A Sample');
  await page.getByLabel('Event date').fill('2030-07-02');
 }
 await fit();
 await page.getByRole('button',{name:'+ Add line'}).nth(1).click();
 await page.getByLabel('Course or item').fill('Dinner');
 await page.getByLabel('Unit price £ incl. VAT').fill('1000');
 await click('Save & preview');
 await page.getByText('About Ragasaan',{exact:true}).waitFor();
 await fit();
 const d=JSON.parse(db.prepare('select data from sales_cases').get().data);
 assert.equal(d.schedule[0].amount,25000);
 if(process.env.QA_LEADS){
  assert.equal(d.date,'2030-07-02');assert.equal(d.lead.budget,1200000);
  assert.equal(d.lead.status,'Enquiry');assert.equal(d.lead.secondEmail,'test@example.test');
  assert.equal(d.venue,'Manor');assert.equal(d.sessions[0].pax,125)
 }
 await click('← Enquiries');await click('Enquiry · 1');await fit();
 console.log('Staff settings, enquiry, template, preview and filters passed');
}finally{db.close();await browser.close()}
