import chromium from '@sparticuz/chromium';
import {chromium as pw} from 'playwright-core';
import assert from 'node:assert/strict';
import {fixture} from './account-fixture.mjs';
import {salesRoute} from '../sales.mjs';
const {env,db}=fixture();
const browser=await pw.launch({executablePath:await chromium.executablePath(),args:chromium.args,headless:true});
try{
 const page=await browser.newPage({viewport:{width:390,height:844}});
 page.setDefaultTimeout(4500);
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 const ctx={session:{role:'Admin',id:'sales'},accountsEnabled:true,options:async()=>({eventTypes:['Wedding'],venues:[{name:'Addington Palace',id:'aa',shortCode:'ADP'}]})};
 const pixel=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64');
 env.ASSETS={fetch:()=>new Response(pixel,{headers:{'content-type':'image/png'}})};
 await page.route('https://example.test/**',async route=>{
  const r=route.request();
  if(r.url().endsWith('auth/me'))return route.fulfill({json:{csrf:'test'}});
  const req=new Request(r.url(),{method:r.method(),headers:{...r.headers(),Origin:'https://example.test'},body:r.postData()||undefined});
  const res=await salesRoute(req,env,ctx);
  await route.fulfill({status:res.status,headers:Object.fromEntries(res.headers),body:await res.body&&Buffer.from(await res.arrayBuffer())});
 });
 const click=name=>page.getByRole('button',{name,exact:true}).click();
 await page.goto('https://example.test/api/sales');
 await click('Gallery');
 await page.getByText('73 items').waitFor();
 await page.getByLabel('Filter cuisine').selectOption('Gujarati');
 await page.getByText(/Gujarati thali/).first().waitFor();
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await click('Create proposal');
 await page.getByRole('combobox',{name:'Venue',exact:true}).selectOption('aa');
 await page.getByRole('button',{name:'+ Add line'}).nth(1).click();
 await page.getByLabel('Cuisine',{exact:true}).fill('South Indian');
 await page.getByLabel('Serving style').fill('Buffet');await page.getByLabel('Serving style').blur();
 await click('Client portal preview');
 await page.locator('.cover img').waitFor();
 await page.getByText(/Gold chafers/).first().waitFor();
 assert.equal(await page.getByText(/North Indian favourites/).count(),0);
 assert.equal(await page.locator('.cover img').getAttribute('alt'),'Addington Palace');
 assert.deepEqual(errors,[]);console.log('Mobile gallery and cover, cuisine and service matches passed')
}finally{await browser.close();db.close()}
