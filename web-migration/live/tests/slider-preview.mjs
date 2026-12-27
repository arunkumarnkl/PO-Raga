import chrome from '@sparticuz/chromium';
import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const browser=await chromium.launch({executablePath:await chrome.executablePath(),args:chrome.args,headless:true});
try{
 const p=await browser.newPage({viewport:{width:1350,height:925}});p.setDefaultTimeout(4000);
 const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.setContent(fs.readFileSync('tests/slider.html','utf8'));
 const slider=p.locator('input[type=range]'),n=p.locator('.vpStepper input'),price=p.locator('.vpTicket strong');
 await slider.focus();await p.keyboard.press('ArrowRight');assert.equal(await price.innerText(),'£15,075.00');
 await slider.hover();await p.mouse.wheel(0,100);await p.waitForFunction(()=>document.querySelector('.vpStepper input').value==='200');
 assert.equal(await price.innerText(),'£17,000.00');
 await n.fill('250');await p.locator('h1').click();await p.screenshot({path:'/tmp/desktop.png',fullPage:true});
 const rect=await slider.boundingBox();await p.mouse.move(rect.x+rect.width/2,rect.y+20);await p.mouse.down();await p.mouse.move(rect.x+rect.width-5,rect.y+20,{steps:12});await p.mouse.up();assert.equal(await n.inputValue(),'500');
 await p.selectOption('.vpBar select:nth-of-type(1) >> nth=1','fixed');await n.fill('250');assert.equal(await price.innerText(),'£21,000.00');assert.equal(await p.locator('.vpUnit strong').innerText(),'£84.00');
 await p.selectOption('.vpBar select >> nth=0','f');await n.fill('351');assert.equal(await price.innerText(),'—');
 await n.fill('350');assert.equal(await price.innerText(),'£26,000.00');
 await p.setViewportSize({width:390,height:844});await p.locator('h1').click();await p.screenshot({path:'/tmp/mobile.png',fullPage:true});
 assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));assert.deepEqual(errors,[]);
}finally{await browser.close()}
