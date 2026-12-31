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
  assert.deepEqual(errors,[]);await page.close();console.log('Sidebar ownership and repeated navigation passed at width',width);
 }
}finally{await browser.close();}
