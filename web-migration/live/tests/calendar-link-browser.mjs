import c from '@sparticuz/chromium';
import {chromium} from 'playwright-core';
import {build} from 'esbuild';
import {setup} from './tasting-fixture.mjs';
import assert from 'node:assert/strict';
const {api}=setup(),data=await api({op:'read'});
const b=await chromium.launch({args:c.args,executablePath:await c.executablePath()});
try{
 const p=await b.newPage(),errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 const result=await build({entryPoints:['tasting-page.mjs'],bundle:true,keepNames:true,format:'esm',write:false});
 const {tastingPage}=await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].text).toString('base64'));
 const response=tastingPage(true),body=await response.text();
 await p.route('https://qa.test/**',route=>{
  const path=new URL(route.request().url()).pathname;
  if(path==='/')return route.fulfill({contentType:'text/html',body:'<a target="page" href="/api/tastings?key=s%3A1&workspace=1">Food tastings</a><iframe name="page" width="100%" height="720"></iframe>'});
  if(path==='/api/auth/me')return route.fulfill({json:{csrf:'dummy'}});
  if(route.request().method()==='POST')return route.fulfill({json:data});
  return route.fulfill({body,headers:Object.fromEntries(response.headers)});
 });
 for(const width of [390,1440]){
  await p.setViewportSize({width,height:850});await p.goto('https://qa.test/');await p.click('a');
  const main=p.frameLocator('iframe').locator('main');
  await main.getByText('Loading calendar…').waitFor({state:'hidden',timeout:2500}).catch(()=>{});
  console.log(errors,(await main.innerText()).slice(0,90));assert.deepEqual(errors,[]);assert.ok((await main.innerText()).length>50);
 }
}finally{await b.close()}
