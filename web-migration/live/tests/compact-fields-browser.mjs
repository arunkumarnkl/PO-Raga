import chromium from '@sparticuz/chromium';
import {chromium as pw} from 'playwright-core';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {compactFields} from '../compact-fields.mjs';
const browser=await pw.launch({executablePath:await chromium.executablePath(),args:chromium.args,headless:true});
try{
 const page=await browser.newPage();
 await page.setContent('<!doctype html><html data-po-theme="gold"><body class="ops-unified"><main id="workspace"><section id="ops-event-workspace"></section><div id="host"></div></main></body></html>');
 const css=name=>readFileSync(new URL('../public/'+name+'.css',import.meta.url),'utf8');
 for(const name of ['style','operations-workspaces','operations-theme','po-wizard'])await page.addStyleTag({content:css(name)});
 await page.addStyleTag({content:compactFields});
 await page.evaluate(styles=>{
  const form='<label>PAX<input type="number" name="pax" value="350"></label><label>Qty<input type="number" name="qty" value="100"></label><label>Cost £<input type="number" step=".01" value="5250.50"></label><label>Date<input type="date" value="2027-09-22"></label><label>Time<input type="time" value="19:00"></label><label>Client<input value="Example"></label><label hidden>Other<input hidden></label><label>Notes<textarea></textarea></label>';
  document.querySelector('section').innerHTML=['ops-work-fields','admin-fields','cclg-form','venue-detail-fields','ms-setting-fields','po-contact-fields po-grid','dp-private-fields'].map(c=>'<div class="'+c+'">'+form+'</div>').join('');
  document.querySelector('#host').attachShadow({mode:'open'}).innerHTML='<style>'+styles+'</style><div id="planning-shell"><div class="field-grid">'+form+'</div></div>';
 },css('planning')+css('po-wizard')+compactFields);
 for(const width of [320,390,768,1280,1820]){
  await page.setViewportSize({width,height:850});
  const groups=await page.evaluate(()=>[...document.querySelectorAll('section>div'),document.querySelector('#host').shadowRoot.querySelector('.field-grid')].map(g=>{
   const controls=[...g.querySelectorAll('input:not([hidden])')];
   return [g.className,g.clientWidth,g.scrollWidth,...controls.map(n=>n.offsetWidth),new Set(controls.map(n=>n.getBoundingClientRect().top)).size,g.querySelector('label[hidden]').offsetWidth];
  }));
  for(const d of groups){
   const [name,w,scroll,pax,qty,cost,date,time,client,rows,hidden]=d;
   assert.ok(w>0&&scroll<=w+1&&pax<=90&&qty<=90&&cost>qty&&cost<=120&&date<=152&&time<=122&&client<=250&&hidden===0&&(! (w>950)||rows===1),width+' '+d);
  }
  console.log(width,groups.length,'compact form checks passed');
 }
}finally{await browser.close()}
