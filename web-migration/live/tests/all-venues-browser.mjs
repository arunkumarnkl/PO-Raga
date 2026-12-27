import chrome from '@sparticuz/chromium';
import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
const browser=await chromium.launch({executablePath:await chrome.executablePath(),args:chrome.args});
try{
 const p=await browser.newPage();
 p.setDefaultTimeout(6000);
 await p.route('**/*',r=>r.fulfill(r.request().url().endsWith('mjs')?{contentType:'text/javascript',body:readFileSync('public/pricing-library.mjs','utf8')}:{contentType:'text/html',body:'<body></body>'}));
 await p.goto('https://demo.test/');
 await p.evaluate(async()=>{
  const {priceBook,allVenues}=await import('/pricing-library.mjs');
  window.writes=[];
  const venues=Array.from({length:36},(_,i)=>({venueId:'V'+i,venue:'Hall & Rooms '+i,code:'H'+i,rev:0}));
  Object.assign(venues[0],{rev:2,bands:[9500],mode:'guest',capacity:100,library:[{name:'Lunch',price:800,group:1,cost:300,unit:'guest',inc:false,tax:2000,info:'Fruit'}]});
  await priceBook({edit:true,bulk:allVenues},'',async(action,args)=>{
   if(action==='allVenueRates')return {venues};
   if(action==='saveVenueRates'){writes.push(args);return {ok:true}}
   throw Error(action)
  },()=>{})
 });
 const click=name=>p.getByRole('button',{name,exact:true}).click();
 const download=p.waitForEvent('download');await click('Export all venues');await(await download).saveAs('/tmp/master.xlsx');
 execFileSync('python3',['-c',`import zipfile,xml.etree.ElementTree as E
with zipfile.ZipFile('/tmp/master.xlsx') as z,zipfile.ZipFile('/tmp/update.xlsx','w',zipfile.ZIP_DEFLATED) as out:
 for name in z.namelist():
  data=z.read(name)
  E.fromstring(data)
  if name.endswith('sheet1.xml'):
   assert b'V35' in data and data.count(b'>Skip<')==36 and b'SAMPLE-01' not in data
   data=data.replace(b'>Skip<',b'>Update<',1)
  if name.endswith('sheet2.xml'):data=data.replace(b'>95<',b'>105<',1)
  out.writestr(name,data)`]);
 await p.locator('input[type=file]').setInputFiles('/tmp/update.xlsx');
 await p.waitForFunction(()=>document.querySelector('.rbError').textContent||document.body.innerText.includes('Review changes'));
 assert.equal(await p.locator('.rbError').textContent(),'');
 assert.equal(await p.evaluate(()=>writes.length),0);
 await click('Confirm & save 1 venue');
 await click('Back to all venues');
 await p.locator('select').nth(0).selectOption('V0');await p.locator('select').nth(1).selectOption('V35');
 await click('Preview copy');await click('Confirm & save 1 venue');
 const [bulk,copy]=await p.evaluate(()=>writes);
 assert.equal(bulk.changes.length,1);assert.equal(bulk.changes[0].bands[0],10500);
 assert.equal(bulk.changes[0].library[0].cost,300);
 assert.equal(copy.source.venueId,'V0');assert.equal(copy.changes[0].venueId,'V35');
 assert.equal(copy.changes[0].bands[0],9500);assert.equal(copy.changes[0].venue,'Hall & Rooms 35')
}finally{await browser.close()}
