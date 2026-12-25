import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {buildLocalMenuAssets} from './menu-local-build.mjs';
import {PRODUCTION_ORIGIN as origin} from '../web-migration/live/public/menu-staging-origin.mjs';
buildLocalMenuAssets();
const {MENU_LOCAL_ASSETS:files}=await import('./menu-local-assets.generated.mjs');
const require=createRequire(import.meta.url);
if(process.env.CHECK_DEPLOYED_STUDIO==='1'){
 for(const key of ['index.html','lab-bridge.mjs']){
  const res=await fetch(origin+'/__menu-local/'+key,{redirect:'error',signal:AbortSignal.timeout(20000)});
  assert.equal(res.status,200);
  const source=await res.text();
  assert.ok(source===files[key],'Production renderer mismatch: '+key);
  files[key]=source;
 }
 console.log('Production HTML and bridge matched. Running isolated print checks.');
}
const bundled=process.env.STUDIO_CI_BROWSER==='1';
const {chromium}=require(bundled?'playwright-core':'playwright');
const runtime=bundled?require('@sparticuz/chromium'):null;
const browser=await chromium.launch({args:runtime?.args,executablePath:runtime?await runtime.executablePath():process.env.CHROMIUM_PATH||undefined,headless:true});
try{
const ctx=await browser.newContext();
await ctx.route('**/*',async route=>{
 const u=new URL(route.request().url());
 if(u.origin!==origin||route.request().method()!=='GET')return route.abort();
 if(u.pathname==='/')return route.fulfill({contentType:'text/html',body:'<!doctype html><body></body>'});
 const key=u.pathname.replace(/^\/(?:__menu-local\/)?/,'')||'index.html';
 if(!Object.hasOwn(files,key)){console.log('Missing asset',key);return route.abort();}
 return route.fulfill({headers:{'access-control-allow-origin':'*'},contentType:key.endsWith('.html')?'text/html; charset=utf-8':key.endsWith('.css')?'text/css':key.endsWith('.png')?'image/png':'text/javascript; charset=utf-8',body:key.endsWith('.png')?Buffer.from(files[key],'base64'):files[key]});
});
await ctx.addInitScript(()=>{window.print=()=>{if(window.failPrint)throw Error("Print unavailable");const root=document.querySelector('#raga-single-print-root');const dish=root.querySelector('[data-print-dish-field="name"]'),allergen=root.querySelector('.raga-declared-allergens');
 window.qaResult={ratio:parseFloat(getComputedStyle(dish).fontSize)/parseFloat(getComputedStyle(allergen).fontSize),cards:root.querySelectorAll(".paper-a8-single,.paper-foldtags-single,.paper-a6-single,.paper-canape-single").length,sheets:root.querySelectorAll('.print-sheet').length,stamp:!!root.querySelector('.lab-proof-stamp'),text:root.textContent};};});
const page=await ctx.newPage();page.setDefaultTimeout(10000);
page.on('pageerror',e=>console.log('Page error',e.message.slice(0,220)));
page.on('console',m=>{if(m.type()==='error')console.log('Console',m.text().slice(0,160))});
await page.goto(origin);
const formats=['a4','a4-live','half-a4','a8-grid','foldtags-grid','a6-grid','canape-grid'];
await page.evaluate(async formats=>{
 const {openIntegratedRenderer}=await import('/menu-renderer-direct.mjs');
 const sessions=[{id:'lunch',name:'Lunch',serviceMode:'Buffet'},{id:'live',name:'Live Station',serviceMode:'Live Station'},{id:'dinner',name:'Dinner',serviceMode:'Plated Service'}];
 const items=formats.map((f,i)=>({id:'qa'+i,name:'Saffron Rice '+(i+1),sessionId:i===1?'live':i===2?'dinner':'lunch',menuCourse:i===1?'Live Station':i===2?'Main Course':'Other',category:'Rice',dietaryType:'vegetarian',allergens:['Milk'],mayContain:['Nuts'],draftPrintFormats:[f],draftTagCopies:i>2?{[f]:2}:{}}));
 items[4].name='Char Grilled Broccoli, Asparagus and Carrots with Lemon Gravy and Toasted Sesame Seeds';
 items[4].allergens=['Sesame'];items[4].mayContain=[];
 const savedDraft={format:'po-raga-renderer-preview-v1',printApproval:false,sourceRevision:1,snapshot:{format:'ragasaan-event-v2',title:'Synthetic QA',name:'Synthetic QA',venue:'Test hall',date:'2026-12-23',sessions,items},designs:{}};
 window.fixture=savedDraft;
 await openIntegratedRenderer(async()=>{return {savedDraft,draftRevision:1,workingPrintReady:true}},window,async()=>({revision:2}),{mount:document.body.appendChild(document.createElement('div')),printStudio:true,workspaceMode:'combined'});
},formats);
const frame=page.frames().find(f=>f.url().includes('__menu-local'));
assert.ok(frame);
for(const [i,f] of formats.entries()){
 const icon=frame.locator('[data-print-format="'+f+'"]');
 await icon.click();
 assert.equal(await icon.locator('svg').count(),1);
 if(i>2){
  await frame.locator('.tag-quick select').selectOption('2');
  assert.equal(await frame.locator('.paper-a8-single,.paper-foldtags-single,.paper-a6-single,.paper-canape-single').count(),2);
 }
 await frame.locator('#lab-print-selected').click();
 const proof=await frame.evaluate(()=>window.qaResult);
 assert.ok(proof,f);
 assert.equal(proof.cards,i>2?2:0);
 assert.equal(proof.sheets,i===2?2:1);
 if(i===4){assert.match(proof.text,/Toasted Sesame Seeds/i);assert.match(proof.text,/VSesame/);}
 console.log('Individual print passed',f);
 await frame.evaluate(()=>{window.qaResult=null;window.dispatchEvent(new Event('afterprint'));});
}
await frame.locator('#studio-jobs > summary').click();
const batch=frame.locator('#studio-jobs');
const qty=batch.locator('input[type=number]');
const prepare=batch.getByText('Prepare print jobs',{exact:true}),next=batch.getByText('Print next job / PDF');
await qty.nth(3).fill('3');
await prepare.click();
await qty.nth(3).fill('0');
assert.equal(await next.isVisible(),false);
await prepare.click();
assert.equal(await next.isVisible(),false);
for(let i=0;i<formats.length;i++)await qty.nth(i).fill(String(i===3?3:2));
for(const tag of await batch.locator('select').all())await tag.selectOption('4');
await prepare.click();
await frame.evaluate(()=>{window.failPrint=true;});
await next.click();
assert.match(await batch.innerText(),/A4 Menu paused/);
await frame.evaluate(()=>{window.failPrint=false;});
for(const [i,f] of formats.entries()){
 await next.click();
 const result=await frame.evaluate(()=>window.qaResult);
 assert.ok(result,await batch.innerText());
 const sets=i===3?3:2;
 console.log('Font ratio',f,result.ratio);
 assert.ok(Math.abs(result.ratio-1.75)<0.01);
 assert.equal(result.sheets,i===2?2*sets:sets,f);
 assert.equal(result.cards,i>2?sets*4:0,f);
 assert.equal(await frame.getByLabel('Complete format copies').inputValue(),String(sets));
 console.log(f,result.sheets,'sheets',result.cards,'tags');
 await frame.evaluate(()=>{window.qaResult=null;window.dispatchEvent(new Event('afterprint'));});
}
assert.equal(await next.isVisible(),false);
await frame.getByLabel('Complete format copies').fill('5');
assert.equal(await qty.last().inputValue(),'5');
await batch.locator('select').last().selectOption({index:0});
await frame.locator('#lab-print-selected').click();
assert.equal(await frame.evaluate(()=>window.qaResult.cards),10);
await page.evaluate(async()=>{
 const {openIntegratedRenderer}=await import('/menu-renderer-direct.mjs');
 await openIntegratedRenderer(async()=>({savedDraft:window.fixture,draftRevision:1}),window,async draft=>{window.saved=draft;return {revision:2};},{menuBuildOnly:true});
});
const editor=page.frames().filter(f=>f.url().includes('__menu-local')).at(-1);
await editor.getByText('Select dishes',{exact:true}).click();
for(const i of [1,4])await editor.getByLabel('Select Saffron Rice '+i,{exact:true}).check();
await editor.getByLabel('Copies per selected dish').selectOption('3');
await editor.getByRole('button',{name:'Apply tag copies to selected dishes',exact:true}).click();
await editor.locator('#lab-save-draft').click();
await page.waitForFunction(()=>!!window.saved);
const items=await page.evaluate(()=>window.saved.snapshot.items);
assert.equal(items.filter(i=>i.draftTagCopies?.['a8-grid']===3).length,2);
assert.deepEqual(items.find(i=>i.name==='Saffron Rice 1').draftPrintFormats,['a4','a8-grid']);
await page.evaluate(async()=>{
 const {openIntegratedRenderer}=await import('/menu-renderer-direct.mjs');
 await openIntegratedRenderer(async()=>({savedDraft:window.saved,draftRevision:2,workingPrintReady:true}),window,null,{printStudio:true,workspaceMode:'print'});
});
const reopened=page.frames().filter(f=>f.url().includes('__menu-local')).at(-1);
await reopened.locator('.lab-individual-format').filter({hasText:'A8 Tags'}).getByText('Print',{exact:true}).click();
assert.equal(await reopened.evaluate(()=>window.qaResult.cards),6);
console.log('Bulk edit reopened with 6 A8 tags for two dishes');
}finally{await browser.close()}
