import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
const source=resolve(process.env.SOURCE_DIR||'.');
const require=createRequire(source+'/package.json');
const {chromium}=require('playwright');
const origin=process.env.STAGING_ORIGIN;
assert.equal(origin,'https://ragasaan-po-menu-staging.arunkumarnkl.workers.dev');
assert.ok(process.env.STAGE_USERNAME&&process.env.STAGE_PASSWORD,'Staging test credentials required');
const browser=await chromium.launch({headless:true});
try{
 let state;
 for(const [name,viewport,mobile] of [['desktop',{width:1440,height:900},false],['mobile',{width:390,height:844},true]]){
  const context=await browser.newContext({viewport,isMobile:mobile,hasTouch:mobile,...(state?{storageState:state}:{})});
  const page=await context.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(origin,{waitUntil:'domcontentloaded'});
  const hub=page.locator('#raga-hub');
  if(!state){
   const form=page.locator('#login-form');
   await form.waitFor({state:'visible',timeout:45000});
   await form.locator('[name=username]').fill(process.env.STAGE_USERNAME);
   await form.locator('[name=password]').fill(process.env.STAGE_PASSWORD);
   await form.locator('button[type=submit]').click();
  }
  await hub.waitFor({state:'visible',timeout:45000});
  assert.ok(await hub.getByRole('heading',{name:'Raga Hub'}).isVisible());
  const width=await hub.evaluate(n=>({scroll:n.scrollWidth,client:n.clientWidth}));
  assert.ok(width.scroll<=width.client+1,name+' Hub overflows');
  for(const [label,key] of [['Client CRM','proposals'],['Proposals','proposals'],['Food tastings','tastings'],['Takeaway orders','takeaway'],['Event planning','planning']]){
   const expected=await page.locator('.ops-side-nav [data-ops-module="'+key+'"]').evaluateAll(nodes=>nodes.some(n=>!n.closest('[hidden]')&&!n.disabled));
   assert.equal(await hub.getByRole('button',{name:label,exact:true}).count(),expected?1:0,name+' permission visibility '+label);
  }
  assert.ok(await hub.getByRole('button',{name:'Client CRM',exact:true}).isVisible(),'Use a staging account with Sales access');
  assert.ok(await hub.getByRole('button',{name:'Takeaway orders',exact:true}).isVisible(),'Use a staging account with Takeaway access');
  await hub.getByRole('button',{name:'Client CRM',exact:true}).click();
  await page.locator('#sales-hub').waitFor({state:'visible',timeout:30000});
  await page.locator('.ops-side-nav [data-ops-module=dashboard]').evaluate(n=>n.click());
  await hub.waitFor({state:'visible'});
  await hub.getByRole('button',{name:'Takeaway orders',exact:true}).click();
  await page.locator('#takeaway-page').waitFor({state:'visible',timeout:30000});
  await page.locator('.ops-side-nav [data-ops-module=dashboard]').evaluate(n=>n.click());
  await hub.waitFor({state:'visible'});
  await page.locator('.ops-side-nav [data-ops-target="open-menu-group"]').evaluate(n=>n.click());
  const beerTab=page.locator('#ops-workspace-tabs [data-workspace-target="open-beer-keg-menu"]');
  await beerTab.waitFor({state:'visible',timeout:30000});await beerTab.click();
  const cards=page.locator('#recipe-beer-panel .beer-menu-card');
  await cards.first().waitFor({state:'visible',timeout:30000});
  assert.equal(await cards.count(),10,name+' beer menu cards');
  assert.match(await cards.first().innerText(),/£399.00/);
  assert.ok(await page.getByRole('button',{name:'Print / Save PDF'}).isVisible());
  assert.deepEqual(errors,[],name+' browser errors');
  if(!state)state=await context.storageState();
  await context.close();
  console.log(name+' Hub navigation and permission visibility passed');
 }
}finally{await browser.close();}
