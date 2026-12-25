import fs from 'node:fs';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {buildLocalMenuAssets} from './menu-local-build.mjs';
import {PRODUCTION_ORIGIN as origin} from '../web-migration/live/public/menu-staging-origin.mjs';
buildLocalMenuAssets();
const {MENU_LOCAL_ASSETS:files}=await import('./menu-local-assets.generated.mjs');
if(process.env.CHECK_DEPLOYED_STUDIO==='1'){
 for(const key of ['index.html','lab-bridge.mjs']){
  const response=await fetch(origin+'/__menu-local/'+key,{redirect:'error'});
  assert.equal(response.status,200);const actual=await response.text();assert.ok(actual===files[key]);files[key]=actual;
 }
 for(const key of ['menu-linked-library.mjs','planning.mjs','operations-workspaces.mjs']){
  const response=await fetch(origin+'/'+key,{redirect:'error'});assert.equal(response.status,200);
  assert.ok((await response.text())===fs.readFileSync('web-migration/live/public/'+key,'utf8'),key+' changed');
 }
}
fs.mkdirSync('proofs',{recursive:true});
const {chromium}=createRequire(import.meta.url)('playwright-core');
const runtime=createRequire(import.meta.url)('@sparticuz/chromium');
const browser=await chromium.launch({args:runtime.args,executablePath:await runtime.executablePath(),headless:true});
try{
const ctx=await browser.newContext();
await ctx.route('**/*',async route=>{
 const u=new URL(route.request().url());
 if(u.origin!==origin||route.request().method()!=='GET')return route.abort();
 if(u.pathname==='/print-document')return route.fulfill({contentType:'text/html',body:'<body></body>'});
 if(u.pathname==='/')return route.fulfill({contentType:'text/html',body:'<body></body>',headers:{'content-security-policy':"style-src 'self'"}});
 const key=u.pathname.replace(/^\/(?:__menu-local\/)?/,'')||'index.html';
 if(!u.pathname.startsWith('/__menu-local/')&&/^[a-z0-9-]+\.(css|mjs)$/.test(key)&&fs.existsSync('web-migration/live/public/'+key))return route.fulfill({contentType:key.endsWith('.css')?'text/css':'text/javascript',body:fs.readFileSync('web-migration/live/public/'+key,'utf8'),headers:{'access-control-allow-origin':'*'}});
 if(!Object.hasOwn(files,key)){console.log('Missing asset',key);return route.abort();}
 return route.fulfill({headers:{'access-control-allow-origin':'*'},contentType:key.endsWith('.html')?'text/html; charset=utf-8':key.endsWith('.css')?'text/css':key.endsWith('.png')?'image/png':'text/javascript; charset=utf-8',body:key.endsWith('.png')?Buffer.from(files[key],'base64'):files[key]});
});
await ctx.addInitScript(()=>{window.print=()=>{window.printed=true}});
const page=await ctx.newPage();page.on('pageerror',e=>console.log(e.message));page.setDefaultTimeout(10000);
await page.goto(origin);
await page.evaluate(async()=>{const m=await import('/menu-linked-library.mjs');await m.openEventThreeSample({id:'62e635a0-27ec-4410-879d-b458f17ccde4',no:3,title:'QA TEST 2412 · Proposal workflow · DO NOT BOOK',date:'2030-02-05'});});
const f=page.frames()[1];await page.waitForTimeout(500);
console.log(await f.locator('[data-print-format]:visible').allTextContents(),await f.locator('#lab-print-selected').innerText());
async function pdf(frame,name,food=true){
 const html=await frame.evaluate(food=>{const root=document.documentElement.cloneNode(true);root.querySelectorAll('script').forEach(n=>n.remove());if(!food){
  const style=document.createElement('style');
  style.textContent=Array.from(document.adoptedStyleSheets).flatMap(s=>Array.from(s.cssRules,r=>r.cssText)).join('\n');
  root.querySelector('head').append(style);
  if(document.querySelectorAll('section').length!==1||document.querySelector('section').clientHeight<1100)throw Error('Invalid beverage page');
 }if(food){const p=root.querySelector('#raga-single-print-root');if(!p)throw Error('Missing print root');root.querySelector('body').replaceChildren(...root.querySelectorAll('body style'),p);}return '<!doctype html>'+root.outerHTML},food);
 const p=await ctx.newPage();p.setDefaultTimeout(5000);await p.goto(origin+'/print-document');await p.setContent(html,{waitUntil:'load'});await p.emulateMedia({media:'print'});await p.evaluate(()=>document.fonts.ready);
 console.log(name,await p.evaluate(()=>[document.body.innerText.slice(0,86),document.querySelectorAll('[data-label-dish-uid]').length]));
 const counts=await p.evaluate(()=>[document.querySelectorAll('[data-label-dish-uid]').length,document.querySelectorAll('.print-sheet,body>section').length,document.querySelectorAll('article').length,document.querySelectorAll('[data-overflow-warning]').length]);
 assert.deepEqual(counts,[({'A6':8,'A8':8,'Fold-Tags':8,Canape:6})[name]||0,['A6','Table-Card'].includes(name)?2:1,name==='Drink-Tags'?4:0,0],name);
 await p.pdf({path:'proofs/'+name+'.pdf',format:'A4',printBackground:true,preferCSSPageSize:true});await p.close();
}
for(const [i,fmt] of ['a4','a4-live','half-a4','a8-grid','foldtags-grid','a6-grid','canape-grid'].entries()){
 const tile=f.locator('[data-print-format="'+fmt+'"]');assert.ok(await tile.isVisible(),fmt);
 await tile.click();await f.locator('#lab-print-selected').click();await page.waitForTimeout(170);
 if(await f.locator('#raga-single-print-root').count())await pdf(f,['A4','Live-Station','Table-Card','A8','Fold-Tags','A6','Canape'][i]);else throw Error('Blocked '+fmt);
 await f.evaluate(()=>window.dispatchEvent(new Event('afterprint')));
}
await page.getByText('Sample beverage menu').click();
for(const [n,name] of [['A4 drinks menu','Bar'],['Reception A4','Reception'],['Fold labels','Drink-Tags']]){
 await page.getByText(n).click();await pdf(page.frames().at(-1),name,false);
}
}finally{await browser.close()}
