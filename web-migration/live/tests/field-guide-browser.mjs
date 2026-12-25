// Offline browser checks. Uses the same Chromium setup as sales-enquiry-browser.
import chromium from '@sparticuz/chromium';
import {chromium as pw} from 'playwright-core';
import assert from 'node:assert/strict';
import {installFieldGuide} from '../public/save-notice.mjs';
const browser=await pw.launch({executablePath:await chromium.executablePath(),args:chromium.args,headless:true});
try{
 const page=await browser.newPage();
 page.setDefaultTimeout(2500);
 await page.setContent(`<form><div style="display:flex">
  <input id="second" required style="order:3">
  <input id="first" required style="order:1">
  <input disabled style="order:2"><input hidden>
  <input id="last" style="order:4">
 </div><button>Save</button></form>`);
 await page.evaluate('window.guide=('+installFieldGuide.toString()+')()');
 const active=()=>page.evaluate(()=>document.activeElement.id);
 const focus=id=>page.waitForFunction(id=>document.activeElement.id===id,id);
 await page.focus('#first');await page.keyboard.press('Tab');assert.equal(await active(),'second');
 await page.keyboard.press('Shift+Tab');assert.equal(await active(),'first');
 await page.getByText('Save',{exact:true}).click();
 await page.waitForSelector('[data-raga-missing]');
 assert.equal(await page.locator('[data-raga-missing]').count(),2);
 await page.fill('#first','A');await page.fill('#second','B');
 assert.equal(await page.locator('[data-raga-missing]').count(),0);
 await page.evaluate(()=>{
  document.body.innerHTML='<form><div id="slot"></div><input type="time" id="start"><input type="time" id="end"><details><summary>Contact</summary><input id="name"></details></form>';
  const nav=window.guide(document.querySelector('#slot'));
  const refresh=()=>nav.update([...document.querySelectorAll('input')].filter(n=>!n.value).map(field=>({field,message:'Enter '+field.id})));
  document.querySelector('form').oninput=refresh;refresh();
 });
 await page.click('.raga-field-start');await focus('start');
 await page.keyboard.press('Tab');assert.equal(await active(),'start');
 await page.fill('#start','10:30');await page.getByText('Next ›').click();await focus('end');
 await page.getByText('Next ›').click();await focus('name');
 await page.getByText('‹ Previous').click();await focus('end');
 await page.fill('#end','12:30');await page.fill('#name','Test');
 assert.equal(await page.locator('[data-raga-missing]').count(),0);
 assert.equal(await page.locator('.raga-field-guide:visible').count(),0);
 console.log('Field guide and keyboard order passed');
}finally{await browser.close();}
