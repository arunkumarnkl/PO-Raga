import {records,indexIngredients,singleBottleSpirit} from "./po-engine.mjs";
import {productMasterType} from "./public/products-ui.mjs";
export function cleanReviewedOffers(raw){
 if(raw===undefined)return {};
 if(!raw||typeof raw!=="object"||Array.isArray(raw)||Object.keys(raw).length>200)throw Error("INVALID_SUPPLIER_OFFER_SELECTION");
 return Object.fromEntries(Object.entries(raw).map(([id,o])=>{
  if(!/^\d{1,8}$/.test(id)||!o||typeof o.offerId!=="string"||!/^[a-z0-9-]{1,64}$/i.test(o.offerId)||!Number.isSafeInteger(o.revision)||o.revision<1)throw Error("INVALID_SUPPLIER_OFFER_SELECTION");
  return [id,{offerId:o.offerId,revision:o.revision}];
 }));
}
export function eligibleDrinksOffers(ingredients,offers,plan,date){
 const masters=indexIngredients(records(ingredients)),skuCounts=new Map(),result={};
 for(const m of records(ingredients)){const s=String(m.sku||"");skuCounts.set(s,(skuCounts.get(s)||0)+1);}
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date||""))return result;
 for(const [id,source] of Object.entries(plan.sourceOverrides||{})){
  const supplier=/^vendor:(\d+)$/.exec(source)?.[1],m=masters[id];
  if(!supplier||!m||plan.sourceAllocation?.[id]||!["soft","alcohol"].includes(productMasterType(m))||skuCounts.get(String(m.sku||""))!==1)continue;
  const rows=offers.filter(o=>o.supplier_id===supplier&&o.master_sku===String(m.sku)&&o.available===1&&o.price_basis==="purchase"&&!o.calculation_code&&o.effective_date<=date&&Number.isSafeInteger(o.pack_size)&&o.pack_size>0&&(!singleBottleSpirit(m)||o.pack_size===1)&&Number.isSafeInteger(o.minimum_quantity)&&o.minimum_quantity>=0);
  if(rows.length)result[id]=rows.map(o=>({offerId:o.offer_id,revision:o.revision,supplierId:o.supplier_id,sku:o.master_sku,name:o.supplier_name,code:o.supplier_code,variety:o.variety,packSize:o.pack_size,minimum:o.minimum_quantity,pricePence:o.pack_price_pence??null,effectiveDate:o.effective_date}));
 }
 return result;
}
export async function prepareReviewedOffers(db,data,plan,date){
 const requested=plan.supplierOffers||{};
 const named=Object.values(plan.sourceOverrides||{}).some(s=>/^vendor:\d+$/.test(s));
 if(!named&&!Object.keys(requested).length)return {};
 const offers=(await db.prepare("SELECT * FROM r22_supplier_offers WHERE available=1 AND price_basis='purchase'").all()).results||[];
 const candidates=eligibleDrinksOffers(data.ingredients,offers,plan,date),selected={};
 for(const [id,choice] of Object.entries(requested)){
  const match=(candidates[id]||[]).find(o=>o.offerId===choice.offerId&&o.revision===choice.revision);
  if(!match)throw Object.assign(Error("SUPPLIER_OFFER_CHANGED_OR_NOT_ELIGIBLE"),{status:409});
  selected[id]=match;
 }
 data.reviewedSupplierOffers=selected;
 return candidates;
}
