// Generate SMALL private SQL files. No user credentials, secrets or import payloads enter logs.
// D1 rejects oversized SQL statements (SQLITE_TOOBIG). Each statement stays < 12 KiB,
// and each SQL upload file stays < 40 KiB.
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import {fileURLToPath} from "node:url";
import {IMPORTABLE_DATASETS} from "../catalog.mjs";
import {validateVenueIdentities} from "./validate-venue-identities.mjs";

const outDir=path.resolve(process.argv[2]||path.join(os.tmpdir(),"ragasaan_master_import"));
const base=fileURLToPath(new URL("../../../database/",import.meta.url));
const sqlQuote=value=>"'"+String(value).replaceAll("'","''")+"'";
const MAX_CHUNK_BYTES=4096;
const MAX_FILE_BYTES=32768;
const pieces=(value)=>{
 const output=[];let chunk="",bytes=0;
 for(const char of value){
  const byteLength=Buffer.byteLength(char,"utf8");
  if(bytes+byteLength>MAX_CHUNK_BYTES&&chunk){output.push(chunk);chunk="";bytes=0;}
  chunk+=char;bytes+=byteLength;
 }
 if(chunk)output.push(chunk);
 return output;
};
// Preflight the complete venue identity set before writing even the first batch.
validateVenueIdentities(JSON.parse(fs.readFileSync(path.join(base,"venue.json"),"utf8")).rows);
if(fs.existsSync(outDir))throw Error("Import directory already exists: refuse overwrite");
fs.mkdirSync(outDir,{recursive:true,mode:0o700});
let batch=[],batchBytes=0,fileIndex=0,statementCount=0;
const flush=()=>{
 if(!batch.length)return;
 const filename=String(++fileIndex).padStart(3,"0")+".sql";
 fs.writeFileSync(path.join(outDir,filename),batch.join("\n")+"\n",{mode:0o600});
 batch=[];batchBytes=0;
};
const add=statement=>{
 const bytes=Buffer.byteLength(statement+"\n","utf8");
 if(bytes>12000)throw Error("Single SQL statement exceeds safety limit");
 if(batchBytes+bytes>MAX_FILE_BYTES)flush();
 batch.push(statement);batchBytes+=bytes;statementCount++;
};
for(const name of IMPORTABLE_DATASETS){
 const data=JSON.parse(fs.readFileSync(path.join(base,name+".json"),"utf8"));
 if(!data||!Array.isArray(data.rows)||!Array.isArray(data.rows[0]))throw Error("Invalid master table: "+name);
 const count=Math.max(0,data.rows.length-1);
 if(name==="ingredients"&&count<100)throw Error("Ingredient master unexpectedly incomplete");
 if(name==="recipe"&&count<50)throw Error("Recipe book unexpectedly incomplete");
 const json=JSON.stringify(data.rows);
 const chunks=pieces(json);
 if(chunks.join("")!==json||!chunks.length)throw Error("Master split failed: "+name);
 // First statement is an idempotent upsert, clearing any previous partial import.
 add("INSERT INTO po_master_snapshots (dataset,payload,row_count,imported_at) VALUES ("+sqlQuote(name)+","+sqlQuote(chunks[0])+","+count+",CURRENT_TIMESTAMP) ON CONFLICT(dataset) DO UPDATE SET payload=excluded.payload,row_count=excluded.row_count,imported_at=excluded.imported_at;");
 for(const chunk of chunks.slice(1))add("UPDATE po_master_snapshots SET payload=payload || "+sqlQuote(chunk)+" WHERE dataset="+sqlQuote(name)+";");
 process.stdout.write(name+": "+count+" records validated, "+chunks.length+" chunks\n");
}
flush();
if(fileIndex<1)throw Error("No SQL batches created");
process.stdout.write("Prepared "+fileIndex+" private D1 batches / "+statementCount+" bounded SQL statements. Values not logged.\n");
