import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {buildLocalMenuAssets} from './menu-local-build.mjs';
import {PRODUCTION_ORIGIN as origin} from '../web-migration/live/public/menu-staging-origin.mjs';
buildLocalMenuAssets();
const {MENU_LOCAL_ASSETS:files}=await import('./menu-local-assets.generated.mjs');
const {chromium}=createRequire(import.meta.url)('playwright');
const browser=await chromium.launch({channel:'chrome',headless:true});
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
await ctx.addInitScript(()=>{window.print=()=>{const root=document.querySelector('#raga-single-print-root');window.qaResult={sheets:root.querySelectorAll('.print-sheet').length,stamp:!!root.querySelector('.lab-proof-stamp'),text:root.textContent};};});
const page=await ctx.newPage();page.setDefaultTimeout(10000);
page.on('pageerror',e=>console.log('Page error',e.message.slice(0,220)));
page.on('console',m=>{if(m.type()==='error')console.log('Console',m.text().slice(0,160))});
await page.goto(origin);
const formats=['a4','a4-live','half-a4','a8-grid','foldtags-grid','a6-grid','canape-grid'];
await page.evaluate(async formats=>{
 const {openIntegratedRenderer}=await import('/menu-renderer-direct.mjs');
 const sessions=[{id:'lunch',name:'Lunch',serviceMode:'Buffet'},{id:'live',name:'Live Station',serviceMode:'Live Station'},{id:'dinner',name:'Dinner',serviceMode:'Plated Service'}];
 const items=formats.map((f,i)=>({id:'qa'+i,name:'Saffron Rice '+(i+1),sessionId:i===1?'live':i===2?'dinner':'lunch',menuCourse:i===1?'Live Station':i===2?'Main Course':'Other',category:'Rice',dietaryType:'vegetarian',allergens:['Milk'],mayContain:['Nuts'],draftPrintFormats:[f],draftTagCopies:i>2?{[f]:2}:{}}));
 const savedDraft={format:'po-raga-renderer-preview-v1',printApproval:false,sourceRevision:1,snapshot:{format:'ragasaan-event-v2',title:'Synthetic QA',name:'Synthetic QA',venue:'Test hall',date:'2026-12-23',sessions,items},designs:{}};
 const review={savedDraft,printReviewOnly:true,productionPrintReady:true,sheetRevision:1,menuRevision:1,manifest:{complete:true,formats:formats.map((id,i)=>({id,name:id,dishes:1,tagCopies:i>2?2:null}))}};
 window.rechecks=0;
 await openIntegratedRenderer(async()=>{window.rechecks++;return structuredClone(review)},window,null,{printReviewOnly:true,printStudio:true,workspaceMode:'print'});
},formats);
const frame=page.frames().find(f=>f.url().includes('__menu-local'));
assert.ok(frame);
const failures=[];for(const [i,format] of formats.entries()){
 const button=frame.locator('#lab-print-selected');
 try{
 await frame.locator('#lab-format').selectOption(format,{force:true});
 await button.evaluate(b=>b.click());
 await frame.waitForFunction(()=>document.querySelector('#lab-print-selected').textContent.includes('Save as PDF'));
 await button.evaluate(b=>b.click());
 const result=await frame.evaluate(()=>window.qaResult);

 assert.ok(result?.sheets>0&&!result.stamp&&result.text.toLowerCase().includes('saffron rice '+(i+1)),'Expected clean service print with selected dish');
 console.log('Verified service print',format,result.sheets,'sheets',i>2?'2 tag copies':'single format');
 await frame.evaluate(()=>{window.qaResult=null;window.dispatchEvent(new Event('afterprint'))});
 }catch(e){console.log('Format failure',format,e.message,await frame.evaluate(()=>document.querySelector('#lab-print-selected')?.parentElement.innerText.slice(470,990)));failures.push(format);await frame.evaluate(()=>{window.qaResult=null;window.dispatchEvent(new Event("afterprint"))})}
}
assert.deepEqual(failures,[]);assert.equal(await page.evaluate(()=>window.rechecks),8);
}finally{await browser.close()}