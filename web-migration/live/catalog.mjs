const RECIPES = "recipe";
export const IMPORTABLE_DATASETS=Object.freeze([
 "ingredients","recipe","po_rules","po_settings","po_alcohol_matrix",
 "po_supplier_prices","vendor_data","venue","contacts",
 "po_recipe_images","po_recipe_notes"
]);
const safeRecipe=arr=>{
 if(!Array.isArray(arr)||arr.length<3)return [];
 const cols=arr[0].slice(2).map(x=>String(x??"").trim()),names=arr[1]||[];
 return arr.slice(2).filter(x=>Array.isArray(x)&&String(x[1]??"").trim()).map(row=>({
   category:String(row[0]??"Uncategorised"),
   name:String(row[1]),
   ingredients:row.slice(2).flatMap((qty,index)=>{
     const q=Number(qty||0),id=cols[index];
     return Number.isFinite(q)&&q>0&&id ? [{id,qty:q,name:String(names[index+2]??"")}] : [];
   })
 }));
};
export function renderCatalog(dataset,rows,role){
 if(dataset==="recipes"){
  const recipes=safeRecipe(rows);
  return {dataset:"recipes",items:recipes,count:recipes.length};
 }
 if(role==="Bartenders")return null;
 if(dataset==="ingredients"){
  const headers=rows[0]||[];
  return {dataset:"ingredients",items:rows.slice(1).filter(Array.isArray).map(row=>Object.fromEntries(headers.map((h,i)=>[String(h),row[i]??""]))).filter(row=>String(row.item||"").trim()),count:Math.max(0,rows.length-1)};
 }
 if(role!=="Admin")return null;
 return {dataset,headers:rows[0]||[],rows:rows.slice(1),count:Math.max(0,rows.length-1)};
}
export async function getCatalog(request,env,session){
 const name=new URL(request.url).pathname.slice("/api/catalog/".length);
 const dataset=name==="recipes"?RECIPES:name;
 if(!IMPORTABLE_DATASETS.includes(dataset))return new Response('{"ok":false,"error":"CATALOG_NOT_FOUND"}',{status:404,headers:{"Content-Type":"application/json","Cache-Control":"no-store"}});
 if(!session||session.must_reset)return new Response('{"ok":false,"error":"LOGIN_REQUIRED"}',{status:401,headers:{"Content-Type":"application/json","Cache-Control":"no-store"}});
 if(session.role==="Bartenders"&&dataset!=="recipe")return new Response('{"ok":false,"error":"ROLE_FORBIDDEN"}',{status:403,headers:{"Content-Type":"application/json","Cache-Control":"no-store"}});
 if(session.role==="Standard user"&&!["recipe","ingredients"].includes(dataset))return new Response('{"ok":false,"error":"ROLE_FORBIDDEN"}',{status:403,headers:{"Content-Type":"application/json","Cache-Control":"no-store"}});
 const record=await env.DB.prepare("SELECT payload,imported_at,row_count FROM po_master_snapshots WHERE dataset=?").bind(dataset).first();
 if(!record)return new Response('{"ok":false,"error":"CATALOG_NOT_IMPORTED"}',{status:503,headers:{"Content-Type":"application/json","Cache-Control":"no-store"}});
 const doc=renderCatalog(name,JSON.parse(record.payload),session.role);
 if(!doc)return new Response('{"ok":false,"error":"ROLE_FORBIDDEN"}',{status:403,headers:{"Content-Type":"application/json","Cache-Control":"no-store"}});
 return new Response(JSON.stringify({ok:true,...doc,importedAt:record.imported_at}),{status:200,headers:{"Content-Type":"application/json","Cache-Control":"no-store, private","X-Content-Type-Options":"nosniff","X-Frame-Options":"DENY"}});
}
