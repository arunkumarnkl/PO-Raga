import chrome from '@sparticuz/chromium';
import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const b=await chromium.launch({executablePath:await chrome.executablePath(),args:chrome.args});
try{
 const p=await b.newPage();p.setDefaultTimeout(4000);
 await p.route('**/*',r=>r.fulfill(r.request().url().endsWith('mjs')?{contentType:'text/javascript',body:readFileSync('public/save-notice.mjs','utf8')}:{contentType:'text/html',body:'<form><details><summary>Meal</summary><input required id="x"><input required id="y"></details><p role="alert">Missing fields</p><div id="guide"></div></form>'}));
 await p.goto('https://local.test/');
 assert.deepEqual(await p.evaluate(async()=>{window.lib=await import('/save-notice.mjs');return lib.eventAlertGroups([{eventId:'A'},{eventId:'B'},{eventId:'A'},{},{}]).map(g=>g.length)}),[2,1,1,1]);
 await p.locator('[role=alert] button').click();
 await p.waitForFunction(()=>document.activeElement.id==='x');
 await p.locator('[role=alert] button').click();
 await p.waitForFunction(()=>document.activeElement.id==='y');
 await p.evaluate(()=>window.lib.fieldGuide(document.querySelector('#guide')).update(['x','y'].map(id=>({message:id,field:document.getElementById(id)}))));
 await p.locator('#guide summary').click();
 await p.locator('#guide details button').first().click();
 await p.waitForFunction(()=>document.activeElement.id==='x');
 await p.evaluate(()=>document.body.insertAdjacentHTML('beforeend','<table><tr><td><small class="po-row-warning-text">Quantity missing</small></td><td><input id="qty" data-po-cell="2|Order Qty"></td></tr></table><dialog open><div class="rbMain"><input id="cost" required></div><div class="rbError">Cost required</div></dialog>'));
 await p.locator('.po-row-warning-text button').click();
 await p.waitForFunction(()=>document.activeElement.id==='qty');
 await p.locator('.rbError button').click();
 await p.waitForFunction(()=>document.activeElement.id==='cost');
 console.log('Event grouping and field links passed');
}finally{await b.close()}
