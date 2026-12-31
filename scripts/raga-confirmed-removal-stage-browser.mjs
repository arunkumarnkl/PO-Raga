import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {resolve} from "node:path";
const require=createRequire(resolve(process.env.SOURCE_DIR)+"/package.json");
const {chromium}=require("playwright");
assert.equal(process.env.STAGING_ORIGIN,"https://ragasaan-po-menu-staging.arunkumarnkl.workers.dev");
const browser=await chromium.launch({headless:true});
try{
 for(const width of [1200,390]){
  const page=await browser.newPage({viewport:{width,height:844}});
  await page.goto(process.env.STAGING_ORIGIN,{waitUntil:"domcontentloaded"});
  const login=page.locator("#login-form");await login.waitFor({state:"visible",timeout:45000});
  await login.locator("[name=username]").fill(process.env.STAGE_USERNAME);
  await login.locator("[name=password]").fill(process.env.STAGE_PASSWORD);
  await login.locator("button[type=submit]").click();
  await page.locator("#raga-hub").waitFor({state:"visible",timeout:45000});
  await page.goto(process.env.STAGING_ORIGIN+"/api/sales",{waitUntil:"domcontentloaded"});
  await page.getByRole("button",{name:"Deleted items",exact:true}).click({timeout:45000});
  await page.getByRole("heading",{name:"Deleted enquiries & proposals"}).waitFor();
  await page.getByRole("button",{name:"Back to enquiries",exact:true}).click();
  await page.getByRole("button",{name:"+ New enquiry",exact:true}).waitFor();
  await page.close();console.log("Deleted items navigation passed at width",width);
 }
}finally{await browser.close();}
