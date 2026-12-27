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
  const venues=Array.from({length:36},(_,i)=>({venueId:'V'+i,venue:'Hall & Rooms '+i,code:i===0?'ADPL':'TT'+String.fromCharCode(65+Math.floor(i/26),65+i%26),rev:0}));
  venues[4].archived=true;
  Object.assign(venues[0],{rev:2,bands:[9500],mode:'guest',capacity:100,library:[{name:'Lunch',price:800,group:1,cost:300,unit:'guest',inc:false,tax:2000,info:'Fruit'}]});
  Object.assign(venues[1],{rev:4,bands:[10000,12000],capacity:150,mode:'fixed',bandInputs:[{price:10000,inc:true,tax:0},{price:10000,inc:false,tax:2000}],library:[{name:'Lunch',price:1200,cost:0,unit:'session',group:1,info:'Different',tax:0,inc:true}]});
  await priceBook({edit:true,bulk:allVenues},'',async(action,args)=>{
   if(action==='allVenueRates')return {venues};
   if(action==='saveVenueRates'){writes.push(args);return {ok:true}}
   throw Error(action)
  },()=>{})
 });
 const click=name=>p.getByRole('button',{name,exact:true}).click();
 const download=p.waitForEvent('download');await click('Export all venues');await(await download).saveAs('/tmp/export.xlsx');
 execFileSync('python3',['-c',`import zipfile,xml.etree.ElementTree as E
with zipfile.ZipFile('/tmp/export.xlsx') as real,zipfile.ZipFile('/tmp/verify.xlsx','w') as out:
 for part in real.namelist():
  xml=real.read(part)
  E.fromstring(xml)
  if part.endswith('sheet1.xml'):
   assert xml.count(b'>Skip<')==35 and xml.count(b'>Archived<')==1 and b'ADPL' in xml and b'VAT rate 200' in xml
   xml=xml.replace(b'>Skip<',b'>Update all<',2)
  if part.endswith('sheet2.xml'):
   assert b'Lunch [2]' in xml and b'>55<' not in xml and b'>8<' in xml
  out.writestr(part,xml)
def basic(rows):
 ns='{http://schemas.openxmlformats.org/spreadsheetml/2006/main}'
 root=E.Element(ns+'worksheet')
 body=E.SubElement(root,ns+'sheetData')
 for i,row in enumerate(rows,7):
  r=E.SubElement(body,ns+'row',r=str(i))
  for j,val in enumerate(row,2):
   c=E.SubElement(r,ns+'c',r=chr(64+j)+str(i),t='inlineStr')
   E.SubElement(E.SubElement(c,ns+'is'),ns+'t').text=str(val)
 return E.tostring(root)
keys=['Venue ID','Venue name']
v=['V0','Hall & Rooms 0']
with zipfile.ZipFile('/tmp/export.xlsx') as z,zipfile.ZipFile('/tmp/master.xlsx','w') as out:
 for name in z.namelist():
  data=z.read(name)
  if name=='xl/workbook.xml':data=data.replace(b'name="Guest bands"',b'name="Venues"').replace(b'name="Items"',b'name="Venue bands"').replace(b'name="Item costs"',b'name="Items"').replace(b'name="Item settings"',b'name="START.HERE"').replace(b'name="START.HERE" sheetId="5"',b'name="Guide" sheetId="5"')
  if name.endswith('sheet1.xml'):data=basic([keys+['Revision','Import','Profile code'],v+[2,'Skip','ADPL']]+[['V'+str(i),'Hall & Rooms '+str(i),0,'Skip',''] for i in range(1,36)])
  if name.endswith('sheet2.xml'):data=basic([keys+['From guest','To guest','Method','Selling price','VAT basis','VAT rate'],v+[1,100,'Per guest',95,'Inclusive',0.2]])
  if name.endswith('sheet3.xml'):data=basic([keys+['Category','Name','Unit','Selling price','VAT basis','VAT rate','Cost excl. VAT','Inclusions'],v+['Meals','Lunch','guest',8,'Exclusive',0.2,3,'Fruit']])
  out.writestr(name,data)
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
 await click('Back to all venues');
 execFileSync('python3',['-c',`import zipfile,xml.etree.ElementTree as E
ns='{http://schemas.openxmlformats.org/spreadsheetml/2006/main}'
def col(n):
 return (col((n-1)//26) if n>26 else '')+chr(65+(n-1)%26)
def sheet(rows):
 root=E.Element(ns+'worksheet')
 body=E.SubElement(root,ns+'sheetData')
 for i,row in enumerate(rows,7):
  r=E.SubElement(body,ns+'row',r=str(i))
  for j,val in enumerate(row,2):
   c=E.SubElement(r,ns+'c',r=col(j)+str(i),t='inlineStr')
   E.SubElement(E.SubElement(c,ns+'is'),ns+'t').text=str(val)
 return E.tostring(root)
header=['Venue ID','Venue name','Capacity','Import','Method','VAT basis','VAT rate']+list(range(100,10001,100))+['Revision','Profile code']
def entry(i,cap,rates):
 return ['V'+str(i),'Hall & Rooms '+str(i),cap,'Bands only' if not i else 'Update all','Per guest','Exclusive',0.2]+rates+['']*(100-len(rates))+[0 if i else 2,'']
for token,rates in [('extra',[90,80,70,60]),('missing',[90,80]),('good',[90,80,70])]:
 with zipfile.ZipFile('/tmp/master.xlsx') as z,zipfile.ZipFile('/tmp/'+token+'.xlsx','w',zipfile.ZIP_DEFLATED) as out:
  for name in z.namelist():
   data=z.read(name)
   if name=='xl/workbook.xml':data=data.replace(b'name="Venues"',b'name="Guest bands"')
   if name.endswith('sheet1.xml'):data=sheet([header,entry(0,250,rates),entry(35,10000,[50]*100)])
   if name.endswith('sheet3.xml'):data=data.replace(b'>V0<',b'>V35<').replace(b'Rooms 0<',b'Rooms 35<')
   out.writestr(name,data)`]);
 for(const [token,msg] of [['extra','above capacity'],['missing','column 300'],['good','Review changes']]){
  await p.locator('input[type=file]').setInputFiles('/tmp/'+token+'.xlsx');
  await p.waitForFunction(s=>document.body.innerText.includes(s),msg);
  assert.equal(await p.evaluate(()=>writes.length),2)
 }
 await click('Confirm & save 2 venues');
 const [first,last]=await p.evaluate(()=>writes[2].changes);
 assert.equal(first.capacity,250);assert.deepEqual(first.bands,[10800,9600,8400]);
 assert.equal(first.library[0].cost,300);assert.equal(last.library[0].name,'Lunch');
 assert.equal(last.capacity,10000);assert.equal(last.bands.length,100)
 await click('Back to all venues');
 execFileSync('python3',['-c',`import zipfile,xml.etree.ElementTree as E
ns='{http://schemas.openxmlformats.org/spreadsheetml/2006/main}'
def sheet(rows):
 root=E.Element(ns+'worksheet')
 body=E.SubElement(root,ns+'sheetData')
 for i,row in enumerate(rows,7):
  r=E.SubElement(body,ns+'row',r=str(i))
  for j,val in enumerate(row,2):
   c=E.SubElement(r,ns+'c',r=chr(64+j)+str(i),t='inlineStr')
   E.SubElement(E.SubElement(c,ns+'is'),ns+'t').text=str(val)
 return E.tostring(root)
for key,cost in [('noCost',''),('items','3.50')]:
 with zipfile.ZipFile('/tmp/good.xlsx') as z,zipfile.ZipFile('/tmp/'+key+'.xlsx','w',zipfile.ZIP_DEFLATED) as out:
  for name in z.namelist():
   data=z.read(name)
   if name=='xl/workbook.xml':data=data.replace(b'name="Venue bands"',b'name="Item costs"').replace(b'name="START.HERE"',b'name="Item settings"')
   if name.endswith('sheet1.xml'):data=data.replace(b'>Bands only<',b'>Items only<')
   if name.endswith('sheet2.xml'):data=sheet([['Venue ID','Venue name','Lunch','Gold'],['V35','Hall & Rooms 35',4,25],['V0','Hall & Rooms 0',cost,15]])
   if name.endswith('sheet3.xml'):data=sheet([['Venue ID','Venue name','Gold','Lunch'],['V0','Hall & Rooms 0',50,8],['V35','Hall & Rooms 35',60,'']])
   if name.endswith('sheet4.xml'):data=sheet([['Category','Name','Unit','VAT basis','VAT rate','Inclusions'],['Meals','Lunch','guest','Exclusive',0.2,'Buffet'],['Packages','Gold','guest','Inclusive',0.2,'Dinner']])
   out.writestr(name,data)`]);
 for(const [key,msg] of [['noCost','Enter a cost for Lunch'],['items','Review changes']]){
  await p.locator('input[type=file]').setInputFiles('/tmp/'+key+'.xlsx');
  await p.waitForFunction(s=>document.body.innerText.includes(s),msg);
  assert.equal(await p.evaluate(()=>writes.length),3)
 }
 await click('Confirm & save 2 venues');
 const [a,b]=await p.evaluate(()=>writes[3].changes);
 assert.deepEqual(a.bands,[9500]);assert.equal(a.capacity,100);
 assert.deepEqual(a.library.map(x=>[x.name,x.price,x.cost,x.inc]),[['Lunch',800,350,false],['Gold',5000,1500,true]]);
 assert.equal(b.library.length,1);assert.equal(b.library[0].price,6000);assert.equal(b.library[0].cost,2500);
 await click('Back to all venues');
 await p.locator('input[type=file]').setInputFiles('/tmp/verify.xlsx');
 await p.waitForFunction(()=>document.querySelector('.rbError').textContent||document.body.innerText.includes('Review changes'));
 assert.equal(await p.locator('.rbError').textContent(),'');
 await click('Confirm & save 2 venues');
 const [v,w]=await p.evaluate(()=>writes[4].changes);
 assert.equal(v.venueId,'V0');assert.equal(v.library[0].cost,300);assert.equal(w.library[0].name,'Lunch');assert.equal(w.library[0].cost,0);
 assert.equal(w.library[0].unit,'session');assert.equal(w.bandInputs[1].inc,false);assert.deepEqual(w.bands,[10000,12000]);
}finally{await browser.close()}
