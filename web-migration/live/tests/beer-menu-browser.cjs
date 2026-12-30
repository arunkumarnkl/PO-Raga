const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const http=require('node:http');
const {chromium}=require('playwright');
const root=path.join(__dirname,'../public');
const server=http.createServer((req,res)=>{
 const name=req.url.split('?')[0];
 if(name==='/'){res.setHeader('Content-Type','text/html');return res.end('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/style.css"><section id="recipe-beer-panel"></section>');}
 if(!['/style.css','/beer-keg-menu-ui.mjs'].includes(name)){res.writeHead(404);return res.end();}
 res.setHeader('Content-Type',name.endsWith('.css')?'text/css':'text/javascript');res.end(fs.readFileSync(path.join(root,name)));
});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;
 try{
  browser=await chromium.launch({headless:true});
  for(const width of [1440,390]){
   const page=await browser.newPage({viewport:{width,height:850}});
   await page.goto('http://127.0.0.1:'+server.address().port);
   await page.evaluate(async()=>{
    const {mountBeerMenu}=await import('/beer-keg-menu-ui.mjs');
    await mountBeerMenu({host:document.querySelector('#recipe-beer-panel'),call:async url=>{
     if(url!=='/api/admin/studio/beer-menu')throw Error('Unexpected endpoint');
     return {items:[{name:'Fosters',salePence:39900},{name:'Stella',salePence:40900}],terms:'Minimum purchase: 3 kegs.'};
    }});
   });
   assert.equal(await page.locator('.beer-menu-card').count(),2);
   assert.match(await page.locator('.beer-menu-card').first().innerText(),/£399.00/);
   assert.match(await page.locator('.beer-menu-terms').innerText(),/3 kegs/);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   await page.evaluate(()=>{window.print=()=>{window.printChecked=document.body.classList.contains('beer-menu-print');};});
   await page.getByRole('button',{name:'Print / Save PDF'}).click();
   assert.equal(await page.evaluate(()=>window.printChecked),true);
   await page.close();
  }
  console.log('Beer menu desktop, mobile and print controls passed');
 }finally{await browser?.close();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1;});
