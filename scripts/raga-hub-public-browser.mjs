import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
const require=createRequire(resolve(process.env.SOURCE_DIR,'package.json'));
const {chromium}=require('playwright');
const origin='https://ragasaan-po-menu-staging.arunkumarnkl.workers.dev';
const browser=await chromium.launch({headless:true});
try{
 for(const [name,viewport,mobile] of [['desktop',{width:1440,height:900},false],['mobile-390',{width:390,height:844},true],['mobile-320',{width:320,height:740},true]]){
  const context=await browser.newContext({viewport,isMobile:mobile,hasTouch:mobile});
  const page=await context.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  const response=await page.goto(origin,{waitUntil:'domcontentloaded'});
  assert.equal(response.status(),200);
  await page.locator('#login-form').waitFor({state:'visible',timeout:30000});
  assert.ok(await page.locator('#login-form [name=username]').isVisible());
  assert.ok(await page.locator('#login-form [name=password]').isVisible());
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),name+' login overflow');
  for(const [asset,marker] of [['/raga-hub.mjs','Raga Hub'],['/raga-hub.css','.raga-hub']]){
   const r=await context.request.get(origin+asset);
   assert.equal(r.status(),200,name+' '+asset);
   assert.ok((await r.text()).includes(marker),name+' '+asset+' content');
  }
  const protectedResponse=await context.request.get(origin+'/api/takeaway');
  assert.equal(protectedResponse.status(),401,name+' unauthenticated access');
  assert.deepEqual(errors,[],name+' page errors');
  await context.close();
  console.log(name+' public login, viewport, Hub assets and unauthenticated access passed');
 }
}finally{await browser.close();}
