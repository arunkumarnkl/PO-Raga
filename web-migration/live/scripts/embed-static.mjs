import {compactFields} from "../compact-fields.mjs";
// Build a static public-only source map into the Worker script to avoid stale edge asset manifests.
// Does not read/commit database files, secrets or user records.
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {transformSync} from "esbuild";
import {partitionPlanningAssets} from "./planning-asset-budget.mjs";
const root=fileURLToPath(new URL("../public/",import.meta.url));
const allowed=["index.html","app.mjs","admin-ui.mjs","hybrid-ui.mjs","po-ui.mjs","permissions.mjs","style.css",...["negroni","rob-roy","white-russian","espresso"].map(name=>"recipe-photos/"+name+".jpg")];
const planning=["planning.html","planning-redirect.mjs","planning.css","planning.mjs","planning-engine.mjs","planning-method.mjs","planning-import.mjs"];
// Optimise generated assets only; retain authored sources and legal comments.
function compact(name,source){
 if(!/\.(mjs|css)$/.test(name))return source;
 const result=transformSync(source,{loader:name.endsWith(".css")?"css":"js",minifyWhitespace:true,minifyIdentifiers:["admin-ui.mjs","po-ui.mjs","permissions.mjs","app.mjs"].includes(name),legalComments:"inline",target:"esnext"}).code;
 return JSON.stringify(result).length<JSON.stringify(source).length?result:source;
}
const {coreEncoded,workspaceEncoded,sizes,budgets}=partitionPlanningAssets(Object.fromEntries(planning.map(name=>["/"+name,fs.readFileSync(path.join(root,name),"utf8")])));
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
 contents=compact(name,contents);
 map["/"+name]=internal&&name==="index.html"?contents.replace("STAGING BUILD · SECURE PO","INTERNAL · SECURE PO"):contents;
}
if(Object.keys(map).length!==allowed.length)throw Error("Embedded asset inventory mismatch");
const encoded=JSON.stringify(map);
// Source-map guard, not the Cloudflare compressed Worker deployment limit.
// PR #113 consolidated correction merge measured 607184 encoded characters.
// Retain a finite source-map guard with modest headroom; this does not change
// the actual Cloudflare Worker deployment limit. Require a Wrangler dry-run.
const publicAssetBudget=620000;
console.log("Public asset budget: "+encoded.length+"/"+publicAssetBudget+" encoded characters.");
if(encoded.length>publicAssetBudget)throw Error("Public assets exceed Worker embedding limit ("+encoded.length+" / "+publicAssetBudget+" encoded characters)");
fs.writeFileSync(output ? path.resolve(output) : fileURLToPath(new URL("../static-embedded.mjs",import.meta.url)),"// Generated from PUBLIC UI only; no private master data.\nexport const EMBEDDED_ASSETS="+encoded+";\nEMBEDDED_ASSETS[\"/\"]=EMBEDDED_ASSETS[\"/index.html\"];\n",{mode:0o600});
if(!output)fs.writeFileSync(fileURLToPath(new URL("../planning-embedded.mjs",import.meta.url)),"// Public planning assets only.\nconst PLANNING_CORE="+coreEncoded+";\nconst PLANNING_WORKSPACE="+workspaceEncoded+";\nexport const PLANNING_ASSETS={...PLANNING_CORE,...PLANNING_WORKSPACE};\n",{mode:0o600});
const admin=["customer-crm.mjs","followup-calendar.mjs","wine-list-ui.mjs","beer-keg-menu-ui.mjs","raga-hub.mjs","raga-hub.css","table-layouts.mjs","crm-import.mjs","view-density.mjs","event-search.mjs","v7.mjs","v7.css","combined-floor-ui.mjs","planning-inline-ui.mjs","compact-planning.css","pricing-library.mjs","sales-hub.mjs","sales-hub.css","lux-menu.mjs","lux-menu.css","library-ui.mjs","introductions-ui.mjs","team-login-ui.mjs","finance-operational-ui.mjs","event-beverages.mjs","session-service.mjs","session-course-plan.mjs","rich-instructions.mjs","event-arrangements.mjs","communication-preferences.mjs","whatsapp-contact.mjs","supplier-record-groups.mjs","unit-prep-legacy-ui.mjs","mise-en-place-ui.mjs","van-schedule-ui.mjs","venue-profile-ui.mjs","venue-code-suggestion.mjs","staff-profile-ui.mjs","event-folder-view.mjs","event-folder.css","save-notice.mjs","document-navigator.mjs","guided-event-input.mjs","cclg-variant-selection.mjs","calculation-guide.mjs","multi-session-floor-batches.mjs","event-document-print.css","event-sheet-reference.css","food-card-print.css","document-export.mjs","kitchen-requirements-ui.mjs","supplier-catalogue-import.mjs","supplier-catalogue-ui.mjs","petty-cash-ui.mjs","department-staffing-ui.mjs","user-restrictions-ui.mjs","permission-modules.mjs","appearance-preferences.mjs","price-import.mjs","products.css","email-config-ui.mjs","products-ui.mjs","cclg-engine.mjs","cclg-rules.mjs","cclg-cost-quote-ui.mjs","cclg-supplier-quote.mjs","cclg-ui.mjs","planning-report.mjs","staffing-summary.mjs","alcohol-staff-logistics.mjs","alcohol-logistics-ui.mjs","drinks-package-master.mjs","drinks-package-ui.mjs","operations-theme.css","po-wizard.css","operations-dashboard.mjs","operations-menu-archive.mjs","menu-linked-library.mjs","event-supplier-print.mjs","menu-basic-workspace.mjs","menu-event-summary.mjs","drinks-reconciliation.mjs","admin-menu-ui.mjs","operations-workspaces.mjs","task-overview-summary.mjs","menu-designer-review.mjs","menu-renderer-preview-package.mjs","menu-renderer-direct.mjs","menu-staging-origin.mjs","menu-saved-draft.mjs","operations-workspaces.css","event-sheet-templates.mjs","event-seating.mjs","event-seating-ui.mjs","run-sheet-model.mjs","warehouse-guidance.mjs","yellow-zone.mjs","yellow-ui.mjs","food-recipe-ui.mjs","portfolio-ui.mjs","admin-additional-records-ui.mjs"];
if(!output)fs.writeFileSync(fileURLToPath(new URL("../email-assets-embedded.mjs",import.meta.url)),"// Public Admin modules.\nexport const ADMIN_MODULE_ASSETS="+JSON.stringify(Object.fromEntries(admin.map(name=>["/"+name,fs.readFileSync(path.join(root,name),"utf8")+(name==="po-wizard.css"?compactFields:"")])) )+";\n",{mode:0o600});
console.log("Planning asset budget: core "+sizes.core+"/"+budgets.core+"; workspace "+sizes.workspace+"/"+budgets.workspace+"; combined "+sizes.total+"/"+budgets.total+".");
console.log("Embedded "+allowed.length+" public UI files in Worker bundle; no data-master files included.");
