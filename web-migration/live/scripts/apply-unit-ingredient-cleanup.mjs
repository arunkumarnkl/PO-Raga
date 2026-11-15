// One targeted D1 update. No master replacement, no changes to existing orders.
import {updateUnitIngredientCategories} from "../unit-ingredient-cleanup.mjs";
const {CLOUDFLARE_ACCOUNT_ID:account,D1_DATABASE_ID:db,CLOUDFLARE_API_TOKEN:token}=process.env;
if(!/^[a-f\d]{32}$/i.test(account||"")||!/^[a-f\d-]{36}$/i.test(db||"")||!token)throw Error("D1 credentials are unavailable");
const url="https://api.cloudflare.com/client/v4/accounts/"+account+"/d1/database/"+db+"/query";
async function query(sql,params=[]){
 const res=await fetch(url,{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({sql,params}),signal:AbortSignal.timeout(20000)});
 if(!res.ok)throw Error("D1 cleanup query failed (HTTP "+res.status+")");
 const data=await res.json(),result=data.result?.[0];
 if(!data.success||!result?.success)throw Error("D1 cleanup query failed");
 return result;
}
async function current(){
 const result=await query("SELECT payload,revision FROM po_master_snapshots WHERE dataset='ingredients'");
 if(result.results.length!==1)throw Error("Live ingredient master not found");
 return result.results[0];
}
const prior=await query("SELECT 1 AS done FROM po_master_audit WHERE dataset='ingredients' AND operation='publish:category_cleanup' AND record_key='unit-garnish-cleanup' LIMIT 1");
if(prior.results.length){console.log("Unit garnish cleanup was already applied.");process.exit(0);}
for(let attempt=0;attempt<3;attempt++){
 const {payload,revision}=await current(),{rows,changed}=updateUnitIngredientCategories(JSON.parse(payload));
 if(!changed.length){console.log("No matching legacy Unit ingredients remain to update.");break;}
 const result=await query("UPDATE po_master_snapshots SET payload=?,revision=revision+1,imported_at=CURRENT_TIMESTAMP WHERE dataset='ingredients' AND revision=?",[JSON.stringify(rows),revision]);
 if(!result.meta?.changes){if(attempt===2)throw Error("Ingredient master changed concurrently; no edits applied");continue;}
 await query("INSERT INTO po_master_audit(audit_id,dataset,operation,record_key,actor_id,before_json,after_json,revision,changed_at) VALUES (?,'ingredients','publish:category_cleanup','unit-garnish-cleanup','system:unit-ingredient-cleanup',?,?,?,?)",
  [crypto.randomUUID(),JSON.stringify(changed.map(x=>({id:x.id,category:"Garnish"}))),JSON.stringify(changed),revision+1,Math.floor(Date.now()/1000)]);
 const verified=JSON.parse((await current()).payload);
 const h=verified[0],id=h.indexOf("id"),category=h.indexOf("category"),source=h.indexOf("Source");
 for(const row of changed){
  const updated=verified.find(r=>String(r[id]).replace(/\.0+$/,"")===row.id);
  if(!updated||updated[category]!==row.category||String(updated[source]).trim().toLowerCase()!=="unit")throw Error("Unit ingredient readback did not match");
 }
 console.log("Verified "+changed.length+" live Unit ingredient category changes: "+changed.map(x=>x.id+" "+x.item+" → "+x.category).join("; "));
 break;
}
