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
  await page.getByRole("button",{name:"+ New enquiry",exact:true}).click({timeout:45000});
  const hide=page.getByRole("button",{name:"Hide live proposal",exact:true});await hide.waitFor();
  await page.getByRole("button",{name:"Adjust grid",exact:true}).click();
  const dialog=page.locator("dialog[open]");await dialog.waitFor();
  await dialog.locator("input[type=range]").fill("42");
  assert.equal(await page.locator("body").evaluate(n=>n.style.getPropertyValue("--sales-pane-width")),"42%");
  await dialog.getByRole("button",{name:"Save layout"}).click();
  if(width>820){
   const handle=page.getByRole("separator",{name:"Resize proposal columns"});assert.ok(await handle.isVisible());
   await handle.focus();await page.keyboard.press("ArrowRight");
   assert.equal(await page.locator("body").evaluate(n=>n.style.getPropertyValue("--sales-pane-width")),"44%");
  }
  await hide.click();assert.equal(await page.locator(".livePane").isVisible(),false);
  await page.getByRole("button",{name:"Show live proposal",exact:true}).click();
  assert.equal(await page.locator("body").evaluate(n=>n.classList.contains("inputsOnly")),false);
  await page.getByRole("button",{name:"Form layout",exact:true}).click();
  await page.getByLabel("Form section").waitFor();
  await page.getByRole("button",{name:"Close",exact:true}).click();
  assert.equal(await page.locator(".sales-session-fields").first().evaluate(n=>getComputedStyle(n).flexWrap),"nowrap");
  await page.close();console.log("Proposal controls passed at width",width);
 }
}finally{await browser.close();}
