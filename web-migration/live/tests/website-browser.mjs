import chromium from '@sparticuz/chromium';
import {chromium as pw} from 'playwright-core';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const browser=await pw.launch({executablePath:await chromium.executablePath(),args:chromium.args,headless:true});
try{
 const p=await browser.newPage();
 p.setDefaultTimeout(5000);
 p.on('pageerror',e=>console.error(e.message));
 await p.route('**/*',route=>{
  const name=new URL(route.request().url()).pathname.slice(1);
  if(!name)return route.fulfill({contentType:'text/html',body:'<!doctype html><meta name="viewport" content="width=device-width"><link rel="stylesheet" href="sales-hub.css"><div id="workspace"><div id="sales-hub"></div></div>'});
  if(/^[a-z0-9-]+\.(mjs|css)$/.test(name)&&fs.existsSync('public/'+name))return route.fulfill({body:fs.readFileSync('public/'+name),contentType:name.endsWith('css')?'text/css':'text/javascript'});
  return route.abort()
 });
 const click=name=>p.getByRole('button',{name,exact:true}).click();
 for(const width of [390,1366]){
  await p.setViewportSize({width,height:880});
  await p.goto('https://test.local/');
  await p.evaluate(async()=>{
   const {webPanel}=await import('./sales-hub.mjs');
   window.logs=[];window.show=async page=>{
    const panel=document.getElementById('sales-hub');panel.replaceChildren();
    await webPanel({panel,admin:true,go:window.show,page,api:async(a,x)=>{window.logs.push([a,x]);return {storageReady:true,verified:true,config:{url:'https://ragasaan.com',platform:'Unknown'},history:[],bundles:[],packages:[{id:'bar',name:'Juices'}],gallery:[],dishes:[{id:'d',name:'Dal'}],cards:[{kind:'Food',name:'Lunch',state:'Approved',sections:[{title:'Main',items:['Dal']}]}]}}})
   };await window.show('Website integration')
  });
  await click('Save settings');
  await p.getByLabel('Platform',{exact:true}).selectOption('WordPress');
  await p.getByLabel('WordPress username').fill('sample');
  await p.getByLabel('Application password').fill('sample'.repeat(4));
  await click('Test connection');
  await p.getByText('Access verified. Nothing saved or activated.').waitFor();
  await click('Save credentials');
  await p.getByLabel('Platform',{exact:true}).selectOption('Custom');
  await p.getByLabel('Website API token').fill('sample-token-only');
  assert.ok(await p.getByLabel('Application password').isHidden());
  p.once('dialog',dialog=>dialog.accept());
  await click('Save & activate');
  assert.deepEqual(await p.evaluate(()=>window.logs.filter(([k])=>k==='webConfigure').map(([,x])=>x.mode)),['settings','test','save','activate']);
  await click('Preview package cards');
  await click('New food card');await p.getByLabel('Card title').fill('Breakfast');await click('Add dish');await click('Save draft');
  await click('New drinks card');await p.getByLabel('Drink package',{exact:true}).selectOption('bar');await click('Approve internally');
  assert.equal(await p.evaluate(()=>window.logs.filter(([k])=>k==='webSave').length),2);
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await p.evaluate(async()=>{const {openLibrary}=await import('./library-ui.mjs');openLibrary(async()=>({rows:[{status:'Unknown',name:'A',email:'a@test.test'},{status:'Granted',name:'B',email:'b@test.test',evidence:'a'}],used:0,limit:0,ready:false}),false,'crm')});
  await p.getByLabel('GDPR · email marketing',{exact:true}).selectOption('Granted');
  assert.equal(await p.getByRole('button',{name:'A · Unknown — a@test.test'}).count(),0);
  await click('Promotions');await p.getByText('Dedicated sender · Resend').waitFor();
  assert.ok(await p.getByRole('button',{name:'Review and send to one recipient'}).isDisabled());
  await click('Create or edit promotion');await click('+ New promotion');
  assert.match(await p.locator('dialog pre').innerText(),/Unsubscribe/);
  console.log('Website cards, CRM and promotions passed',width)
 }
}finally{await browser.close()}
