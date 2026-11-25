// Build a static public-only source map into the Worker script to avoid stale edge asset manifests.
// Does not read/commit database files, secrets or user records.
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
const root=fileURLToPath(new URL("../public/",import.meta.url));
const allowed=["index.html","app.mjs","admin-ui.mjs","hybrid-ui.mjs","po-ui.mjs","po-linked-prefill.mjs","permissions.mjs","style.css",...["negroni","rob-roy","white-russian","espresso"].map(name=>"recipe-photos/"+name+".jpg")];
const planning=["planning.html","planning-redirect.mjs","planning.css","planning.mjs","planning-engine.mjs","planning-method.mjs","planning-import.mjs"];
const planningEncoded=JSON.stringify(Object.fromEntries(planning.map(name=>["/"+name,fs.readFileSync(path.join(root,name),"utf8")])));
// Planning includes staffing and the Drinks Packages catalogue; keep a bounded source-embedding budget.
const planningLimit=350000;
console.log(`Planning assets: ${planningEncoded.length.toLocaleString("en-GB")} / ${planningLimit.toLocaleString("en-GB")} characters`);
if(planningEncoded.length>planningLimit)throw Error(`Public Planning assets exceed Worker embedding limit (${planningEncoded.length} > ${planningLimit}); update from the latest development branch and inspect planning assets before changing the limit.`);
const internal=process.argv.includes("--internal");
const output=process.argv.slice(2).find(arg=>arg!=="--internal");
const map={};
for(const name of allowed){
 const file=path.join(root,name);
 if(!fs.statSync(file).isFile())throw Error("Missing public asset "+name);
 let contents=fs.readFileSync(file,name.endsWith(".jpg")?"base64":"utf8");
 // Trim markup indentation and standalone stylesheet comments. Preserve text,
 // preformatted markup, JavaScript and image bytes as authored.
 if(name==="index.html")contents=contents.split(/(<(?:pre|textarea|script|style)\b[^>]*>[\s\S]*?<\/(?:pre|textarea|script|style)>)/gi)
  .map((part,i)=>i%2?part:part.replace(/^[ \t]+(?=<)/gm,"")).join("");
 if(name==="style.css")contents=contents.replace(/^[ \t]*\/\*[^\r\n]*\*\/[ \t]*\r?\n/gm,"");
 map["/"+name]=internal&&name==="index.html"?contents.replace("STAGING BUILD · SECURE PO","INTERNAL · SECURE PO"):contents;
}
if(Object.keys(map).length!==allowed.length)throw Error("Embedded asset inventory mismatch");
const encoded=JSON.stringify(map);
console.log(`PO UI assets: ${encoded.length.toLocaleString("en-GB")} / 480,000 characters`);
if(encoded.length>480000)throw Error(`Public assets exceed Worker embedding limit (${encoded.length} > 480000); inspect asset sizes before changing the limit.`);
fs.writeFileSync(output ? path.resolve(output) : fileURLToPath(new URL("../static-embedded.mjs",import.meta.url)),"// Generated from PUBLIC UI only; no private master data.\nexport const EMBEDDED_ASSETS="+encoded+";\nEMBEDDED_ASSETS[\"/\"]=EMBEDDED_ASSETS[\"/index.html\"];\n",{mode:0o600});
if(!output)fs.writeFileSync(fileURLToPath(new URL("../planning-embedded.mjs",import.meta.url)),"// Public planning assets only.\nexport const PLANNING_ASSETS="+planningEncoded+";\n",{mode:0o600});
const admin=["price-import.mjs","products.css","email-config-ui.mjs","products-ui.mjs","cclg-engine.mjs","cclg-rules.mjs","cclg-ui.mjs","planning-report.mjs","drinks-package-rules.mjs","client-drinks.html","client-drinks.mjs"];
if(!output)fs.writeFileSync(fileURLToPath(new URL("../email-assets-embedded.mjs",import.meta.url)),"// Public auxiliary modules (Admin, CCLG, client drinks pages and package rules).\nexport const ADMIN_MODULE_ASSETS="+JSON.stringify(Object.fromEntries(admin.map(name=>["/"+name,fs.readFileSync(path.join(root,name),"utf8")])) )+";\n",{mode:0o600});
console.log("Embedded "+allowed.length+" public UI files in Worker bundle; no data-master files included.");
