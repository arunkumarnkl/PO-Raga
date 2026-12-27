import chrome from '@sparticuz/chromium';
import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
for(const width of [390,1440]){
const b=await chromium.launch({executablePath:await chrome.executablePath(),args:chrome.args});
try{

 const mobile=width===390;
 const p=await b.newPage({viewport:{width,height:850},hasTouch:mobile,isMobile:mobile});
 const press=async locator=>mobile?locator.tap():locator.click();
 const check=async id=>p.waitForFunction(id=>{
  const n=document.activeElement,r=n.getBoundingClientRect();
  return n.id===id&&r.top>=0&&r.bottom<=innerHeight&&parseFloat(getComputedStyle(n).outlineWidth)>=3;
 },id);p.setDefaultTimeout(4000);
 await p.route('**/*',r=>r.fulfill(r.request().url().endsWith('mjs')?{contentType:'text/javascript',body:readFileSync('public/save-notice.mjs','utf8')}:{contentType:'text/html',body:'<meta name="viewport" content="width=device-width, initial-scale=1"><form><details><summary>Meal</summary><input required id="x"><input required id="y"></details><p role="alert">Missing fields</p><div id="guide"></div></form>'}));
 await p.goto('https://local.test/');
 assert.deepEqual(await p.evaluate(async()=>{window.lib=await import('/save-notice.mjs');return lib.eventAlertGroups([{eventId:'A'},{eventId:'B'},{eventId:'A'},{},{}]).map(g=>g.length)}),[2,1,1,1]);
 await press(p.locator('[role=alert] button'));
 await check('x');
 await press(p.locator('[role=alert] button'));
 await check('y');
 await p.evaluate(()=>window.lib.fieldGuide(document.querySelector('#guide')).update(['x','y'].map(id=>({message:id,field:document.getElementById(id)}))));
 await press(p.locator('#guide summary'));
 await press(p.locator('#guide details button').first());
 await check('x');
 await p.evaluate(()=>document.body.insertAdjacentHTML('beforeend','<table><tr><td><small class="po-row-warning-text">Quantity missing</small></td><td><input id="qty" data-po-cell="2|Order Qty"></td></tr></table><dialog open><div class="rbMain"><input id="cost" required></div><div class="rbError">Cost required</div></dialog>'));
 await press(p.locator('.po-row-warning-text button'));
 await check('qty');
 await press(p.locator('.rbError button'));
 await check('cost');
 await p.locator('dialog').evaluate(d=>d.close());
 await p.evaluate(()=>{
  document.body.insertAdjacentHTML('beforeend','<form data-ops-form="event"><div class="live-service-times"><button type="button" title="Open itinerary"><small>Dinner start ↗</small><strong>Check itinerary</strong></button></div><section hidden><div style="height:1200px"></div><table><tr data-itinerary-row="0" data-required-timing="bar"><td><input name="itinSession" value="Dinner"><input name="itinStart"></td></tr><tr data-itinerary-row="1" data-required-timing="meal"><td><input name="itinSession" value="Dinner"><input id="dinner" name="itinStart" type="time"></td></tr></table></section></form>');
  document.querySelector('.live-service-times button').onclick=()=>document.querySelector('section').hidden=false;
 });
 await press(p.locator('.live-service-times button'));await check('dinner');
 await p.evaluate(()=>document.body.insertAdjacentHTML('beforeend','<form><p data-warning-for="late">Check time</p><details><summary>Service</summary><input id="late"></details></form>'));
 await press(p.locator('[data-warning-for] button'));await check('late');
 console.log('Field visibility, focus and highlight passed',width);

}finally{await b.close()}

}
