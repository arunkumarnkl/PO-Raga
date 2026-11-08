// Build a private SQL import file on the trusted CI runner, NEVER in public/static assets.
import fs from "node:fs";
import path from "node:path";
import {IMPORTABLE_DATASETS} from "../catalog.mjs";
const out=path.resolve(process.argv[2]||"/tmp/ragasaan_master_import.sql");
const base=path.resolve("..","database");
const escape=s=>String(s).replaceAll("'","''");
// D1 import CLI does not support explicit BEGIN/COMMIT (it manages transactions internally).
const statements=[];
for(const name of IMPORTABLE_DATASETS){
 const file=path.join(base,name+".json");
 const data=JSON.parse(fs.readFileSync(file,"utf8"));
 if(!data||!Array.isArray(data.rows)||!Array.isArray(data.rows[0]))throw Error("Invalid master table: "+name);
 const count=Math.max(0,data.rows.length-1);
 if(name==="ingredients"&&count<100)throw Error("Ingredient master unexpectedly incomplete");
 if(name==="recipe"&&count<50)throw Error("Recipe book unexpectedly incomplete");
 const json=JSON.stringify(data.rows);
 statements.push("INSERT INTO po_master_snapshots(dataset,payload,row_count,imported_at) VALUES ('"+escape(name)+"','"+escape(json)+"',"+count+",CURRENT_TIMESTAMP) ON CONFLICT(dataset) DO UPDATE SET payload=excluded.payload,row_count=excluded.row_count,imported_at=excluded.imported_at;");
 process.stdout.write(name+": "+count+" records validated\n");
}

fs.writeFileSync(out,statements.join("\n"),{mode:0o600});
process.stdout.write("Prepared "+IMPORTABLE_DATASETS.length+" private datasets for D1 import. Values are not logged.\n");
