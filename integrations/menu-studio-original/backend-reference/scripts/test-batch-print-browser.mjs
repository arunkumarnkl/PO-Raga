// Headless acceptance: synthetic event, no live authentication or database writes.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {readFileSync} from 'node:fs';
const base='http://127.0.0.1:8765/';
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--no-sandbox']});
try{
 const page=await browser.newPage({viewport:{width:1440,height:900}});
 const errors=[];page.on('pageerror',e=>errors.push(String(e)));
 await page.route('**/*',async route=>{
  const url=new URL(route.request().url());
  if(url.pathname.endsWith('/security-app.js'))return route.fulfill({status:200,contentType:'application/javascript',body:"/* Browser-only isolated mock, never shipped to production. */ document.body.classList.remove('ragasaan-locked');"});
  if(url.pathname.endsWith('/html2pdf.bundle.min.js'))return route.fulfill({status:200,contentType:'application/javascript',body:readFileSync('node_modules/html2pdf.js/dist/html2pdf.bundle.min.js')});
  if(url.origin!==new URL(base).origin)return route.abort();
  return route.continue();
 });
 await page.goto(base,{waitUntil:'domcontentloaded',timeout:60000});
 await page.waitForFunction(()=>typeof window.ragaBuildPrintPacket==='function');
 const result=await page.evaluate(async()=>{
  const session={id:'dinner',name:'Dinner',time:'19:00',serviceMode:'Buffet',courseServices:{},courseTimes:{}};
  eventSessions=[session];
  eventRecords=[
   {id:'a',eventUid:'soup',sessionId:'dinner',menuCourse:'Other',name:'Vegan Soup',desc:'',allergens:['Celery'],mayContain:[],dietaryType:'vegan',printFormats:['a4','a8-grid','half-a4'],tagCopies:{'a8-grid':4}},
   {id:'b',eventUid:'paneer',sessionId:'dinner',menuCourse:'Other',name:'Paneer Tikka',desc:'',allergens:['Milk'],mayContain:[],dietaryType:'vegetarian',printFormats:['a4','a8-grid','half-a4'],tagCopies:{}}
  ];
  state.layout='a4';state.design=state.designs.a4;normalizeEventFormatRecords();
  const canvas=document.createElement('canvas');canvas.width=512;canvas.height=512;
  const ctx=canvas.getContext('2d');ctx.strokeStyle='#985928';ctx.lineWidth=16;ctx.strokeRect(24,24,464,464);
  const image=canvas.toDataURL('image/png');
  for(const fmt of MENU_FORMATS){state.designs[fmt].aiBorderImage=image;state.designs[fmt].frameMotif='ai-hires';}
  const aiResults=[];
  for(const fmt of MENU_FORMATS){
   state.layout=fmt;state.design=state.designs[fmt];normalizeEventFormatRecords();renderPreview();
   const sheet=document.querySelector('#paper-render-target .print-sheet');
   const art=sheet?.querySelector('[data-ai-border]');
   const content=sheet?[...sheet.children].filter(e=>!e.hasAttribute('data-ai-border')&&!e.classList.contains('frame-overlay')):[];
   aiResults.push({fmt,art:!!art,contentAbove:content.every(e=>getComputedStyle(e).zIndex==='2'),topPadding:sheet?parseFloat(getComputedStyle(sheet).paddingTop):0});
  }
  state.layout='a4';state.design=state.designs.a4;normalizeEventFormatRecords();
  const change=(selector,value)=>{
   const e=document.querySelector(selector);if(!e)throw Error('Missing input: '+selector);
   e.value=String(value);e.dispatchEvent(new Event('change',{bubbles:true}));return e;
  };
  change('[data-batch-quantity="a4"]',15);
  change('[data-batch-quantity="a8-grid"]',3);
  change('[data-batch-quantity="event-summary"]',2);
  change('[data-batch-quantity="half-a4"]',5);
  change('[data-batch-item="soup"][data-batch-item-format="a8-grid"]',15);
  const controls={
   a4:document.querySelector('[data-batch-quantity="a4"]').value,
   a8:document.querySelector('[data-batch-quantity="a8-grid"]').value,
   card:document.querySelector('[data-batch-quantity="half-a4"]').value,
   item:eventRecords[0].tagCopies['a8-grid'],
   a4Max:document.querySelector('[data-batch-quantity="a4"]').max,
   cardMax:document.querySelector('[data-batch-quantity="half-a4"]').max
  };
  const standardRoot=document.createElement('div');standardRoot.style.width='210mm';document.body.append(standardRoot);
  const standard=window.ragaBuildPrintPacket(standardRoot,'standard');
  const standardSheets=[...standardRoot.querySelectorAll(':scope > .print-sheet')];
  const standardCounts=Object.fromEntries(['a4','a8-grid','half-a4','event-summary'].map(f=>[f,standardSheets.filter(e=>e.dataset.packetFormat===f).length]));
  const a8names=[...standardRoot.querySelectorAll('.paper-a8-single h4')].map(e=>e.textContent);
  const dietaries=[...standardRoot.querySelectorAll('.summary-a4-page .raga-dietary-logo')].map(e=>e.textContent);
  standardRoot.remove();
  const cardRoot=document.createElement('div');cardRoot.style.width='210mm';document.body.append(cardRoot);
  const cards=window.ragaBuildPrintPacket(cardRoot,'cards');
  const cardPages=[...cardRoot.querySelectorAll(':scope > .print-sheet')].map(e=>e.dataset.packetFormat);
  cardRoot.remove();
  let nativePrintCalls=0;
  window.print=()=>{nativePrintCalls++;window.dispatchEvent(new Event('afterprint'));};
  const printStarted=window.printAllFormats('cards');
  await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  const leak=!!document.getElementById('raga-batch-print-root');
  return {aiResults,controls,standard,standardCounts,a8names,dietaries,cards,cardPages,printStarted,nativePrintCalls,leak,restored:state.layout==='a4'};
 });
 for(const a of result.aiResults){
  const enabled=['a4','a4-live'].includes(a.fmt);
  assert.equal(a.art,enabled,'AI art only A4/Live: '+a.fmt);
  if(enabled){assert.equal(a.contentAbove,true,'AI underlay behind logo/content: '+a.fmt);assert.ok(a.topPadding>60,'AI frame clears top logo region: '+a.fmt);}
 }
 assert.deepEqual(result.controls,{a4:'4',a8:'3',card:'5',item:4,a4Max:'4',cardMax:'500'});
 assert.deepEqual(result.standardCounts,{'a4':4,'a8-grid':1,'half-a4':0,'event-summary':2},'One standard job excludes separate card stock');
 assert.equal(result.a8names.filter(x=>x==='Vegan Soup').length,4,'Per-dish override max 4');
 assert.equal(result.a8names.filter(x=>x==='Paneer Tikka').length,3,'Format default 3 must not multiply dish quantities');
 assert.deepEqual(result.dietaries,['VG','V','VG','V'],'Summary retains dietary V/VG for both copies');
 assert.equal(result.cards.pages,10,'Five card sets produce front+back paired sheets');
 assert.ok(result.cardPages.every(x=>x==='half-a4'),'Cards are the only pages in special stock job');
 assert.equal(result.printStarted,true);assert.equal(result.nativePrintCalls,1);assert.equal(result.leak,false);
 assert.equal(result.restored,true,'Previous menu format restored');
 await page.evaluate(()=>{
  const qty=document.querySelector('[data-batch-quantity="half-a4"]');qty.value='1';
  qty.dispatchEvent(new Event('change',{bubbles:true}));
 });
 const [cardPdf]=await Promise.all([
  page.waitForEvent('download',{timeout:120000}),
  page.evaluate(()=>window.downloadAllPDF('cards'))
 ]);
 const pdfBytes=readFileSync(await cardPdf.path());
 assert.equal(pdfBytes.subarray(0,5).toString('ascii'),'%PDF-','Combined card PDF is an actual PDF, not a print screen');
 assert.ok(pdfBytes.length>20000,'Combined PDF contains rendered card pages');
 assert.match(cardPdf.suggestedFilename(),/Table_Cards\.pdf$/,'Card stock gets its own PDF file');
 assert.equal(await page.locator('#raga-batch-print-root').count(),0,'PDF render root is cleaned');
 assert.equal((await page.evaluate(()=>window.__lastPdfExportMetrics)).sheets,2,'Card PDF contains both front and back');
 assert.deepEqual(errors,[],'No browser script errors');
 console.log('PASS 4-copy limits, per-dish quantities, separate card tray, one-click print, real two-sided PDF and A4-only AI underlays');
}finally{await browser.close();}
