// Build a static public-only source map into the Worker script to avoid stale edge asset manifests.
// Does not read/commit database files, secrets or user records.
import fs from "node:fs";
import path from "node:path";
const root=path.resolve("live/public");
const allowed=["index.html","app.mjs","admin-ui.mjs","hybrid-ui.mjs","po-ui.mjs","style.css"];
const map={};
for(const name of allowed){
 const file=path.join(root,name);
 if(!fs.statSync(file).isFile())throw Error("Missing public asset "+name);
 map["/"+name]=fs.readFileSync(file,"utf8");
}
map["/"]=map["/index.html"];
if(Object.keys(map).length!==allowed.length+1)throw Error("Embedded asset inventory mismatch");
const encoded=JSON.stringify(map);
if(encoded.length>400000)throw Error("Public assets exceed Worker embedding limit");
fs.writeFileSync(path.resolve(process.argv[2]||"live/static-embedded.mjs"),"// Generated from PUBLIC UI only; no private master data.\nexport const EMBEDDED_ASSETS="+encoded+";\n",{mode:0o600});
console.log("Embedded "+allowed.length+" public UI files in Worker bundle; no data-master files included.");
