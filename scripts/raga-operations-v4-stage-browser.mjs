import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
const require=createRequire(resolve(process.env.SOURCE_DIR)+"/package.json");
const {chromium}=require("playwright");
const origin=process.env.STAGING_ORIGIN;
assert.equal(origin,"https://ragasaan-po-menu-staging.arunkumarnkl.workers.dev");
const browser=await chromium.launch({headless:true});
try{
 const page=await browser.newPage({viewport:{width:1440,height:900}});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(origin,{waitUntil:'domcontentloaded'});
 const login=page.locator('#login-form');await login.waitFor({state:'visible',timeout:45000});
 await login.locator('[name=username]').fill(process.env.STAGE_USERNAME);
 await login.locator('[name=password]').fill(process.env.STAGE_PASSWORD);
 await login.locator('button[type=submit]').click();
 await page.locator('#raga-hub').waitFor({state:'visible',timeout:45000});
 await page.locator('#ops-module-pin').click();
 const menus=page.locator('.raga-hub-group[data-hub-group="Menus"]');
 await menus.locator('summary').click();
 await menus.locator('[data-ops-module="tastingMenus"]').click();
 await page.locator('#tasting-menu-workspace .raga-tasting-card').first().waitFor({timeout:30000});
 assert.equal(await page.locator('#tasting-menu-workspace .raga-tasting-card').count(),3);
 await page.locator('#tasting-menu-workspace input[type=search]').fill('Khandvi');
 assert.equal(await page.locator('#tasting-menu-workspace .raga-tasting-card').count(),1);
 for(const [path,field] of [['/api/ops/finance/schedule','rows'],['/api/ops/kitchen/exceptions','rows']]){
  const response=await page.evaluate(async path=>{const r=await fetch(path);return {status:r.status,body:await r.json()};},path);
  assert.equal(response.status,200,path);assert.ok(Array.isArray(response.body[field]),path);
 }
 await page.setViewportSize({width:390,height:844});
 await page.locator('#ops-mobile-nav').waitFor({state:'visible',timeout:15000});
 const preferences=await page.evaluate(async()=>{const r=await fetch('/api/ui-preferences');return {status:r.status,body:await r.json()};});
 assert.equal(preferences.status,200);assert.ok(preferences.body.preferences);
 assert.deepEqual(errors,[]);
 console.log('Hub navigation, reference menu search and mobile navigation passed');
}finally{await browser.close();}
