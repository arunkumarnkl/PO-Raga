import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {execFileSync} from "node:child_process";
test("private GitHub masters generate D1-safe upserts with no public files",()=>{
 const folder=fs.mkdtempSync(path.join(os.tmpdir(),"po-private-master-")),file=path.join(folder,"import.sql");
 try{
  execFileSync(process.execPath,["live/scripts/prepare-master-import.mjs",file],{cwd:process.cwd(),stdio:"pipe",timeout:12000});
  const sql=fs.readFileSync(file,"utf8");
  assert.ok(sql.includes("INSERT INTO po_master_snapshots"));
  assert.ok(sql.includes("'ingredients'"));
  assert.ok(sql.includes("'recipe'"));
  assert.ok(sql.includes("ON CONFLICT(dataset) DO UPDATE"));
  assert.ok(!/BEGIN TRANSACTION|\bCOMMIT\s*;/i.test(sql));
  assert.ok(sql.length>100000);
  assert.equal(fs.existsSync("live/public/ragasaan_master_import.sql"),false);
 }finally{fs.rmSync(folder,{recursive:true,force:true});}
});
