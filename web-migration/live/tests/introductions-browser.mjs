import chromium from '@sparticuz/chromium';
import {chromium as pw} from 'playwright-core';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const browser=await pw.launch({executablePath:await chromium.executablePath(),args:chromium.args,headless:true});
try{
 const page=await browser.newPage();
 page.setDefaultTimeout(4500);
 await page.addStyleTag({path:'public/planning.css'});
 await page.addScriptTag({content:readFileSync('public/introductions-ui.mjs','utf8').replace('export async','async')});
 await page.evaluate(async()=>{
  const rows=['One','Two'].map((venue,id)=>({venue,id,planId:1,date:'2027-01-12',status:'Approved',subject:'Test',body:'Sample',to:venue+'@example.com'}));
  window.calls=[];
  await openMail(async(_,x)=>{calls.push(x.action);return {rows,row:rows[x.id],token:'token'}},1,'January','manager',String);
 });
 for(const i of [0,1])await page.locator('[data-check]').nth(i).check();
 for(const a of ['batch','next','next'])await page.locator('[data-mail='+a+']').click();
 assert.deepEqual(await page.evaluate(()=>window.calls),['list','preview','preview']);
 await page.locator('[data-mail=send]').click();
 await page.getByText('Submission results').waitFor();
 assert.deepEqual(await page.evaluate(()=>window.calls),['list','preview','preview','send','send']);
}finally{await browser.close()}
