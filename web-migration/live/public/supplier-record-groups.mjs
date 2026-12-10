// Views only: existing vendor IDs and routing types remain canonical.
export const SUPPLIER_GROUPS=Object.freeze(["CCLG","Beverages","ICE","Furniture","Event Supply"]);
const typeSet=value=>new Set((Array.isArray(value)?value:String(value||"").split(/[|,;·]/)).map(t=>String(t).trim().toUpperCase()).filter(Boolean));
export function supplierRecordGroups(value){
 const t=typeSet(value),groups=[];
 if(t.has("CCLG")||t.has("LINEN"))groups.push("CCLG");
 if(t.has("DRINKS"))groups.push("Beverages");
 if(t.has("ICE"))groups.push("ICE");
 if(t.has("FURNITURE"))groups.push("Furniture");
 if(["FOOD","PRODUCTION","TRANSPORT","DJ","DECOR","MUSICIAN","MAGICIAN","ENTERTAINMENT","PHOTOGRAPHER","VIDEOGRAPHER","FLORIST","LIGHTING / AV","CAKE","STAFFING","OTHER","DANCE","PHOTO BOOTH","MUSIC"].some(x=>t.has(x)))groups.push("Event Supply");
 return groups;
}
export function supplierRecordMatches(value,group,subcategory=""){
 const t=typeSet(value),groups=supplierRecordGroups(value);
 if(group==="review")return !groups.length;
 if(group&&!groups.includes(group))return false;
 if(group==="CCLG"&&subcategory==="Linen only")return t.has("LINEN")&&!t.has("CCLG");
 if(group==="CCLG"&&subcategory==="All equipment")return t.has("CCLG");
 if(group==="Event Supply"&&subcategory)return t.has(subcategory.toUpperCase());
 return true;
}

export function supplierActive(v){
 return !/^(inactive|archived|disabled|deleted)$/i.test(String(v.status||v.vendor_status||"").trim())&&![false,0,"0","false","no"].includes(typeof v.active==="string"?v.active.trim().toLowerCase():v.active);
}
export function supplierPlanningTypes(v){
 const configured=[...typeSet(v.planning_types??v.planningTypes)].filter(t=>t!=="-");
 if(configured.length)return configured;
 const c=String([v.category,v.vendor_type,v.type].filter(Boolean).join(" "));
 return [...(/drink|wine|alcohol|beverage|spirit|beer/i.test(c)?["DRINKS"]:[]),...(/linen/i.test(c)?["LINEN"]:[]),...(/furniture|chairs?|chiavari|chivari/i.test(c)?["FURNITURE"]:[]),...(/glass|cutlery|crockery|cclg|equipment/i.test(c)?["CCLG"]:[]),...(/\bice\b/i.test(c)?["ICE"]:[])];
}
