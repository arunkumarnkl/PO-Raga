import c from '@sparticuz/chromium';
import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {compactFields} from '../compact-fields.mjs';
import {installTableLayouts} from '../public/table-layouts.mjs';
import {fixture} from './sales-fixture.mjs';
import {tableLayouts} from '../table-layouts.mjs';
const {env}=fixture(),b=await chromium.launch({args:c.args,executablePath:await c.executablePath()});
try{
 const p=await b.newPage();let user='user1';const errors=[];p.setDefaultTimeout(6000);p.on('pageerror',e=>errors.push(e.message));
 const markup='<table id="test-grid"><thead><tr><th>Ref</th><th>Venue</th><th>Client</th><th>PAX</th><th>Actions</th></tr></thead><tbody><tr><td>1</td><td>London</td><td>Test</td><td><input type="number" value="50"></td><td><button>Edit</button></td></tr></tbody></table>';
 await p.route('https://qa.test/**',async route=>{
  const r=route.request();
  if(r.url().includes('/api/table-layouts')){
   const request=new Request(r.url(),{headers:r.headers(),method:r.method(),body:r.postData()});
   const data=await tableLayouts(request,env.DB,{id:user,csrf_token:'qa'},{body:x=>x.json(),json:x=>x,fault:()=>null,csrfOkay:x=>x.headers.get('x-csrf-token')==='qa'});
   return route.fulfill({json:data})
  }
  return route.fulfill({contentType:'text/html',body:'<!doctype html><html data-raga-view="compact"><body class="ops-unified"><section id="workspace"><div class="ops-top-actions"><select id="raga-density"><option>Compact</option></select></div><div class="ops-work-grid">'+markup+'</div><div id="planning-host"></div></section></body></html>'})
 });
 async function boot(){
  await p.goto('https://qa.test/');
  for(const f of ['style','operations-theme','operations-workspaces','po-wizard'])await p.addStyleTag({content:readFileSync('public/'+f+'.css','utf8')});
  await p.addStyleTag({content:compactFields});
  await p.addScriptTag({content:'('+installTableLayouts.toString()+')()'});
  await p.locator('.rg-custom').waitFor()
 }
 await boot();await p.locator('td input').fill('250');
 const h=p.locator('th').nth(1),pos=await h.boundingBox();
 await p.mouse.move(pos.x+pos.width-2,pos.y+10);await p.mouse.down();await p.mouse.move(pos.x+pos.width+38,pos.y+10);await p.mouse.up();
 await p.click('#raga-columns');assert.ok(+await p.getByLabel('Venue width').inputValue()>pos.width);
 await p.getByLabel('Venue width').fill('155');await p.getByLabel('Client',{exact:true}).uncheck();
 await p.getByText('Save my layout').click();await p.getByText('Saved to your account').waitFor();await p.click('.rg-close');
 assert.equal(await p.locator('td input').inputValue(),'250');assert.equal(await p.locator('td:visible').count(),4);
 await boot();assert.equal(await p.locator('td:visible').count(),4);
 console.log('Saved width',(await h.boundingBox()).width);assert.ok(Math.abs((await h.boundingBox()).width-155)<3);
 user='user2';await boot();assert.equal(await p.locator('td:visible').count(),5);
 user='user1';await p.setViewportSize({width:390,height:844});await boot();
 await p.click('#raga-columns');assert.ok(await p.locator('.rg-layout').evaluate(n=>n.scrollWidth<=n.clientWidth+1));await p.getByText('Defaults',{exact:true}).click();await p.getByText('Save my layout').click();await p.getByText('Saved to your account').waitFor();await boot();
 assert.equal(await p.locator('td:visible').count(),5);assert.deepEqual(errors,[]);console.log('Cross-user isolation, drag, mobile reset, reload and retained inputs passed')
}finally{await b.close()}
