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
  await page.locator('#raga-hub').waitFor({state:'visible',timeout:45000});
  await page.locator('[data-ops-module=proposals]').evaluate(button=>button.click());
  const hub=page.locator('#sales-hub'),primary=hub.locator('.shPrimaryTabs'),secondary=hub.locator('.shSecondaryTabs');
  await primary.getByRole('button',{name:'Leads',exact:true}).click();
  await secondary.getByRole('button',{name:'Client CRM',exact:true}).waitFor();
  await primary.getByRole('button',{name:'Bookings',exact:true}).click();
  await secondary.getByRole('button',{name:'Food tastings',exact:true}).waitFor();
  await primary.getByRole('button',{name:'Settings',exact:true}).click();
  await secondary.getByRole('button',{name:'Venue pricing',exact:true}).waitFor();
  await secondary.getByRole('button',{name:'Package cards',exact:true}).waitFor();
  await page.goto(process.env.STAGING_ORIGIN+'/api/sales',{waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:'+ New enquiry',exact:true}).click({timeout:45000});
  const steps=page.locator('.proposalSteps');
  await steps.getByRole('button',{name:'3 · Pricing',exact:true}).click();
  await page.getByRole('heading',{name:'Proposal charges',exact:true}).waitFor();
  await steps.getByRole('button',{name:'Guided steps',exact:true}).click();
  await page.locator('.proposalStepFooter').getByRole('button',{name:'Next',exact:true}).click();
  await page.getByRole('heading',{name:'Review proposal',exact:true}).waitFor();
  await steps.getByRole('button',{name:'Workspace',exact:true}).click();
  await page.getByRole('button',{name:'Hide live proposal',exact:true}).click();
  await page.getByRole('button',{name:'Show live proposal',exact:true}).waitFor();
  await page.getByRole('button',{name:'Show live proposal',exact:true}).click();
  await page.getByRole('button',{name:'Adjust grid',exact:true}).click();
  const dialog=page.locator('dialog.sales-grid-dialog[open]');await dialog.waitFor();
  await dialog.getByRole('button',{name:'Reset',exact:true}).click();
  await dialog.getByRole('button',{name:'Save layout',exact:true}).click();
  assert.deepEqual(errors,[],'Browser errors at width '+width);
  await page.close();console.log('Sales navigation, editor and layout passed at width',width);
 }
}finally{await browser.close();}
