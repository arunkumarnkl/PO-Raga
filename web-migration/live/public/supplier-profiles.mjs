// Event Sheet categories are independent of PO routing. Stable master IDs are retained.
export const SUPPLIER_CATEGORIES=Object.freeze(["Drinks","CCLG","Linen","Furniture","Ice","Staffing","Food","Production","Transport","DJ","Decor","Musician","Magician","Entertainment","Photographer","Videographer","Florist","Lighting / AV","Cake","Other"]);
const routingCategory={DRINKS:"Drinks",CCLG:"CCLG",LINEN:"Linen",FURNITURE:"Furniture",ICE:"Ice"};
const split=value=>String(value??"").split(/[|,]/).map(x=>x.trim()).filter(Boolean);
export function supplierCategories(explicit, routing=[]){
 return [...new Set([...split(explicit).filter(x=>SUPPLIER_CATEGORIES.includes(x)&&x!=="Staffing"),...routing.map(x=>routingCategory[x]).filter(Boolean)])];
}
export function validSupplierCategories(value){
 const values=split(value);
 return values.length===new Set(values).size&&values.every(x=>SUPPLIER_CATEGORIES.includes(x)&&x!=="Staffing");
}
export function categorySuppliers(directory,category){
 return (directory||[]).filter(x=>x.categories?.includes(category));
}
export function vendorProfileCategories(vendor,legacy=[]){
 const raw=String(vendor.planning_types??"").trim();
 const id="vendor-"+String(vendor.id).replace(/\.0+$/,"");
 const matches=legacy.filter(x=>x.id===id||String(x.name??"").trim().toLowerCase()===String(vendor.vendor_name??"").trim().toLowerCase());
 const name=String(vendor.vendor_name||"").trim(),cat=String(vendor.category||vendor.vendor_type||vendor.type||"");
 // Match the existing Planning master inference when no routing types were configured.
 const inferred=/unit|warehouse/i.test(name+" "+cat)?"Warehouse":/linen/i.test(cat)?"LINEN":/furniture|chairs?|chiavari|chivari/i.test(cat)?"FURNITURE":/glass|cutlery|crockery|cclg|equipment|hire/i.test(cat)?"CCLG":/\bice\b/i.test(cat)?"ICE":/drink|wine|alcohol|beverage/i.test(cat+" "+name)?"DRINKS":null;
 const route=raw?split(raw):[...matches.flatMap(x=>x.types||[x.type]),inferred];
 return supplierCategories(vendor.event_supplier_categories,route);
}
