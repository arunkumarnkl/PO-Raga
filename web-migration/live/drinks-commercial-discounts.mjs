import {buildCommercialPayload} from "./drinks-commercial-service.mjs";
import {authorizeDrinksDiscountChange} from "./drinks-package-commercial.mjs";

export function prepareCommercialDiscountWrite({draft,records,commercialId,expectedRevision,discount,wineDiscount,reason,actor,planningRevision}){
 if(!["Finance","OPM"].includes(actor?.role)||!actor.id)throw Error("DRINKS_DISCOUNT_ROLE_FORBIDDEN");
 if(typeof reason!=="string"||!reason.trim()||reason.length>500||/[\x00-\x1f]/.test(reason))throw Error("DRINKS_DISCOUNT_REASON_REQUIRED");
 const saved=JSON.parse(draft.payload);
 if(saved.commercialWrite?.version!==1)throw Error("DRINKS_COMMERCIAL_SAVE_REQUIRED");
 let matched=false;
 const rows=saved.commercialWrite.rows.map(w=>{
  const record=records.find(r=>r.id===w.id);
  if(!record||record.status==="Cancelled"||record.package_id!==w.packageId||JSON.stringify(JSON.parse(record.payload))!==JSON.stringify(w.payload))throw Error("DRINKS_COMMERCIAL_STALE_CONTEXT");
  let payload=JSON.parse(record.payload);
  if(record.id===commercialId){
   if(record.revision!==expectedRevision)throw Error("DRINKS_COMMERCIAL_REVISION_CONFLICT");
   matched=true;
   if(!payload.terms.wine&&wineDiscount!=null)throw Error("DRINKS_WINE_CLASSIFICATION_REQUIRED");
   const terms={...payload.terms,discount,wine:payload.terms.wine?{...payload.terms.wine,discount:wineDiscount}:null};
   authorizeDrinksDiscountChange(actor.role,payload.terms,terms);
   const next=buildCommercialPayload(terms,payload.labels,payload.financeIds,reason.trim());
   payload={...payload,...next};
  }
  return {...w,status:record.status,expectedRevision:record.revision,payload};
 });
 if(!matched)throw Error("DRINKS_COMMERCIAL_REVISION_CONFLICT");
 return {...saved,commercialWrite:{version:1,planningRevision,draftRevision:draft.revision+1,rows}};
}
