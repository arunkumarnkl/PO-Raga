import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import {execFileSync} from "node:child_process";
test("Worker-first embedded UI includes only public assets and omits private master data",()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),"po-inline-assets-"));
 const file=path.join(dir,"inline.mjs");
 try{
  execFileSync(process.execPath,["live/scripts/embed-static.mjs",file],{cwd:process.cwd(),timeout:12000,stdio:"pipe"});
  const src=fs.readFileSync(file,"utf8");
  assert.ok(src.includes("EMBEDDED_ASSETS"));
  assert.ok(src.includes("admin-hybrid-designer"));
  assert.ok(src.includes("function mountHybridDesigner"));
  assert.ok(src.includes("po-supplier-table-template"));
  assert.ok(src.includes("Content")||src.length>50000);
  assert.ok(!src.includes("RAGASAAN_ADMIN_SETUP_KEY"));
  assert.ok(!src.includes("CLOUDFLARE_API_TOKEN"));
  assert.ok(!src.includes("PO_Supplier_Prices"));
  assert.ok(!src.includes("auth_sessions"));
  // Match the bounded 620k public source-map guard; permit only the generated wrapper.
  assert.ok(src.length<620250);
  const encoded=src.match(/export const EMBEDDED_ASSETS=(.+);\n/);
  assert.ok(encoded,"Expected a generated asset map");
  assert.ok(encoded[1].length<=620000,"Public asset map must stay within the release budget");
  assert.doesNotThrow(()=>JSON.parse(encoded[1]));
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
