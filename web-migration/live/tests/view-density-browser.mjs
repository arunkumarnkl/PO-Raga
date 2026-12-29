import {readFileSync} from 'node:fs';
import chromium from '@sparticuz/chromium';
import {chromium as pw} from 'playwright-core';
import assert from 'node:assert/strict';
import {compactFields} from '../compact-fields.mjs';
import {installViewDensity} from '../public/view-density.mjs';
const browser=await pw.launch({args:chromium.args,executablePath:await chromium.executablePath()});
try{
 const page=await browser.newPage();
 const file=name=>readFileSync(new URL('../public/'+name,import.meta.url),'utf8');
 const markup='<div class="ops-work-grid"><table><thead><tr><th>Event</th><th>PAX</th><th>Action</th></tr></thead><tbody><tr><td>EV-105</td><td><input type="number" value="230"></td><td><button>Open</button></td></tr></tbody></table></div>';
 await page.route('**/*',route=>{
  const name=new URL(route.request().url()).pathname.slice(1);
  if(!name)return route.fulfill({contentType:'text/html',body:file('index.html').replace('id="workspace" hidden','id="workspace"')});
  if(!name.endsWith('.css'))return route.fulfill({contentType:'application/javascript',body:''});
  return route.fulfill({contentType:'text/css',body:file(name)+(name==='po-wizard.css'?compactFields:'')});
 });
 const boot=async()=>{
  await page.goto('https://demo.test/');
  await page.evaluate(({markup,styles})=>{
   document.body.classList.add('ops-unified');
   const host=document.querySelector('#planning-host');
   host.parentNode.hidden=false;
   host.attachShadow({mode:'open'}).innerHTML='<style>'+styles+'</style><div id="planning-shell">'+markup+'</div>';
   document.querySelector('#ops-topbar').insertAdjacentHTML('afterend','<div id="demo">'+markup+'</div>');
  },{markup,styles:file('planning.css')+file('po-wizard.css')+compactFields});
  await page.addScriptTag({content:'('+installViewDensity.toString()+')(document.querySelector(".ops-top-actions"),document.querySelector("#ops-user-menu"))'});
 };
 await boot();
 const picker=page.locator('#raga-density');
 assert.equal(await picker.inputValue(),'compact');
 await page.locator('#demo input').fill('321');
 for(const width of [1440,390,320,768]){
  await page.setViewportSize({width,height:810});
  for(const view of ['compact','standard']){
   await picker.selectOption(view);
   const result=await page.evaluate(()=>{
    const bar=document.querySelector('#ops-topbar'),picker=document.querySelector('#raga-density');
    return [bar.clientWidth,bar.scrollWidth,picker.getBoundingClientRect().right,...[document.querySelector('#demo'),document.querySelector('#planning-host').shadowRoot].flatMap(root=>['td','button'].map(s=>root.querySelector(s).offsetHeight))];
   });
   console.log(width,view,result.join(' '));
   const [w,scroll,right,row,button,plan,action]=result;
   assert.ok(w&&scroll<=w+1&&right<=width+1);
   const phone=width<=680,compact=view==='compact';
   for(const h of [row,plan])assert.ok(Math.abs(h-(phone?(compact?44:56):(compact?32:48)))<=2);
   for(const h of [button,action])assert.ok(Math.abs(h-(phone?(compact?36:42):(compact?24:34)))<=2);
   assert.equal(await page.locator('#demo input').inputValue(),'321');
  }
 }
 await boot();assert.equal(await picker.inputValue(),'standard');
 await page.emulateMedia({media:'print'});assert.equal(await picker.isVisible(),false);
}finally{await browser.close()}
