// CCLG catalogue identity: existing master SKU and calculation code are distinct
// identifiers. Neither is regenerated from a product name or supplier name.
const id=(v,label)=>{if(typeof v!=="string"||!v.trim()||v!==v.trim())throw Error("INVALID_"+label);return v;};
export function supplierOfferKey(supplierId,offerId){
 return JSON.stringify([id(supplierId,"SUPPLIER_ID"),id(offerId,"OFFER_ID")]);
}
// A supplier code is display/import metadata; it need not be globally unique.
export function resolveCclgOffer(offer,masters){
 const sku=id(offer.masterSku,"MASTER_SKU");
 const master=masters.find(m=>m.sku===sku);
 if(!master||masters.filter(m=>m.sku===sku).length!==1)throw Error("MASTER_SKU_REVIEW_REQUIRED");
 const supplierId=id(offer.supplierId,"SUPPLIER_ID");
 if(master.exclusiveSupplierId&&master.exclusiveSupplierId!==supplierId)throw Error("SUPPLIER_SCOPE_MISMATCH");
 return {offerKey:supplierOfferKey(supplierId,offer.offerId),masterSku:sku,supplierId,
  supplierCode:offer.supplierCode??"",supplierName:offer.supplierName??"",
  variety:offer.variety??"",calculationCode:master.calculationCode??null};
}
// Search suggestions only. A same-name candidate is not a confirmed match.
const nameKey=value=>String(value??"").normalize("NFKC").trim().replace(/\s+/g," ").toLowerCase();
export function cclgMatchCandidates(name,masters){
 const key=nameKey(name);
 return key?masters.filter(m=>[m.name,...(m.aliases??[])].some(n=>nameKey(n)===key)).map(m=>m.sku):[];
}
// Only call after explicit approval of a genuinely distinct product.
// Use an immutable catalogue record ID allocated by persistence, not a supplier code.
export function uniqueCclgSku(recordId,existingSkus){
 if(typeof recordId!=="string"||! /^[A-Za-z0-9_-]+$/.test(recordId))throw Error("INVALID_RECORD_ID");
 const sku="CCLG-U-"+recordId;
 if(existingSkus.some(s=>String(s).toLowerCase()===sku.toLowerCase()))throw Error("SKU_COLLISION");
 return sku;
}
