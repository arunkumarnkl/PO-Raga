import chromium from '@sparticuz/chromium';
import {chromium as pw} from 'playwright-core';
import assert from 'node:assert/strict';
import {journey} from './journey-fixture.mjs';
import {salesRoute} from '../sales.mjs';
const {env,manage,publish,db,link,code}=await journey(true);
assert.match(code,/^\d{5}$/);
assert.equal((await manage(publish)).status,200);
const browser=await pw.launch({executablePath:await chromium.executablePath(),args:chromium.args,headless:true});
try{
 const page=await browser.newPage({viewport:{width:Number(process.env.QA_WIDTH||390),height:844}});
 page.setDefaultTimeout(5000);
 page.on('pageerror',e=>console.error(e.message));
 await page.route('**/*',async route=>{
  const r=route.request(),url=new URL(r.url());
  const req=new Request(r.url(),{method:r.method(),headers:{...r.headers(),Origin:url.origin},body:r.postData()||undefined});
  const res=await salesRoute(req,env);
  await route.fulfill({status:res.status,headers:Object.fromEntries(res.headers),body:await res.text()});
 });
 await page.goto(link);await page.getByLabel('Separate access code').fill(code);
 await page.getByText('View proposal',{exact:true}).click();
 for(const name of ['Proposal','Event Sheet','Food menu','Drink packages','Food tasting','Finance'])await page.getByRole('link',{name,exact:true}).waitFor();
 await page.getByRole('link',{name:'Finance',exact:true}).click();
 await page.getByRole('link',{name:'Event Sheet',exact:true}).click();
 const event=page.frameLocator('iframe.journeyFrame');
 await event.getByText('Welcome reception',{exact:true}).first().waitFor();
 assert.equal(await event.locator('#unlock').isVisible(),false);
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 assert.doesNotMatch(await event.locator('body').innerText(),/private hall|secret finance/);
 await page.evaluate(()=>window.scrollTo(0,0));await page.screenshot({path:'/tmp/portal-'+(process.env.QA_WIDTH||390)+'.png'});
 console.log('Same invitation to the published Event Sheet passed');
}finally{db.close();await browser.close()}
