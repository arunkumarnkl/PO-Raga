// Build a small, revision-checked D1 statement from the current product master.
import fs from "node:fs";
import {addMissingWarehouseItems,productSKU} from "../warehouse-items.mjs";
const [source,target]=process.argv.slice(2);
const result=JSON.parse(fs.readFileSync(source,"utf8"))[0].results[0];
if(!result)throw Error("Product master missing");
const original=JSON.parse(result.payload),header=[...original[0]];
const revision=Number(result.revision);
if(!Number.isSafeInteger(revision))throw Error("Invalid product revision");
const {added}=addMissingWarehouseItems(original,JSON.parse(result.matches||"{}"));
const equipment=new Set(["Thali","Katori","White bowls","Coloured bowls"]);
const additions=added.filter(x=>equipment.has(x.item));
if(!header.includes("sku"))header.push("sku");
const at=key=>header.indexOf(key),quote=v=>"'"+String(v).replaceAll("'","''")+"'";
const skuFor=row=>productSKU(row[at("category")],row[at("id")]);
if(!additions.length&&original[0].includes("sku")&&original.slice(1).every(row=>row[at("sku")]===skuFor(row))){
 fs.writeFileSync(target,"");process.exit(0);
}
const categoryPrefixes=new Map(original.slice(1).map(row=>[String(row[at("category")]??""),skuFor(row).replace(/-\d+$/,"")]));
const catExpr="COALESCE(json_extract(r.value,'$["+at("category")+"]'),'')";
const skuExpr="(CASE "+catExpr+" "+[...categoryPrefixes].map(([cat,prefix])=>"WHEN "+quote(cat)+" THEN "+quote(prefix)).join(" ")+" ELSE 'PRODUCT' END) || '-' || printf('%04d', CAST(json_extract(r.value,'$["+at("id")+"]') AS INTEGER))";
const rowExpr="(SELECT json_group_array(CASE WHEN h.key="+at("sku")+" THEN "+skuExpr+" ELSE COALESCE(json_extract(r.value,'$['||h.key||']'),'') END) FROM json_each("+quote(JSON.stringify(header))+") h)";
const changed="(SELECT json_group_array(json(newRow)) FROM (SELECT CASE WHEN r.key=0 THEN "+quote(JSON.stringify(header))+" ELSE "+rowExpr+" END newRow FROM json_each(payload) r ORDER BY r.key))";
const values=additions.map(product=>{product.sku=productSKU(product.category,product.id);return header.map(k=>product[k]??"");});
const sqlValue=values.reduce((acc,row)=>"json_insert("+acc+",'$[#]',json("+quote(JSON.stringify(row))+"))",changed);
fs.writeFileSync(target,"UPDATE po_master_snapshots SET payload="+sqlValue+", row_count=row_count+"+values.length+", revision=revision+1, imported_at=CURRENT_TIMESTAMP WHERE dataset='ingredients' AND revision="+revision+";\n");
