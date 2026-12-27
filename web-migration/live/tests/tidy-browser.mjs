import chromium from '@sparticuz/chromium';
import {chromium as pw} from 'playwright-core';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const browser=await pw.launch({executablePath:await chromium.executablePath(),args:chromium.args,headless:true});
try{
 const page=await browser.newPage();
 page.setDefaultTimeout(5000);
 await page.setContent('<html data-po-density="compact" data-po-theme="gold"><body class="ops-unified"><main id="workspace" style="display:block;margin:0;padding:16px;width:100%;box-sizing:border-box"><section id="recipe-catalogue" class="panel"><section id="drinks-package-panel"></section></section><label hidden><input type="checkbox">Hidden</label></main></body></html>');
 for(const f of ['style','operations-workspaces','operations-theme','po-wizard'])await page.addStyleTag({path:'public/'+f+'.css'});
 const src=readFileSync('public/drinks-package-ui.mjs','utf8');
 await page.addScriptTag({content:src.slice(src.indexOf('export function mountDrinksPackages('),src.indexOf('// The Event Sheet uses')).replace('export function','function')});
 await page.evaluate(async()=>{
  const profile={};
  window.renderPackagePicker=()=>{};window.mountPlannerPackagePrices=()=>{};window.mountDrinksExtraLink=()=>{};
  await mountDrinksPackages({getProfile:()=>profile,$:id=>document.getElementById(id),call:async()=>({canSelect:true,packages:[],events:[{id:"test",date:"2026-12-28",no:"1",venue:"Addington Palace",title:"Wedding Reception and Dinner"}],event:{sessions:[]},packageRows:[{label:"Alcohol tier review required"}]})}).open("test");
 });
 await page.locator('.package-sharing label').first().waitFor();
 for(const width of [360,430,768,1440]){
  await page.setViewportSize({width,height:800});
  await page.waitForTimeout(100);
  const metrics=await page.evaluate(()=>Array.from(document.querySelectorAll('.package-sharing label')).map(l=>{
   const r=l.querySelector('input').getBoundingClientRect(),range=document.createRange();range.selectNodeContents(l.firstChild);const t=range.getBoundingClientRect();
   return [r.right,t.left,Math.abs(r.y+r.height/2-t.y-t.height/2),t.right]
  }));
  console.log(width,metrics);
  assert.equal(metrics.length,2);
  for(const [end,start,diff,right] of metrics)assert.ok(end<start&&diff<4&&right<=width);
  assert.equal(await page.locator('label[hidden]').first().isVisible(),false);
  if(width===360)assert.ok(await page.locator('.package-reference').isVisible());
  await page.locator('.package-sharing label').first().click();
 }
}finally{await browser.close()}
