import chrome from '@sparticuz/chromium';
import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const browser=await chromium.launch({executablePath:await chrome.executablePath(),args:chrome.args,headless:true});
try{
 const p=await browser.newPage({viewport:{width:1536,height:1100}});p.setDefaultTimeout(30000);
 const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.setContent(fs.readFileSync('tests/pricing.html','utf8'));
 await p.evaluate(()=>document.fonts.ready)
 await p.screenshot({path:'/tmp/desktop.png',fullPage:true})
 const gross=()=>p.evaluate(()=>calc().total)
 assert.equal(await gross(),40980)
 await p.locator('.card').first().dragTo(p.locator('.drop'))
 assert.equal(await p.evaluate(()=>pack().id),0)
 await p.evaluate(()=>resetDemo())
 await p.selectOption('[aria-label="Venue hire VAT"]','20:1')
 assert.equal(await gross(),39980)
 await p.evaluate(()=>resetDemo())
 await p.click('#reviewBtn')
 await p.click('text=Confirm & issue locally')
 await p.evaluate(()=>{dlg.style.maxHeight='none';dlg.style.position='absolute'});await p.locator("#dlg").screenshot({path:"/tmp/mobile.png",timeout:60000})
 await p.fill('#offer','38000')
 await p.fill('#comment','Can we agree this total?')
 await p.click('text=Submit demo request')
 await p.click('text=Create draft at')
 assert.equal(await gross(),38000)
 await p.click('#reviewBtn')
 await p.selectOption('#role','Director')
 await p.click('#reviewBtn')
 await p.click('#dlg button.primary')
 assert.equal(await p.evaluate(()=>issued.total),40980)
 assert.equal(await p.evaluate(()=>q.state),'Approved')
 assert.deepEqual(errors,[])
}finally{await browser.close()}
