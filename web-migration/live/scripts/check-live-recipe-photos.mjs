// Compare the live recipe master against the packaged images without making changes.
import {renderCatalog} from "../catalog.mjs";
const {CLOUDFLARE_ACCOUNT_ID:account,D1_DATABASE_ID:db,CLOUDFLARE_API_TOKEN:token}=process.env;
if(!/^[a-f\d]{32}$/i.test(account||"")||!/^[a-f\d-]{36}$/i.test(db||"")||!token)throw Error("D1 credentials are unavailable");
const url="https://api.cloudflare.com/client/v4/accounts/"+account+"/d1/database/"+db+"/query";
const resp=await fetch(url,{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({sql:"SELECT dataset,payload FROM po_master_snapshots WHERE dataset IN ('recipe','ingredients','po_recipe_images')"}),signal:AbortSignal.timeout(20000)});
if(!resp.ok)throw Error("Could not verify the live Recipe Book master");
const result=await resp.json();
if(!result.success||!result.result?.[0]?.success)throw Error("Could not verify the live Recipe Book master");
const rows=Object.fromEntries(result.result[0].results.map(row=>[row.dataset,JSON.parse(row.payload)]));
if(!rows.recipe||!rows.ingredients)throw Error("Live recipe data not found");
const actual=renderCatalog("recipes",rows.recipe,"Bartenders",rows.ingredients,rows.po_recipe_images||[]).items;
const img=actual.filter(recipe=>recipe.photo),missing=actual.filter(recipe=>!recipe.photo);
console.log("Live Recipe Book coverage: "+img.length+" of "+actual.length+" recipes with an image.");
if(missing.length)console.log("No image after applying saved preferences: "+missing.map(x=>x.name).join(" | "));
