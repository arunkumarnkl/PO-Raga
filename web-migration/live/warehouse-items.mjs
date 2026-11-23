// Only distinct products identifiable on the supplied Blue Zone packing sheet.
export const WAREHOUSE_ADDITIONS=[
 {item:"Coke 1.5 L",category:"SoftDrinks Plastic Big",size:1500,unit:"ml",pack:6},
 {item:"Coke Zero 1.5 L",category:"SoftDrinks Plastic Big",size:1500,unit:"ml",pack:6},
 {item:"Lemonade 2 L",category:"SoftDrinks Plastic Big",size:2000,unit:"ml",pack:6},
 {item:"Fanta Orange 2 L",category:"SoftDrinks Plastic Big",size:2000,unit:"ml",pack:6},
 {item:"Elderflower cordial",category:"Syrup",size:1,unit:"Bottle",pack:1},
 ...["Thali","Steel Thali","Compartment Thali","EPNS Thali","Copper Thali","Katori","Ramekins","Bowls","White bowls","Coloured bowls","Cocktail glasses","Mocktail glasses","Water jugs","Trays","Trolleys","Table numbers","Tea / coffee flasks","Hot water urn"].map(item=>({item,category:item.includes("glasses")?"Glasses":"Unit List",size:1,unit:"Each",pack:1})),
 {item:"Chivari Chairs",category:"Furniture",size:1,unit:"Each",pack:1,source:"Supplier"}
];
const clean=s=>String(s??"").toLowerCase().replace(/(\d+(?:[.,]\d+)?)\s*(?:millilitres?|ml|litres?|litr|lit|l)\b/g,(piece,amount)=>{
 const n=Number(amount.replace(",","."));
 return (/ml\b|millilitres?\b/.test(piece)?n:n*1000)+"ml";
}).replace(/\b(?:case of|pack of)\s*\d+\b/g,"").replace(/coca[ -]?cola/g,"coke").replace(/\bstainless steel\b/g,"steel").replace(/\bchiavari\b/g,"chivari").replace(/\bthalis\b/g,"thali").replace(/\bkatoris\b/g,"katori").replace(/\bcolou?r(?:ed)?\s+bowls?\b/g,"coloured bowls").replace(/\bwhite bowl\b/g,"white bowls").replace(/\b(?:remikens|ramekin)\b/g,"ramekins").replace(/\b(?:trolley|trolly)\b/g,"trolleys").replace(/[^a-z0-9]/g,"");
export const warehouseRef=item=>clean(item);
export const PRODUCT_LOCATION_FIELD="available_locations";
export const UNIT_INVENTORY_FIELD="unit_inventory_qty";
// Inventory is optional and always entered as individual pieces. An explicit 0
// means none available; a blank means no inventory tracking or shortage alert.
export function isUnitEquipmentProduct(product){
 const category=String(product?.category??"").toLowerCase(),name=String(product?.item??"").toLowerCase();
 if(/(?:^|\b)(?:water|soft.?drink|juice|beer|wine|spirit|alcohol|syrup|pur[ée]e|garnish|mixer)(?:\b|$)/i.test(category))return false;
 return /unit list|accessor|equipment|glass|crockery|cutlery|tableware|serving ware|linen|furniture|utensil|warehouse item/i.test(category)||
  /thali|katori|ramekin|remiken|bowls?|glasses|plates?|cutlery|crockery|tubs?|trays?|jugs?|flasks?|urns?|trolleys|table numbers|chivari|chiavari|chairs?/i.test(name);
}
export function readUnitInventoryQty(raw){
 if(raw===""||raw===null||raw===undefined)return null;
 const str=String(raw);
 if(!/^(?:0|[1-9]\d*)$/.test(str))throw Error("INVALID_UNIT_INVENTORY");
 const count=Number(str);
 if(!Number.isSafeInteger(count)||count>1000000)throw Error("INVALID_UNIT_INVENTORY");
 return count;
}
export function unitInventoryCatalog(productRows){
 const result=Object.create(null);
 for(const p of rowsAsRecords(productRows)){
  if(!/^\d+$/.test(sku(p.id))||!isUnitEquipmentProduct(p))continue;
  let qty;try{qty=readUnitInventoryQty(p[UNIT_INVENTORY_FIELD]);}catch{continue;}
  if(qty!==null)result[sku(p.id)]={qty,name:String(p.item||""),pack:Math.max(1,Number(p["case size"])||1)};
 }
 return result;
}
export const warehouseSource=source=>source==="Unit"||source==="warehouse-alc";
export const validPOSource=source=>typeof source==="string"&&(/^(Unit|Supplier|Majestics|warehouse-alc|vendor:\d{1,24})$/.test(source));
export const namedVendorId=source=>/^vendor:\d{1,24}$/.test(source)?source.slice(7):"";
const stores=[{key:"warehouse",name:"Warehouse"},{key:"warehouse-alc",name:"Warehouse-ALC"}];
const sku=x=>String(x??"").trim().replace(/\.0+$/,"");
const normalized=x=>String(x??"").trim().toLowerCase().replace(/[^a-z0-9]/g,"");
const rowsAsRecords=rows=>(rows?.slice(1)||[]).filter(Array.isArray).map(row=>Object.fromEntries(rows[0].map((name,i)=>[name,row[i]])));
export function productLocationColumns(vendorRows){
 const vendors=new Map();
 for(const {id,vendor_name} of rowsAsRecords(vendorRows)){
  const key="vendor:"+sku(id),name=String(vendor_name??"").trim();
  if(!/^vendor:\d{1,24}$/.test(key)||!name||["ragasaanunit","warehouseunit","warehouse","warehousealc","supplier","suppliers"].includes(normalized(name)))continue;
  vendors.set(key,{key,name});
 }
 return [...stores,...[...vendors.values()].sort((a,b)=>a.name.localeCompare(b.name)||a.key.localeCompare(b.key))];
}
export function readProductLocations(value){
 if(value===""||value==null)return null;
 if(typeof value!=="string"||value.length>2000)throw Error("INVALID_PRODUCT_LOCATIONS");
 let choices;try{choices=JSON.parse(value);}catch{throw Error("INVALID_PRODUCT_LOCATIONS");}
 if(!Array.isArray(choices)||choices.length>120||new Set(choices).size!==choices.length||
  choices.some(x=>typeof x!=="string"||!(/^(warehouse|warehouse-alc|vendor:\d{1,24})$/.test(x))))throw Error("INVALID_PRODUCT_LOCATIONS");
 return choices;
}
export function checkProductLocations(value,vendorRows){
 const selected=readProductLocations(value);
 if(!selected)throw Error("INVALID_PRODUCT_LOCATIONS");
 const known=new Set(productLocationColumns(vendorRows).map(x=>x.key));
 if(selected.some(x=>!known.has(x)))throw Error("INVALID_PRODUCT_LOCATIONS");
 return JSON.stringify([...selected].sort());
}
const unitKey=x=>{const k=normalized(x);return ["each","ea","unit","item","single"].includes(k)?"each":["ml","millilitre","millilitres"].includes(k)?"ml":k;};
export function sameWarehouseSku(a,b){
 return !!warehouseRef(a.item)&&warehouseRef(a.item)===warehouseRef(b.item)&&
  Number(a["Bottle Size"])===Number(b["Bottle Size"])&&unitKey(a.unit)===unitKey(b.unit)&&Number(a["case size"])===Number(b["case size"]);
}
export function buildProductAvailability(ingredientRows,vendorRows,matches={},planningRevision=0){
 const columns=productLocationColumns(vendorRows),products=rowsAsRecords(ingredientRows).filter(x=>/^\d+$/.test(sku(x.id)));
 const productIds=new Set(products.map(x=>sku(x.id))),references=Object.create(null),unmatched=[];
 const named=new Map();
 for(const col of columns.slice(2)){
  const k=normalized(col.name);
  named.set(k,named.has(k)?null:col.key);
 }
 const officialMajestic=columns.slice(2).filter(c=>["majestic","majestics"].includes(normalized(c.name)));
 for(const item of WAREHOUSE_ADDITIONS){
  const ref={...item,key:warehouseRef(item.item)};
  const saved=matches[ref.key];
  const candidates=products.filter(product=>sameWarehouseSku(product,{...item,"Bottle Size":item.size,"case size":item.pack}));
  const id=saved?productIds.has(sku(saved))?sku(saved):"":candidates.length===1?sku(candidates[0].id):"";
  if(id)(references[id]||=[]).push(ref);else unmatched.push(ref);
 }
 const known=new Set(columns.map(x=>x.key)),availability=Object.create(null);
 for(const product of products){
  const id=sku(product.id),source=normalized(product.Source),locations=new Set();
  let explicit;try{explicit=readProductLocations(product[PRODUCT_LOCATION_FIELD]);}catch{/* Repair malformed historic data through the Products editor. */}
  if(explicit)for(const key of explicit){if(known.has(key))locations.add(key);}
  else{
   if(source==="majestics"&&officialMajestic.length===1)locations.add(officialMajestic[0].key);
   for(const label of String(product.stock_location??"").split(/[|;,]/)){
    const k=normalized(label);
    if(["warehouse","unit","ragasaanunit"].includes(k))locations.add("warehouse");
    else if(["warehousealc","warehousealcohol"].includes(k))locations.add("warehouse-alc");
    else if(named.get(k))locations.add(named.get(k));
   }
   if(references[id]||(source==="unit"||source==="warehouse")&&!locations.has("warehouse-alc"))locations.add("warehouse");
  }
  const champers=named.get("champers");
  if(!explicit&&source==="supplier"&&champers&&!locations.size&&/water|soft.?drink|juice|mixer|wine|beer|champagne|sparkling|prosecco|vodka|whisk|liqueur|tequila|brandy|cognac|syrup|puree|bourbon|^rum$|^gin$/i.test(product.category||""))locations.add(champers);
  const selected=[...locations];
  availability[id]={selected,needsSupplier:["supplier","majestics"].includes(source)&&!selected.some(x=>x.startsWith("vendor:"))};
 }
 return {columns,availability,references,unmatched,planningRevision,unitInventory:unitInventoryCatalog(ingredientRows)};
}
export function poLocations(ingredientRows,vendors,matches={}){
 const matrix=[["id","vendor_name"],...vendors.map(v=>[v.id,v.vendor_name])];
 const data=buildProductAvailability(ingredientRows,matrix,matches);
 const locations=data.columns.map(c=>({...c,source:c.key==="warehouse"?"Unit":c.key,
  ...(c.key==="warehouse"?{name:"Warehouse"}:{})}));
 const byKey=new Map(locations.map(l=>[l.key,l]));
 return Object.fromEntries(Object.entries(data.availability).map(([id,x])=>[id,x.selected.map(k=>byKey.get(k)).filter(Boolean)]));
}
export async function planningWarehouseMatches(db){
 try{
  const row=await db.prepare("SELECT payload FROM weekly_planning_state WHERE singleton=1").first();
  return row?JSON.parse(row.payload).warehouseMatches||{}:{};
 }catch(error){if(/no such table/i.test(error.message))return {};throw error;}
}
// A saved order is already a working document even if no print was recorded.
// Report both ends of each routing change so a removed supplier also gets a correction.
export function routingChanges(before,after,describe=source=>source){
 const grouped=rows=>{
  const map=new Map();
  for(const line of rows||[]){
   const id=String(line.id),group=map.get(id)||{name:line.ingredient||line.name||id,sources:new Map()};
   const source=line.source||"Unassigned",qty=Number(line.qty??line.quantity)*(line.qty==null?(line.packFactor||1):1);
   if(qty>0)group.sources.set(source,(group.sources.get(source)||0)+qty);
   map.set(id,group);
  }
  return map;
 };
 const old=grouped(before),latest=grouped(after),changes=[];
 for(const [id,a] of old){
  const b=latest.get(id);if(!b)continue;
  const sources=new Set([...a.sources.keys(),...b.sources.keys()]);
  if([...sources].every(s=>a.sources.has(s)===b.sources.has(s))&&
     (sources.size<2||[...sources].every(s=>a.sources.get(s)===b.sources.get(s))))continue;
  const fromSources=[...a.sources.keys()],toSources=[...b.sources.keys()];
  changes.push({id,name:b.name,fromSources,toSources,from:fromSources.map(describe),to:toSources.map(describe)});
 }
 return changes;
}
export const routingAlert=changes=>changes?.length?"Routing changed after save. Tell Operations to replace affected location lists and reprint. Review and send revised PO details to affected suppliers, including any removed supplier.":"";
export function addMissingWarehouseItems(matrix,matches={}){
 const header=matrix[0].map(String);
 const keys=["id","item","category","Bottle Size","unit","Source","Yield","case size","unit_price","price_basis"];
 if(keys.some(k=>!header.includes(k)))throw Error("INVALID_WAREHOUSE_MASTER");
 const rows=[header,...matrix.slice(1).map(row=>header.map((_,i)=>row[i]??""))];
 const idCol=header.indexOf("id"),nameCol=header.indexOf("item");
 const names=new Set(rows.slice(1).map(row=>clean(row[nameCol]))),ids=new Set(rows.slice(1).map(row=>Number(row[idCol])));
 const added=[];
 for(const item of WAREHOUSE_ADDITIONS){
  if(names.has(clean(item.item))||(Object.hasOwn(matches,warehouseRef(item.item))&&ids.has(Number(matches[warehouseRef(item.item)]))))continue;
  let id=10001;while(ids.has(id))id++;
  const record={id,item:item.item,category:item.category,"Bottle Size":item.size,unit:item.unit,Source:item.source||"Unit",
   Yield:item.size,"case size":item.pack,unit_price:"",price_basis:item.pack>1?"Pack":"Single"};
  rows.push(header.map(k=>record[k]??""));added.push(record);ids.add(id);names.add(clean(item.item));
 }
 return {rows,added};
}

