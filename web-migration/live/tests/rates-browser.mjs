import chrome from '@sparticuz/chromium';
import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {salesPage} from '../sales-page.mjs';
import {execFileSync} from 'node:child_process';
for(const width of [390,1440]){
const browser=await chromium.launch({executablePath:await chrome.executablePath(),args:chrome.args});
try{
 const p=await browser.newPage({viewport:{width,height:960},hasTouch:width===390});
 p.setDefaultTimeout(8000);
 const response=salesPage(false,true,false,true),html=await response.text();
 await p.route('**/*',route=>route.request().method()==='GET'?route.fulfill({body:html,headers:Object.fromEntries(response.headers)}):route.fulfill({json:{}}));
 await p.goto('https://demo.test/');
 p.on('dialog',d=>d.accept());
 await p.evaluate(()=>{
  window.record={edit:true,rev:0,venue:'Manor'};
  window.launch=()=>openRateLibrary(record,'v',async(action,payload)=>{
   if(action==='savePriceBook'){window.record={...payload,rev:record.rev+1,edit:true};return {ok:true}}
   if(action==='exportPriceBook')return record;
   throw Error('Unexpected action')
  },()=>{});
  launch()
 });
 const click=title=>p.getByRole('button',{name:title,exact:true}).click();
 const download=async(name,path)=>{const wait=p.waitForEvent('download');await click(name);await(await wait).saveAs(path)};
 const upload=path=>p.locator('.rateBook input[type=file]').setInputFiles(path);
 await download('Sample template','/tmp/sample.xlsx');
 await upload('/tmp/sample.xlsx');
 await p.getByText(/Replace all sample data/).waitFor();
 execFileSync('python3',['-c',`from zipfile import ZipFile,ZIP_DEFLATED
with ZipFile('/tmp/sample.xlsx') as src,ZipFile('/tmp/new.xlsx','w',compression=ZIP_DEFLATED) as dest:
 for path in src.namelist():
  data=src.read(path)
  if path.endswith('/sheet1.xml'):data=data.replace(b'>Sample venue<',b'>Manor<').replace(b'>Sample<',b'>Ready<')
  dest.writestr(path,data)`]);
 await upload('/tmp/new.xlsx');
 await p.getByText(/Import preview/).waitFor();
 assert.equal(await p.locator('dialog.rateBook tbody tr').count(),25);
 const invalid=async(label,value)=>{
  const input=p.getByLabel(label,{exact:true}),before=await input.inputValue();
  await input.fill(value);
  await click('Review & save');
  const link=p.locator('.rbError .raga-warning-link');
  if(width===390)await link.tap();else await link.click();
  await input.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true)))));
  assert.ok(await input.evaluate(n=>{const r=n.getBoundingClientRect();return n===document.activeElement&&r.top>=0&&r.bottom<=innerHeight&&parseFloat(getComputedStyle(n).outlineWidth)>=3}),label);
  await input.fill(before);
 };
 await invalid('Selling price band 1','0');
 await invalid('Name item 2','');
 await invalid('Cost excl. VAT item 3','-1');
 await invalid('Selling price item 5','-1');
 console.log('Pricing warning focus passed',width);
 await p.getByLabel('Selling price band 1',{exact:true}).fill('103.25');
 await p.getByLabel('VAT basis band 1',{exact:true}).selectOption('Exclusive');
 await click('Review & save');await click('Confirm & save rates');
 const saved=await p.evaluate(()=>record);assert.equal(saved.bands[0],12390);assert.equal(saved.library.length,20);
 await p.evaluate(()=>launch());
 await download('Export Excel','/tmp/again.xlsx');
 execFileSync('python3',['-c',`from zipfile import ZipFile
import xml.etree.ElementTree as et
with ZipFile('/tmp/again.xlsx') as z:
 assert not z.testzip()
 for f in z.namelist():et.fromstring(z.read(f))
 assert b'Sample venue' not in z.read('xl/worksheets/sheet1.xml')`]);
 await upload('/tmp/again.xlsx');
 await p.getByText(/Import preview/).waitFor();
 await click('Review & save');await p.getByText('No rate changes to save.').waitFor();
 await click('+ Add item');
 await p.getByLabel('Name item 21',{exact:true}).fill('Custom dinner');
 await p.getByLabel('Selling price item 21',{exact:true}).fill('62.95');
 await p.getByLabel('Cost excl. VAT item 21',{exact:true}).fill('25');
 await click('Review & save');await click('Confirm & save rates');
 assert.equal(await p.evaluate(()=>record.library.at(-1).price),6295);
 console.log('Verified Excel sample guard, import, manual editing, VAT and round trip')
}finally{await browser.close()}

}
