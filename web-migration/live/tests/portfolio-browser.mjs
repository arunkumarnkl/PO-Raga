import {reconciledEvent} from './workflow-fixture.mjs';
import chromium from '@sparticuz/chromium';
import {chromium as pw} from 'playwright-core';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fixture} from './account-fixture.mjs';
import {portfolioRoute} from '../portfolio-allocation.mjs';
let {env,db}=fixture({event:{extras:[],ccgUnit:[],bookings:{},staffing:{status:'Confirmed'}},proposal:{schedule:[{name:'Deposit',amount:25,due:'2020-01-01'}],signature:{at:'2026-12-24'}}});
db.exec("INSERT INTO auth_users(id,username,password_hash,role,created_at) VALUES('qa','QA Manager','unused','Admin',0)");
db.exec("UPDATE weekly_planning_state SET payload=json_set(payload,'$.suppliers',json_array(),'$.plans',json_array(),'$.fields',json_array())");
import {planningRoute} from '../weekly-planning.mjs';
db.exec("INSERT INTO auth_users(id,username,password_hash,role,created_at) VALUES('one','one','unused','Standard user',0); INSERT INTO auth_staff_access(user_id,planner_contact_id,finance) VALUES('one','p1',0)");
db.prepare("INSERT INTO po_master_snapshots(dataset,payload,row_count,imported_at) VALUES('contacts',?,1,'2026-12-25')").run(JSON.stringify([['id','name'],['p1','QA Planner']]));
const browser=await pw.launch({executablePath:await chromium.executablePath(),args:chromium.args,headless:true});
try{
 const page=await browser.newPage();
 const errors=[];
 page.on('pageerror',e=>errors.push(String(e)));
 await page.route('**/*',async route=>{
  const url=new URL(route.request().url()),path=url.pathname;
  if(path.startsWith('/api/planning')){
   const r=await planningRoute(new Request(url,{method:route.request().method(),headers:{'Content-Type':'application/json'},body:route.request().postData()||undefined}),env,{role:'Admin',id:'qa'},()=>true,{role:'OPM'});
   return route.fulfill({status:r.status,contentType:'application/json',body:await r.text()})
  }
  if(path.startsWith('/api/portfolio/')){
   const r=await portfolioRoute(new Request(url,{method:route.request().method(),body:route.request().postData()||undefined}),env,{role:'Admin',id:'qa'},()=>true);
   return route.fulfill({status:r.status,contentType:'application/json',body:await r.text()})
  }
  if(path==='/')return route.fulfill({contentType:'text/html',body:'<!doctype html><html data-po-theme="gold"><head><link rel="stylesheet" href="/style.css"><link rel="stylesheet" href="/operations-workspaces.css"><link rel="stylesheet" href="/operations-theme.css"></head><body class="ops-unified"><main><section id="workspace"><button id="ops-priorities-toggle"><span id="notice-count" hidden></span></button><section id="admin-portfolio-root"></section><section id="dashboard-portfolio-root" hidden></section></section></main></body></html>'});
  if(!/^\/[\w-]+\.(mjs|css)$/.test(path))return route.abort();
  return route.fulfill({contentType:path.endsWith('css')?'text/css':'application/javascript',body:readFileSync('public'+path)});
 });
 await page.goto('https://qa.test/');
 await page.evaluate(async()=>{
  const {mountPortfolioUI}=await import('/portfolio-ui.mjs');
  const profile={role:'Admin',portfolioRole:'Admin'};
  const ui=mountPortfolioUI({$:id=>document.getElementById(id),can:()=>false,say:console.error,call:async(path,method,data)=>(await fetch(path,{method,body:JSON.stringify(data)})).json(),getProfile:()=>profile,openWork:(mode,id)=>ui.open(profile,mode,id)});
  await ui.open(profile,'tasks');window.qaUI=ui;
 });
 const root=page.locator('#dashboard-portfolio-root');
 assert.match(await root.innerText(),/Assigned to me.*0/);
 assert.equal(await root.locator('table').count(),0);
 const filter=root.locator('select.workFilter');
 await root.getByRole('combobox',{name:'Filter tasks by event'}).click();
 await root.locator('.eventChoice').nth(1).click();
 assert.equal(await filter.inputValue(),'event3');
 assert.equal(await root.locator('.workTabs [aria-current]').evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(21, 87, 81)');
 await root.getByText('All open',{exact:false}).click();
 assert.equal(await root.locator('.workRow:visible').count(),6);
 await root.getByText('Details',{exact:true}).first().click();
 await root.locator('.workAdvanced[open]').waitFor();
 assert.equal(await root.locator('#portfolio-event-select').inputValue(),'event3');
 await root.locator('.workAdvanced summary').click();
 assert.match(await root.innerText(),/Contract signed/);
 assert.equal(await root.locator('table:visible').count(),0);
 for(const width of [1366,390]){
  await page.setViewportSize({width,height:820});
  assert.ok(await root.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'Overview width '+width);
 }
 await root.getByText('Notifications',{exact:true}).click();
 await root.getByText('Deposit outstanding',{exact:true}).waitFor();
 assert.doesNotMatch(await root.innerText(),/unassigned tasks|Allocate/);
 assert.ok(Number(await page.locator('#notice-count').textContent())>0);
 await root.locator('.workRow').filter({hasText:'Deposit outstanding'}).getByText('Details').click();
 await root.locator('.workHero').waitFor();
 assert.equal(await root.locator('.workAdvanced[open]').count(),0);
 assert.equal(await root.locator('#portfolio-event-select').inputValue(),'event3');
 assert.match(await root.innerText(),/Assign Co-Ordinator/);
 assert.equal(await page.evaluate(()=>document.activeElement.textContent),'Deposit outstanding');
 await root.locator('#workflow-preview').click();
 assert.equal(await page.evaluate(()=>document.activeElement.id),'workflow-planner');
 await root.locator('#workflow-planner').selectOption('p1');
 await root.locator('#workflow-preview').click();
 await root.locator('#workflow-preview:enabled').waitFor({timeout:3500});
 assert.match(await root.locator('#workflow-review').innerText(),/QA Planner/);
 assert.equal(db.prepare("SELECT revision FROM weekly_planning_state").get().revision,1);
 await root.getByText('Confirm assignment',{exact:true}).click();
 await root.locator('.eventFlow li.checked').filter({hasText:'QA Planner'}).waitFor({timeout:3500});
 assert.equal(await root.locator('#workflow-queue').count(),0);
 await page.evaluate(()=>window.qaUI.adminOpen());
 assert.equal(await page.locator('#operations-lead').count(),1,(await page.locator('#admin-portfolio-root').innerText()).slice(0,120));
 await page.locator('#operations-lead').selectOption('qa');
 await page.getByText('Save lead',{exact:true}).click();
 await page.getByText('Operations lead saved.',{exact:true}).waitFor();
 await page.evaluate(()=>window.qaUI.adminOpen());
 assert.equal(await page.getByLabel('Operations lead',{exact:true}).inputValue(),'qa');
 await page.evaluate(()=>window.qaUI.open(undefined,'overview','event3'));
 assert.equal(await root.locator('[data-portfolio-assignee="drinks_po"] option:checked').textContent(),'Auto · QA Manager');
 const closed=await reconciledEvent();
 await closed.go('Close',{reason:'Reviewed'},'GM');
 env=closed.env;
 await page.evaluate(()=>window.qaUI.open(undefined,'overview','event3'));
 const finish=root.getByRole('button',{name:'Complete Event',exact:true});
 await finish.waitFor({timeout:3500});
 page.once('dialog',d=>d.dismiss());
 await finish.click();
 assert.equal(closed.db.prepare("SELECT count(*) AS n FROM ops_operations_audit WHERE record_type='event-completion'").get().n,0);
 page.once('dialog',d=>d.accept());
 await finish.click();
 await root.locator('.eventFlow li.checked').filter({hasText:'Completed '}).waitFor({timeout:3500});
 assert.equal(await finish.count(),0);
 assert.deepEqual(errors,[]);
 console.log('Sample Event 3 overview, compact queues, details and notifications passed');
}finally{await browser.close()}
