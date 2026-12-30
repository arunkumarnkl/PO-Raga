import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {resolve} from "node:path";
import {execFileSync} from "node:child_process";
const require=createRequire(resolve(process.env.SOURCE_DIR||".")+"/package.json");
const {chromium}=require("playwright");
const origin=process.env.STAGING_ORIGIN;
assert.equal(origin,"https://ragasaan-po-menu-staging.arunkumarnkl.workers.dev");
assert.ok(process.env.STAGE_USERNAME&&process.env.STAGE_PASSWORD);
// Generate a synthetic workbook in memory. No customer data is uploaded.
const workbook=execFileSync("python3",["-c",`
import io, zipfile, sys
from xml.sax.saxutils import escape
b=io.BytesIO()
rows=[["Event Date ","Venue","sales","Cordinator"],["05/01/2037","Test Hall","Test Sales","Test Coordinator"]]
ns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"
rel="http://schemas.openxmlformats.org/officeDocument/2006/relationships"
with zipfile.ZipFile(b,"w",zipfile.ZIP_DEFLATED) as z:
 z.writestr("xl/workbook.xml",f'<workbook xmlns="{ns}" xmlns:r="{rel}"><sheets><sheet name="Bookings" sheetId="1" r:id="rId1"/></sheets></workbook>')
 z.writestr("xl/_rels/workbook.xml.rels",'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Target="worksheets/sheet1.xml" Type="'+rel+'/worksheet"/></Relationships>')
 data=""
 for i,row in enumerate(rows,1):
  cells="".join(f'<c r="{chr(65+j)}{i}" t="inlineStr"><is><t>{escape(v)}</t></is></c>' for j,v in enumerate(row))
  data+=f'<row r="{i}">{cells}</row>'
 z.writestr("xl/worksheets/sheet1.xml",f'<worksheet xmlns="{ns}"><sheetData>{data}</sheetData></worksheet>')
sys.stdout.buffer.write(b.getvalue())
`]);
const browser=await chromium.launch({headless:true});
try{
 const page=await browser.newPage({viewport:{width:1440,height:900}});
 const errors=[];page.on("pageerror",e=>errors.push(e.message));
 await page.goto(origin,{waitUntil:"domcontentloaded"});
 const login=page.locator("#login-form");await login.waitFor({state:"visible",timeout:45000});
 await login.locator("[name=username]").fill(process.env.STAGE_USERNAME);
 await login.locator("[name=password]").fill(process.env.STAGE_PASSWORD);
 await login.locator("button[type=submit]").click();
 const hub=page.locator("#raga-hub");await hub.waitFor({state:"visible",timeout:45000});
 await hub.getByRole("button",{name:"Event planning",exact:true}).click();
 await page.getByRole("button",{name:"Event View",exact:true}).click();
 await page.locator("[data-upload]").click();
 const input=page.locator("#booking-file");
 await input.setInputFiles({name:"roster.xlsx",mimeType:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",buffer:workbook});
 await page.locator("#import-form").waitFor({state:"visible",timeout:30000});
 assert.equal(await page.locator('[name="source-planner"]').inputValue(),"Test Sales");
 assert.equal(await page.locator('[name="coordinator"]').inputValue(),"Test Coordinator");
 assert.equal(await page.locator('[name="action"]').inputValue(),"skip");
 // Upload again to exercise the asynchronous file-change handler.
 await input.setInputFiles({name:"roster-again.xlsx",mimeType:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",buffer:workbook});
 await page.locator("#import-form").waitFor({state:"visible",timeout:30000});
 assert.equal(await page.locator('[name="coordinator"]').inputValue(),"Test Coordinator");
 assert.deepEqual(errors,[]);
 console.log("Planning workbook upload and repeat review passed");
}finally{await browser.close();}
