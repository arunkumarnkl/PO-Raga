import assert from 'node:assert/strict';
import {chromium} from 'playwright';

const base=process.env.MENUSTUDIO_URL||'http://127.0.0.1:8765/';
const origin=new URL(base).origin;
const api='https://ragasaan-security-api.arunkumarnkl.workers.dev';
const token='a'.repeat(64);
const browser=await chromium.launch({headless:true,args:['--no-sandbox'],...(process.env.MENUSTUDIO_CHROME_PATH?{executablePath:process.env.MENUSTUDIO_CHROME_PATH}:{channel:'chrome'})});
const page=await browser.newPage({viewport:{width:1440,height:980}});
const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
let role='planner',requests=[];
try{
 await page.route('**/*',route=>{
   const u=new URL(route.request().url());
   if(u.origin===origin)return route.continue();
   if(u.origin!==api)return route.abort();
   const headers={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'content-type,authorization','Access-Control-Allow-Methods':'GET,PUT,POST,OPTIONS'};
   if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers});
   let json={};
   const user={id:'fixture',email:'test@example.invalid',name:'Test account',role};
   if(u.pathname==='/login'){requests.push(route.request().postDataJSON());json={token,user,expiresAt:'2099-01-01T00:00:00Z'};}
   if(u.pathname==='/me')json=user;
   if(u.pathname==='/events')json={events:[]};
   if(u.pathname==='/settings/workspace-mode')json={mode:'wizard'};
   return route.fulfill({headers,json});
 });
 await page.goto(base,{waitUntil:'domcontentloaded'});
 const login=async selected=>{
   const form=page.locator('#rs-login-form');
   await form.waitFor({state:'visible'});
   await form.locator('#rs-login-workspace').selectOption(selected);
   await form.locator('#rs-email').fill('test@example.invalid');
   await form.locator('#rs-password').fill('Synthetic-test-password');
   await form.locator('button[type=submit]').click();
   await form.waitFor({state:'hidden'});
 };
 assert.equal(await page.locator('#tab-basic').isVisible(),false);
 await page.locator('#rs-login-workspace').selectOption('basic');
 assert.equal(await page.locator('#tab-basic').isVisible(),false,'Login selection alone never unlocks app');
 await login('basic');
 await page.locator('#tab-basic').waitFor({state:'visible'});
 assert.deepEqual(Object.keys(requests[0]).sort(),['email','password'],'Mode is not part of the security request');
 assert.equal(await page.locator('#tab-btn-builder').isVisible(),false);
 assert.equal(await page.locator('#rs-open-admin-qr').isVisible(),false);
 assert.equal(await page.locator('#raga-workspace-wizard').isVisible(),false);
 await page.waitForFunction(()=>state.masterDB.length>10&&!!state.sharedCompanyLogo);
 await page.evaluate(()=>{
   state.masterDB=[
     {id:'s1',name:'Sample Buffet Dal',category:'Mains',allergens:['Milk'],mayContain:[],dietaryType:'vegetarian'},
     {id:'s2',name:'Sample Live Prawn',category:'Mains',allergens:['Crustaceans'],mayContain:['Soya'],dietaryType:'none'},
     {id:'s3',name:'Sample Canapé Roll',category:'Starter',allergens:['Gluten'],mayContain:[],dietaryType:'none'},
     {id:'s4',name:'Sample Table Dessert',category:'Dessert',allergens:['Milk'],mayContain:[],dietaryType:'none'}
   ];
   RagaBasicMode.refresh();
 });
 const search=page.locator('#raga-basic-search');
 const results=page.locator('#raga-basic-results');
 const course=page.locator('#raga-basic-course');
 const match=id=>results.locator(`[data-basic-add="${id}"]`);
 assert.equal(await results.isHidden(),true);
 assert.equal(await page.locator('#raga-basic-dish').count(),0,'There is no matching-dish dropdown');
 await search.fill('sample');
 assert.equal(await results.locator('button').count(),4,'Results appear as soon as the text changes');
 await search.press('Enter');
 assert.deepEqual(await page.evaluate(()=>eventRecords),[],'An ambiguous query cannot add a dish by accident');
 await match('s1').click();
 assert.equal(await search.inputValue(),'sample','The search stays in place for adding several dishes');
 assert.equal(await match('s1').isDisabled(),true,'Already-added dishes cannot be duplicated in a section');
 await course.selectOption('Live Station');
 assert.equal(await match('s1').isEnabled(),true,'Eligibility follows the selected section');
 await match('s2').click();
 await course.selectOption('Canapé');
 await search.fill('canape roll starter');
 assert.equal(await results.locator('button').count(),1,'Supports accented names and category terms together');
 await search.press('ArrowDown');
 assert.equal(await match('s3').evaluate(el=>el===document.activeElement),true);
 await match('s3').press('Enter');
 await search.fill('no-such-dish');
 assert.equal(await results.isHidden(),true);
 assert.match(await page.locator('#raga-basic-search-help').innerText(),/No matching dishes/);
 const records=async fmt=>page.evaluate(id=>state.formatMenus[id].map(x=>x.id).sort(),fmt);
 assert.deepEqual(await records('a4'),['s1','s2','s3']);
 assert.deepEqual(await records('foldtags-grid'),['s1','s2','s3']);
 assert.deepEqual(await records('a4-live'),['s2']);
 assert.deepEqual(await records('canape-grid'),['s3']);
 assert.deepEqual(await records('a8-grid'),[]);
 assert.deepEqual(await records('half-a4'),[]);
 await page.locator('[data-basic-format="a4-live"]').click();
 assert.match(await page.locator('#paper-render-target').innerText(),/Sample Live Prawn/i);
 assert.doesNotMatch(await page.locator('#paper-render-target').innerText(),/Buffet Dal/i);
 await page.locator('[data-basic-entry="table"]').click();
 assert.equal(await search.inputValue(),'');
 await course.selectOption('Dessert');
 await search.fill('Table Dessert');
 await search.press('Enter');
 assert.deepEqual(await records('half-a4'),['s4']);
 assert.deepEqual(await records('a4'),['s1','s2','s3']);
 assert.equal(await page.locator('#paper-render-target .paper-half-a4').count(),2);
 assert.ok(await page.locator('#paper-render-target img[alt="Company Logo"]').count()>0);
 const card=page.locator('#paper-render-target .paper-half-a4');
 assert.equal(await card.nth(1).locator('[data-preview-text="tableMenuHeading"]').count(),0,'The back page has no Menu heading');
 const layout=await card.first().locator('[data-table-menu-panel]').evaluate(panel=>{
   const box=selector=>panel.querySelector(selector).getBoundingClientRect();
   const heading=box('[data-preview-text="tableMenuHeading"]');
   const space=box('[data-auto-fit-area]'),dishes=box('[data-auto-fit-flow]');
   return {top:heading.top-panel.getBoundingClientRect().top,gap:dishes.top-heading.bottom,
     centre:Math.abs((space.top+space.bottom-dishes.top-dishes.bottom)/2)};
 });
 assert.ok(Math.abs(layout.top)<1&&layout.gap>20&&layout.centre<1,'The Menu heading stays at the top while dishes centre independently');
 const capture=()=>page.evaluate(()=>{
   const host=document.createElement('div');
   host.style.cssText='position:absolute;left:-20000px;width:210mm';
   document.body.append(host);
   renderPreview(host);
   const html=host.innerHTML;host.remove();return html;
 });
 const before=await capture();
 await page.evaluate(()=>{
   window.print=()=>{window.fixturePrint=[...document.querySelectorAll('#raga-single-print-root .paper-half-a4')].length;window.dispatchEvent(new Event('afterprint'));};
 });
 await page.locator('#raga-basic-print').click();
 await page.waitForFunction(()=>window.fixturePrint===2);
 await page.evaluate(()=>{
   window.html2pdf=()=>({set(){return this;},from(n){window.fixturePDF=n.querySelectorAll('.paper-half-a4').length;return this;},async save(){}});
 });
 await page.locator('#raga-basic-pdf').click();
 await page.waitForFunction(()=>window.fixturePDF===2);
 await page.locator('#raga-mode-choice').selectOption('pro');
 await page.locator('#tab-details').waitFor({state:'visible'});
 assert.equal(await page.locator('#tab-btn-builder').isVisible(),true);
 assert.equal(await page.locator('#raga-workspace-wizard').isVisible(),true);
 assert.equal(await capture(),before,'The same Table Menu Card template, designs, assets, and records render identically');
 await page.evaluate(()=>{const saved=JSON.parse(JSON.stringify(eventSnapshot()));restoreEventSnapshot(saved);});
 await page.locator('#raga-mode-choice').selectOption('basic');
 assert.deepEqual(await records('half-a4'),['s4']);
 assert.deepEqual(await records('a4-live'),['s2']);
 assert.match(await page.locator('#raga-basic-dishes').innerText(),/Table Dessert/);
 await page.locator('#rs-logout').click();
 await page.locator('#rs-login-form').waitFor({state:'visible'});
 assert.equal(await page.locator('#rs-login-workspace').inputValue(),'basic');
 role='chef';
 await login('basic');
 await page.locator('#tab-details').waitFor({state:'visible'});
 assert.equal(await page.locator('#raga-mode-control').isVisible(),false);
 assert.equal(await page.locator('#tab-basic').isVisible(),false);
 assert.equal(await page.locator('#tab-btn-master').isVisible(),true);
 assert.deepEqual(errors,[]);
 console.log('PASS Basic/Pro login choice, instant one-click dish search with keyboard support, five print formats, separate card entry, identical Table Menu rendering, print and PDF paths, save/reload, and unchanged role access.');
}finally{await browser.close();}
