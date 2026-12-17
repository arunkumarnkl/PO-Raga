/* Synthetic local-only browser acceptance for the private floor reference workflow.
   No real event, account, D1 database, R2 object, network service or deployment. */
const {chromium}=require("playwright");
const {createServer}=require("node:http");
const fs=require("node:fs"),path=require("node:path"),assert=require("node:assert/strict"),{deflateSync}=require("node:zlib");
const root=path.resolve(__dirname,"../public");
const eventId="event-1",assetId="12345678-1234-1234-1234-123456789012",preview="/api/ops/floor-attachment/"+eventId+"/"+assetId+"?preview=1";
const w=1200,h=600;
const u32=n=>{const b=Buffer.alloc(4);b.writeUInt32BE(n>>>0);return b;};
function crc32(data){let n=0xffffffff;for(const x of data){n^=x;for(let k=0;k<8;k++)n=n&1?(n>>>1)^0xedb88320:n>>>1;}return (n^0xffffffff)>>>0;}
function chunk(type,data){const payload=Buffer.concat([Buffer.from(type),data]);return Buffer.concat([u32(data.length),payload,u32(crc32(payload))]);}
const raw=Buffer.alloc((w*3+1)*h,255);
for(let y=0;y<h;y++){raw[y*(w*3+1)]=0;for(let x=0;x<w;x++)if(x>=120&&x<=1080&&y>=120&&y<=480&&(x<=124||x>=1076||y<=124||y>=476)){const i=y*(w*3+1)+1+x*3;raw[i]=raw[i+1]=raw[i+2]=30;}}
const png=Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk("IHDR",Buffer.concat([u32(w),u32(h),Buffer.from([8,2,0,0,0])])),chunk("IDAT",deflateSync(raw)),chunk("IEND",Buffer.alloc(0))]);
const html=`<!doctype html><meta charset="utf-8"><form id="fixture"></form><script type="module">
import {openFloorReference,renderSeatingEditor,bindFloorEditor} from "/event-seating-ui.mjs";
import {floorMeasurements} from "/event-seating.mjs";
const event={id:"${eventId}",hall:"Main Hall",sessions:[{name:"Dinner",pax:100}]};
const asset={id:"${assetId}",name:"hall.png",session:"Dinner",hall:"Main Hall"};
document.querySelector("form").innerHTML=renderSeatingEditor(event);
bindFloorEditor(document.body,{},()=>{},[asset],event.id);
window.openReference=()=>openFloorReference({eventId:event.id,attachment:asset,editable:true,onApply:value=>window.measurement={value,result:floorMeasurements(value)}});
window.ready=true;
</script>`;
const server=createServer((req,res)=>{
 if(req.url==="/"){res.writeHead(200,{"Content-Type":"text/html; charset=utf-8"});return res.end(html);}
 if(req.url===preview){res.writeHead(200,{"Content-Type":"image/png","Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Content-Security-Policy":"default-src 'none'; sandbox"});return res.end(png);}
 const file=path.resolve(root,"."+String(req.url||"").split("?")[0]);
 if(!file.startsWith(root+path.sep)||!file.endsWith(".mjs")||!fs.existsSync(file)){res.writeHead(404);return res.end();}
 res.writeHead(200,{"Content-Type":"text/javascript; charset=utf-8"});res.end(fs.readFileSync(file));
});
(async()=>{
 let browser;
 try{
  await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
  browser=await chromium.launch({headless:true});
  const page=await browser.newPage({viewport:{width:1200,height:1000}}),errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  await page.goto("http://127.0.0.1:"+server.address().port);
  await page.waitForFunction(()=>window.ready===true);
  const resource=page.waitForResponse(r=>r.url().endsWith(preview)&&r.ok());
  await page.getByLabel("Reference map",{exact:true}).selectOption(assetId);
  await resource;
  assert.ok((await page.locator("[data-floor-canvas] image").getAttribute("href")).endsWith(preview));
  assert.match(await page.locator("[data-floor-summary]").textContent(),/visual guide/);
  await page.evaluate(()=>{void window.openReference();});
  const svg=page.locator("dialog[open] [data-ref-map] svg");
  await svg.waitFor();
  await page.locator("[data-ref-metres]").fill("10");
  const click=async(x,y)=>{
   const p=await svg.evaluate((el,[x,y])=>{const p=new DOMPoint(x,y).matrixTransform(el.getScreenCTM());return [p.x,p.y];},[x,y]);
   await page.mouse.click(...p);
  };
  await click(120,120);await click(360,120);
  await page.locator("[data-ref-mode]").selectOption("width");await click(120,120);await click(1080,120);
  await page.locator("[data-ref-mode]").selectOption("depth");await click(120,120);await click(120,480);
  assert.match(await page.locator("[data-ref-status]").textContent(),/Estimated width: .* m · depth: .* m/);
  await page.locator("[data-ref-apply]").click();
  const saved=await page.evaluate(()=>window.measurement);
  assert.equal(saved.value.referenceMetres,10);
  assert.ok(Math.abs(saved.result.widthM-40)<0.3,"unexpected width "+saved.result.widthM);
  assert.ok(Math.abs(saved.result.depthM-15)<0.3,"unexpected depth "+saved.result.depthM);
  assert.equal(await page.locator("dialog[open]").count(),0);
  assert.deepEqual(errors,[]);
  console.log("Floor reference browser acceptance passed: private image, overlay, calibrated width and depth.");
 }finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
})().catch(e=>{console.error(e);process.exitCode=1;});
