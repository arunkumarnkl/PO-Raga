// Local browser, synthetic menu data. No live sign-in or database writes.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { chromium } from 'playwright';

const require=createRequire(import.meta.url);
const base=process.env.MENUSTUDIO_URL||'http://127.0.0.1:8765/';
const browser=await chromium.launch({
 ...(process.env.MENUSTUDIO_CHROME_PATH?{executablePath:process.env.MENUSTUDIO_CHROME_PATH}:{channel:'chrome'}),
 headless:true,args:['--no-sandbox']
});
try{
 const page=await browser.newPage({viewport:{width:1440,height:900},acceptDownloads:true});
 const errors=[];
 page.on('pageerror',err=>errors.push(String(err)));
 page.on('dialog',dialog=>dialog.accept());
 await page.route('**/*',route=>{
  const url=new URL(route.request().url());
  if(url.pathname.endsWith('/security-app.js'))return route.fulfill({body:"document.body.classList.remove('ragasaan-locked')",contentType:'application/javascript'});
  if(url.pathname.endsWith('/html2pdf.bundle.min.js'))return route.fulfill({
   body:readFileSync(require.resolve('html2pdf.js/dist/html2pdf.bundle.min.js')),contentType:'application/javascript'
  });
  if(url.origin!==new URL(base).origin)return route.abort();
  return route.continue();
 });
 await page.goto(base,{waitUntil:'load'});
 await page.waitForFunction(()=>!!state.sharedCompanyLogo);
 await page.evaluate(()=>{
  eventSessions=[
   {id:'breakfast',name:'Breakfast',serviceMode:'Buffet'},
   {id:'dinner',name:'Dinner',serviceMode:'Buffet'}
  ];
  eventRecords=eventSessions.flatMap((session,i)=>Array.from({length:i?2:5},(_,j)=>({
   id:session.id+j,eventUid:session.id+j,sessionId:session.id,menuCourse:'Other',name:session.name+' dish '+j,
   desc:'Herbs and vegetables',allergens:['Milk'],mayContain:['Sesame'],dietaryType:'vegetarian',
   printFormats:['a4','a6-grid','half-a4'],tagCopies:{}
  })));
  state.designs.a4.showDescription=true;
  normalizeEventFormatRecords();
  switchTab('export');
 });
 const selector=page.locator('#raga-studio-page-choice');
 const control=page.locator('#raga-studio-page-text-size');
 const status=page.locator('#raga-studio-page-text-status');
 const format=page.locator('#raga-studio-format-choice');
 const measure=()=>page.locator('#paper-render-target > .print-sheet').evaluateAll(sheets=>sheets.map(sheet=>{
  const dish=sheet.querySelector('[data-preview-drop-item-uid] h4');
  const size=node=>node?parseFloat(getComputedStyle(node).fontSize):null;
  return {
   key:sheet.dataset.pageTextKey,text:sheet.textContent,percent:Number(sheet.dataset.pageTextSize),
   dish:size(dish),title:size(sheet.querySelector('h1')),
   description:size(dish?.parentElement.querySelector('p')),
   allergens:size(sheet.querySelector('.raga-declared-allergens')),
   logo:sheet.querySelector('[data-page-footer-logo] img')?.offsetWidth,
   frame:sheet.querySelector('.frame-overlay')?.offsetWidth,
   width:Math.round(parseFloat(getComputedStyle(sheet).width)),height:Math.round(parseFloat(getComputedStyle(sheet).height))
  };
 }));
 await selector.selectOption('0');
 const automatic=await page.locator('#paper-render-target > .print-sheet').first().getAttribute('data-page-text-auto');
 assert.ok(Number(automatic)>100&&Number(automatic)<=150,'Sparse Buffet A4 automatically enlarges within the cap');
 await page.evaluate(()=>{window.ragaA4TextFit={buffet:'shrink',live:'shrink',cap:150};renderPreview();});
 const first=(await measure())[0];
 await selector.selectOption('1');
 const second=(await measure())[1];
 await control.selectOption('120');
 const enlarged=(await measure())[1];
 for(const k of ['dish','title','description','allergens'])assert.ok(Math.abs(enlarged[k]-second[k]*1.2)<.02,k+' scales on the selected page only');
 for(const k of ['logo','frame','width','height'])assert.ok(Math.abs(enlarged[k]-second[k])<=1,k+' stays fixed within browser rounding');
 await selector.selectOption('0');
 const untouched=(await measure())[0];
 for(const k of ['key','text','percent','dish','title','description','allergens'])assert.equal(untouched[k],first[k],'First page remains unchanged: '+k);
 await page.getByRole('button',{name:'All pages'}).click();
 assert.equal(await control.isDisabled(),true,'Selecting all does not edit multiple pages');
 await selector.selectOption('1');

 // Native print uses off-screen, unzoomed geometry and the same page override.
 await page.evaluate(()=>{
  window.print=()=>{
   window.testPrintPages=[...document.querySelectorAll('#raga-single-print-root .print-sheet')].map(p=>[p.dataset.pageTextSize,getComputedStyle(p.querySelector('[data-preview-drop-item-uid] h4')).fontSize]);
   window.dispatchEvent(new Event('afterprint'));
  };
 });
 assert.equal(await page.evaluate(()=>triggerPrint()),true);
 await page.waitForFunction(()=>!!window.testPrintPages);
 assert.deepEqual(await page.evaluate(()=>window.testPrintPages),[['100',first.dish+'px'],['120',enlarged.dish+'px']]);
 assert.equal(await page.locator('#raga-single-print-root').count(),0,'Print root is removed');
 await page.evaluate(()=>{window.print=()=>{};triggerPrint();});
 try{
  const printed=await page.pdf({preferCSSPageSize:true,printBackground:true});
  assert.equal((printed.toString('latin1').match(/\/Type \/Page\b/g)||[]).length,2,'Native print prints all pages without blank sheets');
 }finally{await page.evaluate(()=>window.dispatchEvent(new Event('afterprint')));}


 // A real PDF download and the document that was handed to the converter.
 await page.evaluate(()=>{
  const actual=window.html2pdf;
  window.html2pdf=()=>({set(options){this.options=options;return this;},from(root){
   window.testPdfPages=[...root.querySelectorAll('.print-sheet')].map(p=>[p.dataset.pageTextSize,getComputedStyle(p.querySelector('[data-preview-drop-item-uid] h4')).fontSize]);
   return actual().set(this.options).from(root);
  }});
 });
 const [pdf]=await Promise.all([page.waitForEvent('download'),page.evaluate(()=>downloadPDF())]);
 const bytes=readFileSync(await pdf.path());
 assert.equal(bytes.subarray(0,5).toString(),'%PDF-');
 assert.equal((bytes.toString('latin1').match(/\/Type \/Page\b/g)||[]).length,2,'Two actual PDF pages');
 assert.deepEqual(await page.evaluate(()=>window.testPdfPages),[['100',first.dish+'px'],['120',enlarged.dish+'px']]);

 // Round-trip the same data used by Cloud Save and JSON exports, then change
 // the dishes so a recycled page number cannot pick up the old formatting.
 const snap=await page.evaluate(()=>structuredClone(eventSnapshot()));
 assert.equal(snap.pageTextSizes.length,1);
 await page.evaluate(()=>{eventRecords[5].eventUid='replacement';normalizeEventFormatRecords();renderPreview();});
 assert.equal(await control.inputValue(),'auto','An unrelated replacement page uses its own default');
 await page.evaluate(snapshot=>restoreEventSnapshot(snapshot),snap);
 assert.equal(await control.inputValue(),'120','Exact original page restored from event data');
 await page.evaluate(snapshot=>{delete snapshot.pageTextSizes;restoreEventSnapshot(snapshot);},snap);
 assert.equal(await control.inputValue(),'auto','Legacy event clears previous event overrides');

 // Label copies inherit the sheet choice even after batch repacking.
 await format.selectOption('a6-grid');
 await selector.selectOption('1');
 await control.selectOption('130');
 const labels=await page.evaluate(()=>{
  const qty=document.querySelector('[data-batch-quantity="a6-grid"]');qty.value='2';qty.dispatchEvent(new Event('change',{bubbles:true}));
  const root=document.createElement('div');root.style.width='210mm';document.body.append(root);
  try{
   ragaBuildPrintPacket(root,'standard');
   return [...root.querySelectorAll('[data-packet-format="a6-grid"] [data-label-dish-uid]')].map(n=>[n.dataset.labelDishUid,Number(n.style.getPropertyValue('--ragasaan-fit'))]);
  }finally{root.remove();}
 });
 assert.equal(labels.filter(([id,scale])=>id==='breakfast4'&&scale>1).length,2,'Both copies keep the adjusted size');
 assert.ok(labels.filter(([id])=>id!=='breakfast4').every(([,scale])=>scale<=1),'Unadjusted labels keep format size');

 // Table card front and back are independent and remain paired.
 await format.selectOption('half-a4');
 await selector.selectOption('1');
 await control.selectOption('125');
 const card=await page.evaluate(()=>{
  const [front,back]=document.querySelectorAll('#paper-render-target > .print-sheet');
  return [front.dataset.pageTextSize,back.dataset.pageTextSize,Number(back.style.getPropertyValue('--ragasaan-fit'))];
 });
 assert.deepEqual(card,['100','125',1.25]);
 await page.getByRole('button',{name:'Reset to format default'}).click();
 assert.equal(await control.inputValue(),'auto');

 // Dense page reaches its fit limit without spilling into another page.
 await format.selectOption('a4');
 await page.evaluate(()=>{
  const fixture=eventRecords[0];
  const count=30;
  eventRecords=[...Array.from({length:count},(_,i)=>({...fixture,eventUid:'dense'+i,name:'Breakfast test dish '+i,desc:'A long description for the printed menu with herbs and vegetables.',allergens:['Milk','Mustard'],mayContain:['Sesame','Peanuts']})),...eventRecords.slice(-2)];
  normalizeEventFormatRecords();renderPreview();
 });
 await selector.selectOption('0');
 const before=(await measure()).map(p=>p.key);
 await page.evaluate(()=>{adjustZoom(-.2);renderPreview();});
 assert.deepEqual((await measure()).map(p=>p.key),before,'Preview zoom does not change pagination');

 await control.selectOption('150');
 assert.match(await status.innerText(),/reduced from 150% to fit/);
 assert.deepEqual((await measure()).map(p=>p.key),before,'Manual size cannot repaginate, move, or omit dishes');
 await page.getByRole('button',{name:'Reset to format default'}).click();
 assert.equal(await control.inputValue(),'auto');
 assert.deepEqual(errors,[]);
 console.log('PASS per-page text size, reset, safe fitting, event restore, single print/PDF, and batch label copies');
}finally{await browser.close();}
