import "./public/planning-engine.mjs";
import {items as cclgItems} from "./public/cclg-rules.mjs";
import {records} from "./po-engine.mjs";
import {isUnitEquipmentProduct} from "./warehouse-items.mjs";
const E=globalThis.WeeklyPlanning;
export const EXTRA_TARGETS=["Staffing","Drinks","CCLG","Linen","Furniture","Ice","Warehouse","Finance only"];
export async function financeExtraCatalog(db){
 const [product,blue,kitchen]=await Promise.all([
  db.prepare("SELECT payload FROM po_master_snapshots WHERE dataset='ingredients'").first(),
  db.prepare("SELECT item_id AS id,item_name AS name,department,unit FROM ops_blue_accessories WHERE active=1").all(),
  db.prepare("SELECT item_id AS id,item_name AS name,zone,department,unit FROM ops_kitchen_items WHERE active=1 AND item_id NOT IN (SELECT source_kitchen_item_id FROM ops_blue_accessories WHERE source_kitchen_item_id IS NOT NULL)").all()
 ]);
 const roles=E.STAFF.map(role=>({key:"staff:"+role,target:"Staffing",group:"Staff roles",name:role,unit:"Staff"}));
 const equipment=Object.entries(cclgItems).map(([id,[category,name]])=>({key:"cclg:"+id,target:["Linen","Furniture","Ice"].includes(category)?category:category==="Warehouse"?"Warehouse":"CCLG",group:category,name,unit:category==="Ice"?"Bag":"Each"}));
 const products=records(JSON.parse(product?.payload||"[]")).filter(r=>r.id!=null&&r.item).filter(r=>!isUnitEquipmentProduct(r)&&!/garnish/i.test(String(r.category||""))).filter(r=>/water|juice|soft|mixer|wine|champagne|prosecco|beer|whisky|vodka|rum|gin|cognac|tequila|brandy|liqueur|appretif|puree|syrup/i.test(String(r.category||""))).map(r=>({key:"product:"+r.id,target:"Drinks",group:String(r.category||"Drinks"),name:String(r.item),unit:"Master order unit"}));
 const warehouse=[...(blue.results||[]).map(r=>({...r,zone:"BLUE"})),...(kitchen.results||[])].map(r=>({key:"warehouse:"+r.zone+":"+r.id,target:"Warehouse",group:r.zone+" · "+r.department,name:r.name,unit:r.unit}));
 return [...roles,...equipment,...products,...warehouse];
}
export function resolveExtraLink(raw,catalog){
 if(raw===undefined||raw===null||raw==="")return null;
 if(typeof raw!=="string"||raw.length>180)throw Error("INVALID_EXTRA_ITEM");
 const found=catalog.find(x=>x.key===raw);
 if(!found)throw Error("EXTRA_ITEM_NOT_AVAILABLE");
 return {key:found.key,target:found.target,name:found.name,unit:found.unit};
}
export function projectExtraDemand(rows){
 const seen=new Set(),out=[];
 for(const r of rows){
  if(!r.operational_key||!EXTRA_TARGETS.includes(r.operational_target)||r.operational_target==="Finance only"||r.client_status==="Rejected"||seen.has(r.id))continue;
  if(!Number.isSafeInteger(r.quantity)||r.quantity<=0)continue;
  seen.add(r.id);
  out.push({extraId:r.id,target:r.operational_target,key:r.operational_key,name:r.description,quantity:r.quantity,units:r.units,status:r.client_status==="Accepted"?"Confirmed":"Provisional",revision:r.revision});
 }
 return out;
}
