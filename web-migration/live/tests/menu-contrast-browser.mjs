import {chromium as pw} from 'playwright-core';
import chromium from '@sparticuz/chromium';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {foodCardTheme,setCardNote} from '../public/food-recipe-ui.mjs';
const css=name=>readFileSync(new URL('../public/'+name+'.css',import.meta.url),'utf8');
const browser=await pw.launch({executablePath:await chromium.executablePath(),args:chromium.args,headless:true});
try{
 const page=await browser.newPage();
 const theme=foodCardTheme({title:'Sri Lankan Menu'});
 assert.equal(theme.name,'Ivory & Gold');
 await page.setContent(`<!doctype html><html data-po-theme="gold"><style>${['style','operations-workspaces','operations-theme','po-wizard','event-sheet-reference'].map(css).join('\n')}</style>
 <body class="ops-unified"><main id="workspace"><section id="recipe-catalogue" class="panel">
 <div id="recipe-drinks-panel"><div class="raga-package-menu-layout"><article class="raga-package-menu-main"><h3>Gold</h3><p>6 hours</p><section class="raga-menu-category"><h4>Welcome drink</h4><p>Prosecco</p></section></article></div></div>
 <article class="catalogue-food-card" style="--food-ink:${theme.ink};--food-paper:${theme.paper};--food-accent:${theme.accent}"><h2>Sri Lankan Menu</h2><p>Chicken 65<small class="card-note"></small></p></article></section></main></body></html>`);
 const check=async()=>{
  await page.evaluate('('+setCardNote.toString()+')(document.querySelector(".card-note"),"Eggs · MC: Nuts")');
  const style=selector=>page.locator(selector).evaluate(n=>{const s=getComputedStyle(n);return [parseFloat(s.fontSize),s.webkitTextFillColor,s.backgroundColor]});
  const [size]=await style('article.catalogue-food-card p');
  const declared=await style(".food-declared"),precaution=await style(".food-precaution");assert.ok(Math.abs(declared[0]-size/2)<0.01);assert.equal(declared[1],"rgb(139, 30, 32)");
  assert.ok(Math.abs(precaution[0]-size/2)<0.01);assert.equal(precaution[1],"rgb(112, 70, 0)");
 };
 for(const width of [390,1440]){
  await page.setViewportSize({width,height:900});
  await check();
  for(const key of ['.raga-package-menu-main','.catalogue-food-card'])assert.equal((await styleFor(key))[2],'rgb(255, 250, 240)');
  async function styleFor(key){return page.locator(key).evaluate(n=>{const s=getComputedStyle(n);return [s.fontSize,s.webkitTextFillColor,s.backgroundColor]})}
  for(const key of ['.raga-menu-category p','.raga-menu-category h4','.raga-package-menu-main h3','.catalogue-food-card p'])assert.ok((await styleFor(key))[1].match(/\d+/g).slice(0,3).every(v=>Number(v)<140),key);
 }
 await page.emulateMedia({media:'print'});
 await page.setContent(`<html data-food-card-theme="Ivory &amp; Gold"><style>${css('food-card-print')}</style><body><main><article class="catalogue-food-card"><p>Chicken 65<small class="card-note"></small></p></article></main></body></html>`);
 await check();
 console.log('Verified card contrast and allergen ratios on phone, desktop and print');
}finally{await browser.close()}
