import chromium from '@sparticuz/chromium';
import {chromium as pw} from 'playwright-core';
import assert from 'node:assert/strict';
import {fixture} from './account-fixture.mjs';
import {accountRoute} from '../event-accounts.mjs';
import {salesRoute} from '../sales.mjs';
import {sha256Hex} from '../auth.mjs';
const browser=await pw.launch({executablePath:await chromium.executablePath(),args:chromium.args,headless:true});
try{
 for(const width of [390,1366]){
  const {env,db}=fixture();
  db.prepare("UPDATE sales_cases SET invitation=?,expires='2099-01-01'").run(await sha256Hex('sample:token:code'));
  const page=await browser.newPage({viewport:{width,height:880}}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
  page.setDefaultTimeout(3500);
  const origin='https://ragasaan-po-live.arunkumarnkl.workers.dev';
  await page.route('**/*',async route=>{
   const r=route.request(),path=new URL(r.url()).pathname;
   if(path==='/api/auth/me')return route.fulfill({json:{csrf:'test'}});
   const req=new Request(r.url(),{method:r.method(),headers:{...r.headers(),Origin:origin},body:r.postData()||undefined});
   const res=path==='/proposal'?await salesRoute(req,env,{accountsEnabled:true}):await accountRoute(req,env,{id:'tester'},'OPM',true);
   await route.fulfill({status:res.status,headers:Object.fromEntries(res.headers),body:await res.text()})
  });
  const click=name=>page.getByRole('button',{name,exact:true}).click();
  const fit=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await page.goto(origin+'/api/event-accounts');
  await page.getByRole('combobox',{name:'Status',exact:true}).selectOption('Test records');await fit();
  await page.getByRole('button',{name:/300205-ADP-SAMPLECLIENT/}).click();
  await page.getByText('Profit pending',{exact:false}).first().waitFor();
  for(const tab of ['Overview','Extras','Costs','Suppliers','Documents','History','Payments']){await click(tab);await fit()}
  const form=page.locator('form').filter({hasText:'Record verified payment'});
  await form.getByLabel('Reference').fill('PrivateReference');
  await form.getByLabel('Amount £').fill('0.25');await click('Record verified payment');
  await page.getByText('Payment saved.').waitFor();
  await page.goto(origin+'/proposal#sample/token');
  await page.getByLabel('Separate access code').fill('code');await click('View proposal');
  await click('My Account');await fit();
  const text=await page.locator('body').innerText();
  assert.match(text,/300205-ADP-SAMPLECLIENT/);assert.match(text,/£0.75/);assert.doesNotMatch(text,/PrivateReference|Actual costs|Profit|Stripe/);
  assert.deepEqual(errors,[]);console.log(width,'account + portal passed');
  db.close();await page.close()
 }
}finally{await browser.close()}
