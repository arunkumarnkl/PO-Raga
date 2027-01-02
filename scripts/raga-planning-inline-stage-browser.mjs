import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
const require=createRequire(resolve(process.env.SOURCE_DIR)+'/package.json');
const {chromium}=require('playwright');
assert.equal(process.env.STAGING_ORIGIN,'https://ragasaan-po-menu-staging.arunkumarnkl.workers.dev');
const browser=await chromium.launch({headless:true});
try{
 for(const width of [1200,390]){
  const page=await browser.newPage({viewport:{width,height:844}});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(process.env.STAGING_ORIGIN,{waitUntil:'domcontentloaded'});
  const login=page.locator('#login-form');await login.waitFor({state:'visible',timeout:45000});
  await login.locator('[name=username]').fill(process.env.STAGE_USERNAME);
  await login.locator('[name=password]').fill(process.env.STAGE_PASSWORD);
  await login.locator('button[type=submit]').click();
  const hub=page.locator('#raga-hub');await hub.waitFor({state:'visible',timeout:45000});
  await hub.getByRole('button',{name:'Event planning',exact:true}).click();
  const screen=page.locator('#planning-host #screen');await screen.waitFor({state:'visible',timeout:30000});
  await screen.getByRole('button',{name:'Year',exact:true}).click();
  const month=screen.locator('button.annual-month').first();await month.waitFor({state:'visible',timeout:20000});
  await month.click();
  await screen.getByRole('button',{name:'Month',exact:true}).waitFor({state:'visible'});
  assert.equal(await screen.locator('button.annual-month').count(),0);
  assert.equal(await screen.getByRole('button',{name:'Event View',exact:true}).count(),0);
  // Exercise the editor against a synthetic local fixture without saving any records.
  const result=await page.evaluate(async()=>{
   const {planningInlineUI}=await import('/planning-inline-ui.mjs');
   const root=document.createElement('div');document.body.append(root);
   const controller=new AbortController(),calls=[];
   const state={events:[{id:'test',title:'Example',date:'2030-01-01'}],venues:[],people:[]};
   const ui=planningInlineUI({host:root,html:String,getState:()=>state,save:(...args)=>calls.push(args),allocationChoices:()=>[],allocationValue:()=>'',signal:controller.signal});
   root.innerHTML=ui.button('title',state.events[0],'Example',true);
   root.querySelector('button').click();
   const input=root.querySelector('input');input.value='Updated';input.form.dispatchEvent(new Event('submit',{cancelable:true}));
   const count=document.createElement('input');count.type='number';count.dataset.planCount='sessionPax';count.dataset.event='test';count.dataset.session='Breakfast';count.dataset.original='10';count.value='25';root.append(count);count.dispatchEvent(new Event('change',{bubbles:true}));
   controller.abort();root.remove();return calls;
  });
  assert.deepEqual(result,[['test','title','Updated',undefined],['test','sessionPax',25,'Breakfast']]);
  assert.deepEqual(errors,[]);await page.close();console.log('Planning controls passed at width',width);
 }
}finally{await browser.close();}
