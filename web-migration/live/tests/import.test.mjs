import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {execFileSync} from "node:child_process";
test("private database generates only bounded D1 SQL upload batches",()=>{
 const folder=fs.mkdtempSync(path.join(os.tmpdir(),"po-private-master-"));
 try{
  const out=path.join(folder,"sql");
  execFileSync(process.execPath,["live/scripts/prepare-master-import.mjs",out],{cwd:process.cwd(),stdio:"pipe",timeout:15000});
  const names=fs.readdirSync(out).sort();
  assert.ok(names.length>=4,"Expected several small SQL files");
  const sql=names.map(name=>{
   assert.match(name,/^\d{3}\.sql$/);
   const file=path.join(out,name),size=fs.statSync(file).size;
   assert.ok(size<=32768,"D1 upload file too large: "+name+" "+size);
   return fs.readFileSync(file,"utf8");
  }).join("\n");
  assert.ok(sql.includes("INSERT INTO po_master_snapshots"));
  assert.ok(sql.includes("'ingredients'"));
  assert.ok(sql.includes("'recipe'"));
  assert.ok(sql.includes("ON CONFLICT(dataset) DO UPDATE"));
  assert.ok(sql.includes("SET payload=payload || "));
  assert.ok(!/BEGIN TRANSACTION|\bCOMMIT\s*;/i.test(sql));
  assert.ok(sql.length>100000);
  // A D1 statement should be far smaller than SQLite's SQL-size ceiling.
  for(const line of sql.split("\n"))if(line.trim())assert.ok(Buffer.byteLength(line,"utf8")<12000,"Long D1 SQL statement");
  assert.equal(fs.existsSync("live/public/ragasaan_master_import.sql"),false);
 }finally{fs.rmSync(folder,{recursive:true,force:true});}
});
