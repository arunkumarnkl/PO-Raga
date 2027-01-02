import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
const require=createRequire(resolve(process.env.SOURCE_DIR)+'/package.json');
const {chromium}=require('playwright');
assert.equal(process.env.STAGING_ORIGIN,'https://ragasaan-po-menu-staging.arunkumarnkl.workers.dev');
const browser=await chromium.launch({headless:true});
try{
 for(const width of [1200,600,390]){
  const page=await browser.newPage({viewport:{width,height:844}});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(process.env.STAGING_ORIGIN,{waitUntil:'domcontentloaded'});
  const login=page.locator('#login-form');await login.waitFor({state:'visible',timeout:45000});
  await login.locator('[name=username]').fill(process.env.STAGE_USERNAME);
  await login.locator('[name=password]').fill(process.env.STAGE_PASSWORD);
  await login.locator('button[type=submit]').click();
  await page.locator('#raga-hub').waitFor({state:'visible',timeout:45000});
  await page.waitForFunction(()=>document.querySelector('.salesGroup')?.parentElement?.dataset.hubGroup==='Events');
  const sections=[['Dashboard','Sales dashboard'],['Leads','Enquiries'],['Proposals','Proposals'],['Bookings','Food tastings']];
  for(let i=0;i<12;i++){
   const [section,title]=sections[i%sections.length];
   await page.evaluate(name=>{
    const group=document.querySelector('.salesGroup');
    const b=name==='Dashboard'?group.querySelector('[data-ops-module=proposals]'):[...group.querySelectorAll('.salesPrimary')].find(b=>b.textContent.trim()===name);
    if(!b)throw Error('Missing sales section '+name);b.click();
   },section);
   console.log('Checking section',width,i,section,title);
   try{await page.waitForFunction(name=>document.querySelector('#sales-hub .shTop h2')?.textContent===name,title,{timeout:12000});}
   catch(e){console.log('Navigation state',await page.evaluate(()=>({title:document.querySelector('#sales-hub .shTop h2')?.textContent,hubHidden:document.querySelector('#sales-hub')?.hidden,group:document.querySelector('.salesGroup')?.outerHTML.slice(0,3000)})));throw e;}
   await page.waitForTimeout(80);
   const state=await page.evaluate(()=>{
    const nav=document.querySelector('.ops-side-nav'),groups=nav.querySelectorAll('.salesGroup'),group=groups[0];
    const labels=[...nav.querySelectorAll('button')].map(b=>b.textContent.trim());
    const sub=[...group.querySelectorAll('.salesSideSubs button')].map(b=>b.textContent.trim());
    return {groups:groups.length,owner:group.parentElement.dataset.hubGroup,sub,
     counts:Object.fromEntries(['Follow-ups','Confirmed events','Client CRM','Event bookings'].map(x=>[x,labels.filter(t=>t===x).length]))};
   });
   assert.equal(state.groups,1);assert.equal(state.owner,'Events');
   for(const [label,count] of Object.entries(state.counts))assert.ok(count<=1,label+' duplicated: '+count);
   assert.equal(new Set(state.sub).size,state.sub.length);
   assert.ok(state.sub.includes(title),title+' missing from nested links');
  }

  // Read the wine catalogue without changing any product or client data.
  await page.evaluate(()=>document.querySelector('#open-wine-list').click());
  const wine=page.locator('#wine-list-workspace');
  await wine.waitFor({state:'visible',timeout:20000});
  await wine.getByText('Pavillon des Trois Arches Merlot',{exact:true}).waitFor({timeout:20000});
  assert.equal(await wine.locator('article').count(),18);
  // Check the Settings directory at the same viewport sizes.
  await page.evaluate(()=>document.querySelector('#open-admin-studio').click());
  const settings=page.locator('#admin-studio[data-settings-directory]');
  await settings.waitFor({state:'visible',timeout:20000});
  const search=settings.getByRole('searchbox',{name:'Search settings'});
  await search.waitFor({state:'visible'});
  await search.fill('zzzz-no-setting');
  await settings.getByText('No matching settings.').waitFor();
  await search.fill('');
  const current=settings.locator('.settings-directory-nav button[aria-current=page]');
  await current.waitFor({state:'visible'});
  const navBox=await settings.locator('.settings-directory-nav').boundingBox();
  assert.ok(navBox.width>140,'Settings navigation must be readable');
  // Exercise the real import grid against an isolated in-browser fixture.
  // The review stops before any write.
  await page.evaluate(async()=>{
   await import('/planning-engine.mjs');await import('/planning-method.mjs');
   const {renderBookingImport}=await import('/event-folder-view.mjs');
   const M=globalThis.WeeklyMethod,E=globalThis.WeeklyPlanning;
   const style=document.createElement('link');style.rel='stylesheet';style.href='/planning.css';
   await new Promise((ok,fail)=>{style.onload=ok;style.onerror=fail;document.head.append(style)});
   const dialog=document.createElement('dialog');dialog.id='drawer';dialog.dataset.gridTest='yes';
   dialog.innerHTML='<input id="booking-file" type="file"><div id="drawer-content"><div id="import-preview"></div></div>';
   document.body.append(dialog);dialog.showModal();
   const html=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
   const options=(list,selected)=>list.map(item=>{const [v,n]=Array.isArray(item)?item:[item,item];return '<option value="'+html(v)+'" '+(String(v)===String(selected??'')?'selected':'')+'>'+html(n)+'</option>'}).join('');
   const field=(n,l,v='',t='text')=>'<label>'+html(l)+'<input name="'+html(n)+'" type="'+t+'" value="'+html(v)+'"></label>';
   const select=(n,l,ls,v)=>'<label>'+html(l)+'<select name="'+html(n)+'">'+options(ls,v)+'</select></label>';
   const state={plans:[{id:'p',start:'2035-01-01',end:'2035-01-07',mode:'Mon–Sun'}],events:[],venues:[],people:[],suppliers:[]};
   const rows=M.reconcileImport(state,M.importRows(state,{rows:[['Event Date','Venue','Booking Reference'],['2035-01-02','Test Venue A','GRID-A'],['2035-01-03','Test Venue B','GRID-B']]}));
   renderBookingImport(rows,{$:id=>document.getElementById(id),html,field,select,options,fields:x=>x,
    button:(text,op)=>'<button type="button">'+html(text)+'</button>',byId:(a,id)=>a.find(x=>x.id===id),
    lookup:a=>a.map(x=>[x.id,x.name]),M,E,state,cfg:{},eventLabel:e=>e.title,dateText:x=>x,range:x=>x.start,
    say:()=>{},isBusy:()=>false,uid:p=>p+crypto.randomUUID(),api:()=>{throw Error('Unexpected write')},
    store:()=>{throw Error('Unexpected save')},rights:{add:true},setState:()=>{throw Error('Unexpected state write')}});
  });
  const grid=page.locator('dialog[data-grid-test]');
  const size=await grid.boundingBox();assert.ok(size.width>=width*.9,'Import should fill the viewport');
  assert.equal(await grid.locator('tr.import-row').count(),2);
  await grid.locator('#import-select-all').click();
  await grid.locator('tr.import-row [name=hall]').first().fill('Main Hall');
  const hallFilter=grid.locator('[data-column-filter=hall]');
  await hallFilter.fill('Main Hall');
  assert.equal(await grid.locator('tr.import-row:visible').count(),1);
  await hallFilter.fill('');
  await grid.locator('#import-batch-details').click();
  await grid.locator('[data-batch-field=hall]').check();
  await grid.locator('#import-detail-panel [name=hall]').fill('Shared Hall');
  await grid.locator('[data-panel-apply]').click();
  assert.deepEqual(await grid.locator('tr.import-row [name=hall]').evaluateAll(es=>es.map(e=>e.value)),['Shared Hall','Shared Hall']);
  await grid.locator('#import-new-venues').click();
  await grid.locator('#import-mark-new').click();
  assert.equal(await grid.locator('select[name=action]').first().inputValue(),'add');
  await grid.getByRole('button',{name:'Review approved rows'}).click();
  await grid.getByRole('heading',{name:'Review changes'}).waitFor();
  await grid.getByRole('button',{name:'Back to editing'}).click();
  await grid.locator('dialog.booking-confirm').waitFor({state:'detached'});
  await grid.evaluate(d=>{d.close();d.remove()});

  assert.deepEqual(errors,[]);await page.close();console.log('Sidebar ownership and repeated navigation passed at width',width);
 }
}finally{await browser.close();}
