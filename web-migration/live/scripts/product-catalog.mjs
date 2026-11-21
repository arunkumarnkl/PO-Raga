// Build a small, revision-checked D1 statement from the current product master.
import fs from "node:fs";
import {addMissingWarehouseItems,numberProductRows} from "../warehouse-items.mjs";
const [source,target]=process.argv.slice(2);
const result=JSON.parse(fs.readFileSync(source,"utf8"))[0].results[0];
if(!result)throw Error("Product master missing");
const original=JSON.parse(result.payload),header=[...original[0]];
const revision=Number(result.revision);
if(!Number.isSafeInteger(revision))throw Error("Invalid product revision");
const {added}=addMissingWarehouseItems(original,JSON.parse(result.matches||"{}"));
const equipment=new Set(["Thali","Katori","White bowls","Coloured bowls","Chivari Chairs"]);
const additions=added.filter(x=>equipment.has(x.item));
if(!header.includes("sku"))header.push("sku");
const at=key=>header.indexOf(key),quote=v=>"'"+String(v).replaceAll("'","''")+"'";
const updated=original.slice(1).map(row=>[...row]);
const values=additions.map(product=>header.map(k=>product[k]??""));
numberProductRows(header,[...updated,...values]);
const codes=updated.map(row=>row[at("sku")]);
if(!values.length&&original[0].includes("sku")&&original.slice(1).every((r,i)=>String(r[at("sku")])===String(codes[i]))){
 fs.writeFileSync(target,"");process.exit(0);
}
const skuExpr="json_extract("+quote(JSON.stringify(codes))+",'$['||(r.key-1)||']')";
const rowExpr="(SELECT json_group_array(CASE WHEN h.key="+at("sku")+" THEN "+skuExpr+" ELSE COALESCE(json_extract(r.value,'$['||h.key||']'),'') END) FROM json_each("+quote(JSON.stringify(header))+") h)";
const changed="(SELECT json_group_array(json(newRow)) FROM (SELECT CASE WHEN r.key=0 THEN "+quote(JSON.stringify(header))+" ELSE "+rowExpr+" END newRow FROM json_each(payload) r ORDER BY r.key))";
const sqlValue=values.reduce((acc,row)=>"json_insert("+acc+",'$[#]',json("+quote(JSON.stringify(row))+"))",changed);
fs.writeFileSync(target,"UPDATE po_master_snapshots SET payload="+sqlValue+", row_count=row_count+"+values.length+", revision=revision+1, imported_at=CURRENT_TIMESTAMP WHERE dataset='ingredients' AND revision="+revision+";\n");
