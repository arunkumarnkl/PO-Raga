import {cclgRouteAvailable,typedCCLGItem,typedCCLGMaterial,thaliLineMaterialError} from "./public/cclg-variant-selection.mjs";
import {warehouseSource,isUnitEquipmentProduct} from "./warehouse-items.mjs";
import {glassCrateSize,cclgQuantity,savedHallRoute,venueRoute} from "./public/cclg-engine.mjs";
export const cclgProductLinks=Object.freeze({"C100c":["10017"],"C100a":["10018"],"C101":["10019","10020","10021","10080"],"C102":["10022","10023","10024","10081"],"C103":["10025","10026","10027","10082"],"C104":["10028","10029","10030","10083"],"C105":["10031","10032","10033","10034"],"C110s":["10035","10036","10037","10038"],"C111s":["10039","10040","10041","10042"],"C112s":["10043","10044","10045","10046"],"C113s":["10047","10048","10049","10050"],"C114s":["10051","10052","10053","10054"],"C115s":["10055","10056","10057","10058"],"C116s":["10059","10060","10061","10062"],"C117s":["10063","10064","10065","10066"],"SG12":["10067"],"SG13":["10068"],"SG14":["10069"],"SG16":["10070"],"SG17":["10071","10072","10073","10088"],"SG21":["10074"],"SG22":["10075"],"FR10":["10076"],"FR11":["10077"],"FR13":["10078"],"BOWLTS":["10079"],"G105":["10084"],"G107":["10085"],"G109":["10086"],"G113":["10087"],"SG18":["10089","10090","10091","10092"],"FR12":["10093"],"LN10":["10094","10095","10096","10097"],"LN11":["10098","10099","10100","10101"],"LN12":["10102","10103","10104","10105"],"LN13":["10106","10107","10108","10109"],"C100b":["10003"],"G100":["205","10110","10111","10112"],"G101":["203","10113","10114","10115"],"G102":["203","10116","10117","10118"],"G103":["206","10119","10120","10121"],"G104":["10005","10006","10122"],"G106":["201"],"G108":["208"],"G110":["202"],"G111":["201"],"G112":["207"],"SG10":["10007"],"SG11":["10008"],"SG15":["10010"],"SG19":["10011","10123","10124","10125"],"SG20":["10012"],"IC10":["10015","10130"],"FR14":["10016","10126","10127","10128","10129"],"THALI":["10001"],"KATORI":["10002"],"WHITE":["10013"],"COLOUR":["10014"],"C117S":["10063","10064","10065","10066"]});
export const newCCLGProductIds=Object.freeze(["10017","10018","10019","10020","10021","10022","10023","10024","10025","10026","10027","10028","10029","10030","10031","10032","10033","10034","10035","10036","10037","10038","10039","10040","10041","10042","10043","10044","10045","10046","10047","10048","10049","10050","10051","10052","10053","10054","10055","10056","10057","10058","10059","10060","10061","10062","10063","10064","10065","10066","10067","10068","10069","10070","10071","10072","10073","10074","10075","10076","10077","10078","10079","10080","10081","10082","10083","10084","10085","10086","10087","10088","10089","10090","10091","10092","10093","10094","10095","10096","10097","10098","10099","10100","10101","10102","10103","10104","10105","10106","10107","10108","10109","10110","10111","10112","10113","10114","10115","10116","10117","10118","10119","10120","10121","10122","10123","10124","10125","10126","10127","10128","10129","10130"]);
export const unconfirmedGlassIds=Object.freeze(["10084","10085","10086","10087","10110","10111","10112","10113","10114","10115","10116","10117","10118","10119","10120","10121","10122"]);
export const cclgProductIds=ref=>cclgProductLinks[ref]||[];
export function requiresCrateConfirmation(product){return unconfirmedGlassIds.includes(String(product?.id))&&glassCrateSize(product)===0;}


// Do not activate the new catalogue before its staged master is installed.
export function cclgMasterReady(ingredients){
 return newCCLGProductIds.length>0&&
  newCCLGProductIds.every(id=>Object.hasOwn(ingredients||{},id));
}

