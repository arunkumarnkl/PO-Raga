import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
const require=createRequire(resolve(process.env.SOURCE_DIR)+"/package.json");
const {chromium}=require("playwright");
const origin=process.env.STAGING_ORIGIN;
assert.equal(origin,"https://ragasaan-po-menu-staging.arunkumarnkl.workers.dev");
assert.ok(process.env.STAGE_USERNAME&&process.env.STAGE_PASSWORD);
const browser=await chromium.launch({headless:true});
try{
 const page=await browser.newPage({viewport:{width:1280,height:850}});
 const errors=[];page.on("pageerror",e=>errors.push(e.message));
 await page.goto(origin,{waitUntil:"domcontentloaded"});
 const login=page.locator("#login-form");await login.waitFor({state:"visible",timeout:45000});
 await login.locator("[name=username]").fill(process.env.STAGE_USERNAME);
 await login.locator("[name=password]").fill(process.env.STAGE_PASSWORD);
 await login.locator("button[type=submit]").click();
 await page.locator("#raga-hub").waitFor({state:"visible",timeout:45000});
 const result=await page.evaluate(async()=>{
  const me=await (await fetch('/api/auth/me')).json();
  const r=await fetch('/api/tastings',{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':me.csrf},body:JSON.stringify({op:'read'})});
  const data=await r.json();
  const photo=await fetch('/tasting-photo/1');
  return {ok:r.ok&&data.ok,cards:data.tastingCards?.map(c=>[c.id,c.dishes.length,c.dishes.filter(d=>d.photo).length]),photo:photo.ok,type:photo.headers.get('content-type')};
 });
 assert.ok(result.ok,JSON.stringify(result));
 assert.ok(result.cards.some(c=>c[0]==='tasting-express'&&c[1]===20&&c[2]===18));
 assert.ok(result.photo&&result.type?.startsWith('image/jpeg'));
 await page.goto(origin+'/api/tastings?workspace=1',{waitUntil:'domcontentloaded'});
 await page.getByText('Food tastings',{exact:true}).first().waitFor({timeout:30000});
 assert.deepEqual(errors,[]);
 console.log('Tasting cards, photo delivery and authenticated calendar passed');
}finally{await browser.close();}
