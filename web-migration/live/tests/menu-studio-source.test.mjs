import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {dirname,resolve} from "node:path";

const root=resolve(dirname(fileURLToPath(import.meta.url)),"../../..");
const source=resolve(root,"integrations/menu-studio-original");
const manifest=JSON.parse(readFileSync(resolve(source,"SOURCE_MANIFEST.json"),"utf8"));
test("Complete original Menu Studio browser asset inventory is preserved exactly",()=>{
 assert.equal(manifest.source,"arunkumarnkl/Menustudio");
 assert.equal(Object.keys(manifest.assets).length,25);
 for(const [name,expected] of Object.entries(manifest.assets)){
  assert.match(name,/^[\w./-]+$/);
  const bytes=readFileSync(resolve(source,name));
  const actual=createHash("sha1").update("blob "+bytes.length+"\0").update(bytes).digest("hex");
  assert.equal(actual,expected,"Source asset was modified: "+name);
 }
});
test("Original Designer and all seven print formats are retained",()=>{
 const html=readFileSync(resolve(source,"index.html"),"utf8");
 for(const id of ["tab-builder","tab-basic","tab-design","tab-export","tab-summary","paper-render-target"])
  assert.ok(html.includes(id),id+" is missing from original");
 const auth=readFileSync(resolve(source,"security-app.js"),"utf8");
 for(const format of ["a4","a4-live","half-a4","a8-grid","foldtags-grid","a6-grid","canape-grid"])
  assert.ok(auth.includes(format),format+" must not be dropped");
});
test("Imported source is isolated from the PO-Raga public assets",()=>{
 const html=readFileSync(resolve(root,"web-migration/live/public/index.html"),"utf8");
 assert.ok(html.includes("Open full Menu Studio designer"));
 assert.ok(!html.includes("src=\"./security-app.js\""));
});
