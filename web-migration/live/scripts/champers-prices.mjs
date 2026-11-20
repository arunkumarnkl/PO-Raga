// One audited migration. Later manual price changes remain authoritative.
import {spawnSync} from "node:child_process";
import {mkdtempSync,writeFileSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {records,displayCategory,packFactor} from "../po-engine.mjs";
const stamp="champers-drink-prices-v1";
const trim=x=>String(x??"").trim();
export function consolidate(ingredients,prices,vendors){
 const champers=records(vendors).filter(v=>trim(v.vendor_name).toLowerCase()==="champers");
 if(champers.length!==1)throw Error("A unique Champers supplier profile is required.");
 const vendorId=String(champers[0].id),ih=ingredients[0],ph=[...prices[0]];
 if(!ph.includes("vendor_id"))ph.push("vendor_id");
 const productRows=ingredients.slice(1).map(r=>[...r]);
 const drinks=new Map(),highest=new Map(),others=[];
 const remember=(id,price,basis,pack)=>{
  const amount=Number(price);
  if(!(amount>0)||!Number.isFinite(amount))return;
  if(!["single","pack"].includes(trim(basis||"Pack").toLowerCase())||!(pack>0))throw Error("Check the units of a priced drink.");
  const single=trim(basis).toLowerCase()==="single"?amount:amount/pack;
  highest.set(id,Math.max(highest.get(id)||0,single));
 };
 for(const row of productRows){
  const m=Object.fromEntries(ih.map((k,i)=>[k,row[i]]));
  if(["Garnish","Glassware","Others","Unit List"].includes(displayCategory(m))&&!/^(coffee|tea|cream)$/i.test(m.category))continue;
  const id=String(Number(m.id));
  drinks.set(id,{row,m});remember(id,m.unit_price,m.price_basis,packFactor(m));
 }
 for(const row of prices.slice(1)){
  const p=Object.fromEntries(ph.map((k,i)=>[k,row[i]])),id=String(Number(p.ingredient_id)),drink=drinks.get(id);
  if(!drink){others.push(row);continue;}
  remember(id,p.net_price,p.price_basis,packFactor(drink.m,p.Source==="Champers"?"Supplier":p.Source));
  if(!(Number(p.net_price)>0))others.push(row);
 }
 const updated=new Date().toISOString();
 const retained=others.filter(row=>!highest.has(String(Number(row[ph.indexOf("ingredient_id")]))));
 for(const [id,rate] of highest){
  const {row}=drinks.get(id);
  row[ih.indexOf("unit_price")]=rate;row[ih.indexOf("price_basis")]="Single";
  const record={Source:"Champers",ingredient_id:id,net_price:rate,price_basis:"Single",updated_at:updated,vendor_id:vendorId};
  retained.push(ph.map(k=>record[k]??""));
 }
 return {ingredients:[ih,...productRows],prices:[ph,...retained],count:highest.size,vendorId};
}
function run(){
 const dir=mkdtempSync(join(tmpdir(),"po-prices-")),quote=s=>"'"+String(s).replaceAll("'","''")+"'";
 const db=(...args)=>{
  const r=spawnSync("../node_modules/.bin/wrangler",["d1","execute","DB","--remote","--config","wrangler.live.toml","--json",...args],{encoding:"utf8",maxBuffer:12e6});
  if(r.status!==0)throw Error("Champers migration D1 command failed: "+r.stderr.slice(-300));
  return args.includes("--file")?null:JSON.parse(r.stdout);
 };
 const done=()=>db("--command","SELECT json_extract(after_json,'$.products') AS products FROM po_master_audit WHERE audit_id='"+stamp+"'")[0].results[0];
 try{
  for(let attempt=0;attempt<3;attempt++){
   const prior=done();if(prior){console.log("Verified completed Champers migration for "+prior.products+" priced drinks.");return;}
   const rows=db("--command","SELECT dataset,payload,revision FROM po_master_snapshots WHERE dataset IN ('vendor_data','ingredients','po_supplier_prices')")[0].results;
   const docs=Object.fromEntries(rows.map(r=>[r.dataset,r]));
   const result=consolidate(...["ingredients","po_supplier_prices","vendor_data"].map(k=>JSON.parse(docs[k].payload)));
   const guard=rows.map(r=>"(SELECT revision FROM po_master_snapshots WHERE dataset="+quote(r.dataset)+")="+Number(r.revision)).join(" AND ");
   // Keep statements below D1's SQL length limit. Build payloads in temp staging rows
   // in the same transactional D1 import, then update both masters under one guard.
   const token=crypto.randomUUID();
   const sql=["CREATE TABLE IF NOT EXISTS po_champers_migration_stage (dataset TEXT PRIMARY KEY,payload TEXT NOT NULL);","DELETE FROM po_champers_migration_stage;"];
   for(const [dataset,matrix] of [["ingredients",result.ingredients],["po_supplier_prices",result.prices]]){
    sql.push("INSERT INTO po_champers_migration_stage VALUES ("+quote(dataset)+",'[]');");
    for(let i=0;i<matrix.length;i+=30){
     let expr="payload";for(const r of matrix.slice(i,i+30))expr="json_insert("+expr+",'$[#]',json("+quote(JSON.stringify(r))+"))";
     sql.push("UPDATE po_champers_migration_stage SET payload="+expr+" WHERE dataset="+quote(dataset)+";");
    }
   }
   sql.push("INSERT OR IGNORE INTO po_master_audit(audit_id,dataset,operation,record_key,actor_id,before_json,after_json,revision,changed_at) SELECT '"+stamp+"','po_supplier_prices','publish:migration','Champers','system','{}',"+quote(JSON.stringify({products:result.count,vendorId:result.vendorId,token})) +","+Number(docs.po_supplier_prices.revision+1)+",unixepoch() WHERE "+guard+";");
   sql.push("UPDATE po_master_snapshots AS m SET payload=s.payload,row_count=json_array_length(s.payload)-1,revision=m.revision+1,imported_at=CURRENT_TIMESTAMP FROM po_champers_migration_stage AS s WHERE m.dataset=s.dataset AND EXISTS(SELECT 1 FROM po_master_audit WHERE audit_id='"+stamp+"' AND json_extract(after_json,'$.token')="+quote(token)+");");
   sql.push("DROP TABLE po_champers_migration_stage;");
   const f=join(dir,"prices.sql");writeFileSync(f,sql.join("\n"));db("--file",f);
   if(done()){console.log(result.count+" drinks mapped to the Champers profile.");return;}
  }
  throw Error("Master data changed during price migration.");
 }finally{rmSync(dir,{recursive:true,force:true});}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)run();
