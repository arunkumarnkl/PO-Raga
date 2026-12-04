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
export function cclgRouteLabel(source){
 return cclgRouteKey(source)==="warehouse / unit"?"Raga-Unit":String(source||"");
}
