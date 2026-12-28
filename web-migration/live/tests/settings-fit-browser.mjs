import chrome from '@sparticuz/chromium';
import {chromium} from 'playwright-core';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const browser=await chromium.launch({executablePath:await chrome.executablePath(),args:chrome.args});
try {
 const p=await browser.newPage();
 await p.route('**/*',r=>{
  const path=new URL(r.request().url()).pathname;
  if(path==='/')return r.fulfill({contentType:'text/html',body:readFileSync('public/index.html','utf8').replace(/<script\b[^>]*>[\s\S]*?<\/script>/g,'')});
  if(!/^\/[\w-]+\.css$/.test(path))return r.abort();
  return r.fulfill({contentType:'text/css',body:readFileSync('public'+path)})
 });
 await p.goto('https://qa.test/');
 await p.evaluate(()=>{
  document.body.className='ops-unified';
  const root=document.querySelector('#admin-studio'),main=document.querySelector('#workspace');
  main.replaceChildren(root);document.body.replaceChildren(main);
  main.hidden=root.hidden=false;root.dataset.settingsDirectory='true';
  root.querySelectorAll(':scope > *').forEach(e=>e.hidden=!e.matches('.workspace-head,#studio-library,#admin-status'));
  const nav=document.createElement('nav');nav.className='admin-group-nav';
  nav.innerHTML='<input type="search" placeholder="Search settings"><div><details open><summary>Staffing</summary><button type="button" aria-current="page">Staffing matrix</button><button type="button">Staff Profiles</button></details></div>';
  const pane=document.createElement('section');pane.className='admin-pane';pane.dataset.adminPane="staff";
  pane.innerHTML='<h3>Staffing calculation matrix</h3><div class="ops-work-tools"><label>Search<input type="search" data-event-queue-search placeholder="Event, venue or Co-Ordinator"></label><button>New Event Sheet</button><button>Sales &amp; proposals</button></div><div class="admin-directory v7grid"><table><thead><tr><th>Name</th><th>Contact via</th><th>Role</th><th>Team status</th></tr></thead><tbody><tr><td><input value="Test"></td><td><select><option>Email</option></select></td><td>Co-Ordinator</td><td><button>Save changes</button></td></tr></tbody></table></div>';
  root.append(nav,pane)
 });
 for(const width of [1440,1024,768,390,320]){
  await p.setViewportSize({width,height:900});
  const metrics=await p.evaluate(()=>{
   const rect=s=>document.querySelector(s).getBoundingClientRect(),base=rect('#admin-studio');
   return [Math.round(rect('.admin-group-nav').top-base.top),Math.round(rect('[data-admin-pane=staff]:not([hidden])').top-base.top),document.documentElement.scrollWidth,document.querySelector('.ops-work-tools label:has([data-event-queue-search])').clientHeight]
  });
  console.log(width,metrics);
  if(width===390||width===1440)console.log('LAYOUT'+width+':'+(await p.screenshot({type:'jpeg',quality:55,clip:{x:0,y:0,width:Math.min(width,800),height:width===390?480:260}})).toString('base64'));
  {
   assert.ok(metrics[0]<150&&metrics[1]<(width>800?150:410));
   assert.ok(metrics[2]<=width+1);
   if(width>800)assert.ok(Math.abs(metrics[0]-metrics[1])<3)
  }
 }
}finally{await browser.close()}
