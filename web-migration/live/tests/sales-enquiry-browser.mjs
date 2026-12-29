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
  await page.locator('.step>summary').filter({hasText:'Event details'}).click();
  await page.getByLabel('Client email').fill('sample@example.test');
  await page.getByRole('combobox',{name:'Venue',exact:true}).selectOption('v');
  await page.locator('.step>summary').filter({hasText:'Meal sessions'}).click();
  await page.getByLabel('Total PAX',{exact:true}).fill('10');
  await page.getByLabel('Client name').fill('A Sample');
  await page.getByLabel('Event date').fill('2030-07-02');
 }
 await page.locator('.step>summary').filter({hasText:'Terms & conditions'}).click();
 await page.getByLabel('Contract terms, cancellation policy and exclusions').fill('TEST ONLY. No contract or booking.');
 await fit();
 await page.locator('.step>summary').filter({hasText:'Event package & optional extras'}).click();
 await page.locator('.step').filter({has:page.locator('summary').filter({hasText:'Event package & optional extras'})}).getByRole('button',{name:'+ Add line'}).click();
 await page.getByLabel('Course or item').fill('Dinner');
 await page.getByLabel('Unit price £ incl. VAT').fill('1000');
 await click('Client portal preview');
 await page.getByText('About Ragasaan',{exact:true}).waitFor();
 assert.equal(await page.getByRole('button',{name:/Sign revision/}).isEnabled(),false);
 assert.equal(await page.getByText('Private enquiry details').count(),0);
 assert.equal(db.prepare('select count(*) n from sales_cases').get().n,0);
 await fit();await click('Back to editor');
 assert.equal(await page.getByLabel('Course or item').inputValue(),'Dinner');
 await click('Save & review');
 await page.getByText('About Ragasaan',{exact:true}).waitFor();
 await fit();
 const d=JSON.parse(db.prepare('select data from sales_cases').get().data);
 assert.equal(d.schedule[0].amount,25000);
 if(process.env.QA_LEADS){
  assert.equal(d.date,'2030-07-02');assert.equal(d.lead.budget,1200000);
  assert.equal(d.lead.status,'Enquiry');assert.equal(d.lead.secondEmail,'test@example.test');
  assert.equal(d.venue,'Manor');assert.equal(d.sessions[0].pax,125)
 }
 await click('Client portal preview');await click('Back to review');
 await click('Edit proposal');await click('Review');
 await click('Enquiries');await click('Enquiry · 1');await fit();
 await click('Open');await click('Create private link');
 const invite=await page.getByLabel('link',{exact:true}).inputValue();
 const code=await page.getByLabel('code',{exact:true}).inputValue();
 await page.goto(invite);await page.getByLabel('Separate access code').fill(code);await click('View proposal');
 await page.getByLabel('Full name as signature').fill('Test Client');
 await page.getByLabel('Email on proposal').fill(d.email);
 await page.getByLabel('I accept').check();await page.getByRole('button',{name:/Sign revision/}).click();
 await page.getByText('Accepted by Test Client').waitFor();
 ctx={session:{id:'qa-director',planningRole:'GM'}};
 await page.goto('https://example.test/api/sales');await click('Signed · 1');await click('Open');
 await click('Signed copy');await click('Back to proposal');
 assert.equal(await page.getByText('Edit proposal',{exact:true}).count(),0);
 await page.getByLabel('Director approval reason').fill('Sample booking only');
 await click('Approve without full deposit');await page.getByText(/Director approved ·/).waitFor();
 ctx=staff;
 await page.reload();await click('Approved · 1');await click('Open');
 await click('Confirm & move to Planning');
 await page.getByText(/Planning event created/).waitFor();
 assert.equal(bookings,1);
 assert.equal(db.prepare('select stage from sales_cases').get().stage,'Confirmed');
 console.log('Client signing, signed copy, Director approval and Planning handoff passed');
 console.log('Staff settings, enquiry, template, preview and filters passed');
}finally{db.close();await browser.close()}