export function mappedProductOptions(ingredients,locations={}){
 const forkIds=Object.entries(ingredients||{}).filter(([,p])=>/\b(?:small\s*(?:\/\s*oyster\s*)?|oyster\s*|bowl[ -]?food\s*)forks?\b/i.test(String(p.item||""))&&/unit list|cutlery|equipment|warehouse/i.test(String(p.category||""))).map(([id])=>id);
 const ready=cclgMasterReady(ingredients);
 const links={...(ready?cclgProductLinks:{}),...(ready||forkIds.length?{BOWLFORK:forkIds}:{})};
 // Typed products are resolved live even before all legacy catalogue seeds
 // are installed. Never assume a material from historical numeric IDs.
 for(const ref of ["THALI","KATORI"]){
  const ids=Object.entries(ingredients||{}).filter(([,p])=>{
   const name=String(p.item||"");
   return isUnitEquipmentProduct(p)&&/unit list|accessor|equipment|crockery|cutlery|tableware|serving ware|utensil|warehouse|cclg|glass\s*ware|service gears/i.test(String(p.category||""))&&!(/\bthalis?\b/i.test(name)&&/\bkatoris?\b/i.test(name))&&(ref==="THALI"?/\bthalis?\b/i.test(name):/\bkatoris?\b/i.test(name));
  }).map(([id])=>id);
  if(ready||ids.length)links[ref]=ids;
 }
 return Object.fromEntries(Object.entries(links).map(([ref,ids])=>[
  ref,[...new Set(ids)].filter(id=>ingredients[id]).map(id=>{
   const p={...ingredients[id],id};
   return {
    id,name:String(p.item),variant:String(p.variant||p.variety||""),
    pack:glassCrateSize(p),
    requiresCrateConfirmation:requiresCrateConfirmation(p),
    requiresAvailability:typedCCLGItem(ref)||ref==="BOWLFORK"||newCCLGProductIds.includes(id),
    locations:(locations[id]||[]).map(x=>
     warehouseSource(x.source)?"Warehouse / Unit":x.name)
   };
  })
 ]));
}

export function validateMappedDelivery(delivery,line,products,{reviewedPack=false,allowUnlistedRoute=false}={}){
 if(!delivery.qty||delivery.source==="Venue provided")return "";
 const candidates=products[delivery.id];
 if(!candidates&&!typedCCLGItem(delivery.id))return "";
 const p=candidates?.find(x=>x.id===String(line?.sku||""));
 if(typedCCLGItem(delivery.id)&&(!p||!typedCCLGMaterial(delivery.id,p)))return "Choose a classified, linked "+(delivery.id==="THALI"?"Thali plate":"Katori")+" product in Products.";
 if(!p)return "Choose a linked product variety for "+delivery.name;
 if(typedCCLGItem(delivery.id)&&(delivery.name!==p.name||delivery.variety!==typedCCLGMaterial(delivery.id,p)||line.variety!==typedCCLGMaterial(delivery.id,p)))return "Review the linked product name and variety: "+p.name;
 if(p.requiresCrateConfirmation)
  return "Confirm glassware crate size in Products: "+p.name;
 if(p.requiresAvailability&&!allowUnlistedRoute&&!cclgRouteAvailable(p.locations,delivery.source))
  return "Confirm product availability in Products: "+p.name;
 if(!reviewedPack&&p.requiresAvailability&&/^G[0-9]+$/.test(delivery.id)&&
  (delivery.pack!==p.pack||delivery.order!==Math.ceil(delivery.qty/p.pack)))
  return "Review glassware crate rounding: "+p.name;
 return "";
}

// Check every external meal represented by a typed plate row, including
// manually split rows. Venue-provided meals need no external product.
export function validateThaliMealProduct(event,order,delivery,line,products,rules={}){
 if(delivery.id!=="THALI"||!delivery.qty||delivery.source===venueRoute)return "";
 const product=products.THALI?.find(p=>p.id===String(line?.sku||""));
 const types=(event.sessions||[]).filter(s=>{
  const settings=order.sessions?.[s.name];
  if(!settings?.thali)return false;
  const qty=delivery.lineKey?line.qty?.[s.name]||0:settings.qty?.THALI??cclgQuantity("THALI",s,settings,rules).quantity;
  const hall=settings.hall||s.hall||event.hall||"";
  return qty>0&&savedHallRoute(line,hall)!==venueRoute;
 }).map(s=>order.sessions[s.name].thaliType||"Steel");
 return thaliLineMaterialError(product,types);
}
