// Only allowlisted, explicitly edited PO master datasets are published. Never query orders or users.
import fs from "node:fs/promises";
import {fileURLToPath} from "node:url";
import path from "node:path";
import {validateVenueIdentities} from "./validate-venue-identities.mjs";
const datasets=new Set(["ingredients","recipe","po_rules","po_settings","po_alcohol_matrix","po_supplier_prices","vendor_data","venue","contacts","po_recipe_notes","po_recipe_images","po_ui_titles","po_hybrid_guides"]);
const {CLOUDFLARE_ACCOUNT_ID:account,D1_DATABASE_ID:db,CLOUDFLARE_API_TOKEN:token}=process.env;
if(!/^[a-f\d]{32}$/i.test(account||"")||!/^[a-f\d-]{36}$/i.test(db||"")||!token)throw Error("PO publishing credentials are unavailable");
const url="https://api.cloudflare.com/client/v4/accounts/"+account+"/d1/database/"+db+"/query";
async function query(sql,params=[]){
 const res=await fetch(url,{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({sql,params}),signal:AbortSignal.timeout(20000)});
 if(!res.ok)throw Error("D1 master publishing query failed (HTTP "+res.status+")");
 const data=await res.json();
 if(!data.success||!data.result?.[0]?.success)throw Error("D1 master publishing query failed");
 return data.result[0].results;
}
const folder=fileURLToPath(new URL("../../../database/",import.meta.url));
const pending=await query("SELECT DISTINCT dataset FROM po_master_audit WHERE operation LIKE 'publish:%' ORDER BY dataset");
let processed=0;
for(const {dataset} of pending){
 if(!datasets.has(dataset))throw Error("Unexpected master dataset");
 let rows;
 if(dataset==="po_hybrid_guides"){
  const keys=["ingredient_id","meal","method","rate","fixed_units","bands_json","active","revision"];
  const guides=await query("SELECT "+keys.join(",")+" FROM po_hybrid_guides ORDER BY meal,ingredient_id");
  rows=[keys,...guides.map(guide=>keys.map(key=>guide[key]))];
 }else{
  const result=await query("SELECT payload FROM po_master_snapshots WHERE dataset = ?",[dataset]);
  rows=JSON.parse(result[0]?.payload||"null");
 }
 if(!Array.isArray(rows)||!Array.isArray(rows[0])||!rows.every(Array.isArray))throw Error("Invalid PO master snapshot");
 if(dataset==="venue")validateVenueIdentities(rows);
 const file=path.join(folder,dataset+".json");
 let old={};try{old=JSON.parse(await fs.readFile(file,"utf8"));}catch(e){if(e.code!=="ENOENT")throw e;}
 if(JSON.stringify(old.rows)!==JSON.stringify(rows))await fs.writeFile(file,JSON.stringify({...old,rows})+"\n");
 processed++;
}
console.log("Checked "+processed+" edited PO master dataset(s). No row contents logged.");
