// Presentation and exact master selection only. Existing IDs remain authoritative.
const normal=v=>String(v??"").trim().toLowerCase();
export function cclgVariantLabel(product,baseName=""){
 const name=String(product?.name||"").trim(),variant=String(product?.variant||product?.variety||"").trim();
 if(variant)return variant;
 const parts=name.split(/\s+[-–—]\s+/);
 if(parts.length>1)return parts.slice(1).join(" – ");
 const base=String(baseName||"").trim();
 if(!name||normal(name)===normal(base))return "Regular";
 if(base&&normal(name).startsWith(normal(base)+" "))return name.slice(base.length).trim()||"Regular";
 return name;
}
export function defaultCCLGVariant(candidates,baseName,{savedSku="",savedVariety="",allowSingle=true}={}){
 if(savedSku)return savedSku;
 if(!Array.isArray(candidates)||!candidates.length)return "";
 const manual=normal(savedVariety);
 if(manual){
  const exact=candidates.filter(p=>normal(cclgVariantLabel(p,baseName))===manual||normal(p.name)===manual);
  return exact.length===1?String(exact[0].id):"";
 }
 const regular=candidates.filter(p=>normal(cclgVariantLabel(p,baseName))==="regular");
 if(regular.length===1)return String(regular[0].id);
 if(regular.length>1)return "";
 return allowSingle&&candidates.length===1?String(candidates[0].id):"";
}
export function cclgRouteKey(source){
 const key=normal(source);
 return ["warehouse","warehouse / unit","warehouse-alc","unit","raga-unit","ragasaan unit"].includes(key)?"warehouse / unit":key;
}
export function cclgRouteAvailable(locations,source){
 return (locations||[]).some(location=>cclgRouteKey(location)===cclgRouteKey(source));
}
// Availability is advisory, not part of the save/finalise validation.
export function cclgAvailabilityWarnings(deliveries,inventory={}){
 const mapping=new Map(),totals=new Map();
 for(const d of deliveries||[]){
  if(!(Number(d.qty)>0)||!d.source||d.source==="Venue provided")continue;
  if(Array.isArray(d.locations)&&!cclgRouteAvailable(d.locations,d.source)){
   const key=d.name+"|"+d.source;
   mapping.set(key,d.name+" · "+cclgRouteLabel(d.source)+": availability not confirmed; order retained.");
  }
  const sku=String(d.sku||"");
  if(!Object.hasOwn(inventory,sku)||!cclgRouteAvailable(["Warehouse / Unit"],d.source))continue;
  const item=inventory[sku],n=totals.get(sku)||{name:item.name||d.name,required:0,available:item.qty};
  n.required+=Number.isFinite(d.order)&&Number(d.pack)>0?d.order*d.pack:d.qty;
  totals.set(sku,n);
 }
 return [...mapping.values(),...[...totals.values()].filter(x=>Number.isFinite(x.available)&&x.required>x.available).map(x=>x.name+" · Raga-Unit: "+x.required+" required / "+x.available+" in stock / "+(x.required-x.available)+" short; order retained.")];
}
export function cclgRouteLabel(source){
 return cclgRouteKey(source)==="warehouse / unit"?"Raga-Unit":String(source||"");
}

// A service type is not a product ID. Resolve only uniquely matching master records.
export function thaliProductType(product){
 const name=normal([product?.name,product?.variant,product?.variety].filter(Boolean).join(" "));
 if(/\bcompartment\b/.test(name))return "Compartment";
 if(/\bepns\b/.test(name))return "EPNS";
 if(/\bcopper\b/.test(name))return "Copper";
 if(/\bsteel\b/.test(name))return "Steel";
 return "";
}
export function resolveThaliProduct(candidates,type,savedSku=""){
 const matching=(candidates||[]).filter(p=>thaliProductType(p)===type);
 const saved=matching.find(p=>String(p.id)===String(savedSku));
 if(saved)return String(saved.id);
 return matching.length===1?String(matching[0].id):"";
}
