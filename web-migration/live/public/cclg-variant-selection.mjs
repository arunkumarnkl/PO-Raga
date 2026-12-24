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
 const availabilityLabel=d=>d.name+(d.variety&&!normal(d.name).includes(normal(d.variety))?" · "+d.variety:"");
 for(const d of deliveries||[]){
  if(!(Number(d.qty)>0)||!d.source||d.source==="Venue provided")continue;
  if(Array.isArray(d.locations)&&!cclgRouteAvailable(d.locations,d.source)){
   const key=String(d.sku||d.name)+"|"+cclgRouteKey(d.source);
   mapping.set(key,availabilityLabel(d)+" · "+cclgRouteLabel(d.source)+": availability not confirmed; order retained.");
  }
  const sku=String(d.sku||"");
  if(!Object.hasOwn(inventory,sku)||!cclgRouteAvailable(["Warehouse / Unit"],d.source))continue;
  const item=inventory[sku],n=totals.get(sku)||{name:d.variety?availabilityLabel(d):item.name||d.name,required:0,available:item.qty};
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
 const matched=[["EPNS",/\bepns\b|electro[ -]?plated nickel silver/],["Copper",/\bcopper\b/],["Steel",/\bsteel\b|\bstainless\b/]].filter(([,pattern])=>pattern.test(name));
 return matched.length===1?matched[0][0]:"";
}
export function resolveThaliProduct(candidates,type,savedSku=""){
 const matching=(candidates||[]).filter(p=>thaliProductType(p)===type);
 const saved=matching.find(p=>String(p.id)===String(savedSku));
 if(saved)return String(saved.id);
 return matching.length===1?String(matching[0].id):"";
}

// Typed tableware is not a generic "Regular" choice. The material must come
// from the actual catalogue name or variety, and the selected ID stays exact.
export const typedCCLGItem=id=>id==="THALI"||id==="KATORI";
export function typedCCLGMaterial(id,product){
 if(!product||!typedCCLGItem(id))return "";
 if(id==="THALI")return thaliProductType(product);
 const name=normal([product.name,product.variant,product.variety].filter(Boolean).join(" "));
 const materials=[["EPNS",/\bepns\b|electro[ -]?plated nickel silver/],["Copper",/\bcopper\b/],["Steel",/\bsteel\b|\bstainless\b/],["Ceramic",/\bceramic\b|\bporcelain\b|\bstoneware\b|\b(?:bone )?china\b/],["Brass",/\bbrass\b/],["Glass",/\bglass\b/],["Melamine",/\bmelamine\b/],["Silver",/\bsilver\b/]].filter(([,pattern])=>pattern.test(name)).map(([label])=>label);
 const matched=materials.includes("EPNS")?materials.filter(v=>v!=="Silver"):materials;
 return matched.length===1?matched[0]:"";
}
export function explicitTypedCCLGProduct(id,candidates,{savedSku="",savedVariety=""}={}){
 const choices=(candidates||[]).filter(p=>typedCCLGMaterial(id,p));
 if(savedSku)return choices.some(p=>String(p.id)===String(savedSku))?String(savedSku):"";
 const name=normal(savedVariety);
 if(!name||name==="regular")return "";
 const matches=choices.filter(p=>[p.name,p.variant,p.variety,typedCCLGMaterial(id,p),cclgVariantLabel(p,id==="THALI"?"Thali":"Katori")].some(v=>normal(v)===name));
 return matches.length===1?String(matches[0].id):"";
}
export function thaliLineMaterialError(product,types){
 const expected=[...new Set((types||[]).filter(Boolean))];
 if(expected.length>1)return "Multiple Thali types across sessions: split into explicitly linked product variety rows before finalising the PO.";
 return expected.length===1&&product&&thaliProductType(product)!==expected[0]?"Selected Thali variety does not match "+expected[0]+".":"";
}
