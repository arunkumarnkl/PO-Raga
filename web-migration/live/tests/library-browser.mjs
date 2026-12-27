import chromium from '@sparticuz/chromium';
import {chromium as pw} from 'playwright-core';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const browser=await pw.launch({executablePath:await chromium.executablePath(),args:chromium.args,headless:true});
try{
 const page=await browser.newPage();
 page.setDefaultTimeout(5000);
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('https://qa.invalid/**',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><html><body></body></html>'}));
 await page.goto('https://qa.invalid/');
 for(const f of ['style','operations-theme','lux-menu'])await page.addStyleTag({path:'public/'+f+'.css'});
 for(const f of ['lux-menu','library-ui'])await page.addScriptTag({content:readFileSync('public/'+f+'.mjs','utf8').replaceAll('export function','function')});
 await page.evaluate(()=>{
  window.fetch=async()=>({ok:true,json:async()=>({photos:{}})});
  window.rows=[];window.saved=false;
  luxuryMenu({plans:[{session:'Dinner',course:'Starter',get:()=>rows,set:r=>window.rows=r}],dishes:[{id:'test',name:'Paneer tikka'}],save:()=>window.saved=true});
 });
 await page.click('[data-do="add:0"]');assert.equal(await page.locator('[data-rank]').count(),1);
 await page.click('[data-do="save"]');assert.equal(await page.evaluate(()=>window.saved),true);
 await page.evaluate(()=>openLibrary(async(path,m,x)=>{
  if(m==='POST'){window.photo=x;return {}}
  return {dishes:[{id:'1',name:'Paneer tikka'}],seed:{},images:[],rows:[]}
 }));
 await page.locator('input[type=file]').setInputFiles({name:'test.png',mimeType:'image/png',buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64')});
 await page.waitForFunction(()=>!document.querySelector('canvas').hidden);
 await page.getByText('Save to library').click();
 assert.equal(await page.evaluate(()=>window.photo.picture.startsWith('/9j/')&&window.photo.ref==='1'&&!window.photo.ai),true);
 await page.getByText('CRM',{exact:true}).click();
 await page.getByText('Export Excel').waitFor();
 await page.getByText('Email templates',{exact:true}).click();
 await page.getByText('Save template').waitFor();
 assert.deepEqual(errors,[]);console.log('Menu, photo upload, CRM and template browser checks passed');
}finally{await browser.close()}
