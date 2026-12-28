import {reconciledEvent} from './workflow-fixture.mjs';
import chromium from '@sparticuz/chromium';
import {chromium as pw} from 'playwright-core';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fixture} from './account-fixture.mjs';
import {portfolioRoute} from '../portfolio-allocation.mjs';
let {env,db}=fixture({event:{plannerId:'p1',extras:[],ccgUnit:[],bookings:{},staffing:{status:'Confirmed'}},proposal:{schedule:[{name:'Deposit',amount:25,due:'2020-01-01'}],signature:{at:'2026-12-24'}}});
db.exec("INSERT INTO auth_users(id,username,password_hash,role,created_at) VALUES('qa','QA Manager','unused','Admin',0)");
db.exec("UPDATE weekly_planning_state SET payload=json_set(payload,'$.suppliers',json_array(),'$.plans',json_array(),'$.fields',json_array())");
import {planningRoute} from '../weekly-planning.mjs';
db.exec("INSERT INTO auth_users(id,username,password_hash,role,created_at) VALUES('one','one','unused','Standard user',0); INSERT INTO auth_staff_access(user_id,planner_contact_id,finance) VALUES('one','p1',0)");
db.prepare("INSERT INTO po_master_snapshots(dataset,payload,row_count,imported_at) VALUES('contacts',?,1,'2026-12-25')").run(JSON.stringify([['id','name'],['p1','QA Planner']]));
db.exec("INSERT INTO auth_users(id,username,password_hash,role,created_at) VALUES('ops','ops','unused','Bartenders',0),('chef','chef','unused','Bartenders',0),('fin','fin','unused','Standard user',0); INSERT INTO ops_portfolio_members(user_id,role,assigned_by) VALUES('ops','Operations','qa'); INSERT INTO ops_team_access(user_id,team_role,granted_by) VALUES('chef','Kitchen','qa'); INSERT INTO auth_staff_access(user_id,planner_contact_id,finance) VALUES('fin','',1)");
const sessions=[
 ['Operations Manager',{id:'qa',role:'Admin'},'Admin'],
 ['General Manager',{id:'gm',role:'Standard user',generalManager:true},'Admin'],
 ['Director',{id:'dir',role:'Standard user',policyRole:'GM'},'Management'],
 ['Co-Ordinator',{id:'one',role:'Standard user',planner_contact_id:'p1'},'Planner'],
 ['Planning only',{id:'one',role:'Standard user',policyRole:'Planner',planner_contact_id:'p1'},'Planner'],
 ['Finance',{id:'fin',role:'Standard user',finance:true,policyRole:'Finance'},'Finance'],
 ['Kitchen',{id:'chef',role:'Bartenders',policyRole:'Kitchen'},'Kitchen'],
 ['Operations',{id:'ops',role:'Bartenders'},'Operations']
];
const read=async user=>portfolioRoute(new Request('https://qa.test/api/portfolio/events?work=1'),env,user,()=>true);
for(const user of [sessions[6][1],sessions[7][1],{role:'Standard user',id:'other',planner_contact_id:'other'}])assert.equal((await (await read(user)).json()).events.length,0);
assert.equal((await read({id:'bar',role:'Bartenders'})).status,403);
db.exec("INSERT INTO ops_event_sheet(event_id,status,planner_approved_at,client_approved_at,updated_by) VALUES('event3','Final',1,1,'qa')");
for(const width of [390,1440]){
let actor,attempts=0;
const browser=await pw.launch({executablePath:await chromium.executablePath(),args:chromium.args,headless:true});
try{
 const page=await browser.newPage({viewport:{width,height:860},hasTouch:width===390});page.setDefaultTimeout(5000);
 const errors=[];
 page.on('pageerror',e=>errors.push(String(e)));
 await page.route('**/*',async route=>{
  const url=new URL(route.request().url()),path=url.pathname;
  if(route.request().method()!=='GET'){attempts++;return route.abort()}
  if(path.startsWith('/api/planning')){
   const r=await planningRoute(new Request(url,{method:route.request().method(),headers:{'Content-Type':'application/json'},body:route.request().postData()||undefined}),env,actor,()=>true,{role:'OPM'});
   return route.fulfill({status:r.status,contentType:'application/json',body:await r.text()})
  }
  if(path.startsWith('/api/portfolio/')){
   const r=await portfolioRoute(new Request(url,{method:route.request().method(),body:route.request().postData()||undefined}),env,actor,()=>true);
   return route.fulfill({status:r.status,contentType:'application/json',body:await r.text()})
  }
  if(path==='/')return route.fulfill({contentType:'text/html',body:'<!doctype html><html data-po-theme="gold"><head><link rel="stylesheet" href="/style.css"><link rel="stylesheet" href="/operations-workspaces.css"><link rel="stylesheet" href="/operations-theme.css"></head><body class="ops-unified"><main><section id="workspace"><button id="ops-priorities-toggle"><span id="notice-count" hidden></span></button><section id="admin-portfolio-root"></section><section id="dashboard-portfolio-root" hidden></section></section></main></body></html>'});
  if(!/^\/[\w-]+\.(mjs|css)$/.test(path))return route.abort();
  return route.fulfill({contentType:path.endsWith('css')?'text/css':'application/javascript',body:readFileSync('public'+path)});
 });
 await page.goto('https://qa.test/');

 const press=async n=>width===390?n.tap():n.click();
 for(const [name,user,role] of sessions){
  actor=user;
  const list=await (await read(actor)).json();assert.equal(list.role,role,name);assert.equal(list.events.length,1,name);
  await page.evaluate(async({user,role})=>{
   const {mountPortfolioUI}=await import('/portfolio-ui.mjs');
   const profile={...user,portfolioRole:role};
   const ui=mountPortfolioUI({$:id=>document.getElementById(id),can:()=>false,say:console.error,call:async path=>(await fetch(path)).json(),getProfile:()=>profile,openWork:(mode,id)=>ui.open(profile,mode,id)});
   await ui.open(profile,'overview','event3');
  },{user,role});
  const root=page.locator('#dashboard-portfolio-root');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),name+" event overview exceeds viewport "+width);
  assert.equal(await root.locator('#portfolio-event-select').inputValue(),'event3',name);
  await press(root.locator('.workAdvanced summary'));
  const rows=root.locator('[data-portfolio-task]').filter({has:page.locator('[data-portfolio-status]:enabled')});
  const count=await rows.count();
  console.log(name,width,count,'editable rows');
  for(let i=0;i<count;i++){
   const row=rows.nth(i),field=row.locator('[data-portfolio-note]'),status=row.locator('[data-portfolio-status]');
   await status.selectOption({label:'Blocked'});
   await press(row.locator('[data-portfolio-update]'));
   assert.ok(await field.evaluate(n=>document.activeElement===n&&n.getAttribute('aria-invalid')==='true'&&n.classList.contains('raga-correction-target')),name);
   await press(root.locator('#portfolio-live-status button'));
   assert.ok(await field.evaluate(n=>document.activeElement===n&&n.getBoundingClientRect().top>=0&&n.getBoundingClientRect().bottom<=innerHeight),name);
   await field.fill('Sample reason');
   assert.equal(await field.getAttribute('aria-invalid'),null);
  }
 }
 assert.equal(attempts,0);assert.deepEqual(errors,[]);
}finally{await browser.close()}
}