// Each category owns a block of 10,000 numbers. Existing numeric SKUs reserve
// their block and sequence even when the master is sorted or a product is added.
export function numberProductRows(header,rows){
 const cat=header.indexOf("category"),id=header.indexOf("id"),sku=header.indexOf("sku");
 const categories=new Map(),blocks=new Set(),used=new Set();
 for(const row of rows){
  const category=String(row[cat]||"Other").trim().toLowerCase();
  if(!categories.has(category))categories.set(category,{block:null,pending:[]});
  const group=categories.get(category),n=Number(row[sku]);
  if(!Number.isSafeInteger(n)||n<100001||n%10000===0){group.pending.push(row);continue;}
  const block=Math.floor(n/10000);
  if(used.has(n)||(group.block!==null&&group.block!==block)||(group.block===null&&blocks.has(block)))throw Error("Conflicting numeric product SKUs");
  group.block=block;blocks.add(block);used.add(n);
 }
 let free=10;
 for(const key of [...categories.keys()].sort()){
  const group=categories.get(key);
  if(group.block===null){while(blocks.has(free))free++;group.block=free;blocks.add(free);}
  let sequence=1;
  for(const row of group.pending.sort((a,b)=>Number(a[id])-Number(b[id]))){
   while(used.has(group.block*10000+sequence))sequence++;
   if(sequence>=10000)throw Error("Product category SKU range is full");
   const n=group.block*10000+sequence++;row[sku]=String(n);used.add(n);
  }
 }
}
