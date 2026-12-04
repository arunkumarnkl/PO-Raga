import {productMasterType} from "./public/products-ui.mjs";
import {records} from "./po-engine.mjs";
const norm=x=>String(x??"").trim().toLowerCase().replace(/\s+/g," ");
const text=(v,max)=>{if(typeof v!=="string"||!v.trim()||v.length>max||/[\x00-\x1f]/.test(v))throw Error("INVALID_MATCHING_PRODUCT");return v.trim();};
const num=(v,whole=false)=>{if(typeof v!=="number"||!Number.isFinite(v)||v<=0||v>1000000||whole&&!Number.isSafeInteger(v))throw Error("INVALID_MATCHING_PRODUCT");return v;};
export function matchingProductValues(matrix,input){
 if(!input||!["product","variant"].includes(input.kind)||!["soft","alcohol","cclg"].includes(input.masterType))throw Error("INVALID_MATCHING_PRODUCT");
 const products=records(matrix),parent=input.kind==="variant"?products.filter(p=>String(p.sku)===input.parentSku):[];
 if(input.kind==="variant"&&parent.length!==1)throw Error("MATCHING_PARENT_REVIEW_REQUIRED");
 const item=text(input.item,140),category=text(input.category,80),unit=text(input.unit,40),size=num(input.size),pack=num(input.pack,true),yieldQty=num(input.yield);
 if(productMasterType({item,category})!==input.masterType)throw Error("MATCHING_MASTER_CATEGORY_MISMATCH");
 if(input.kind==="variant"&&(norm(parent[0].item)!==norm(item)||norm(parent[0].category)!==norm(category)))throw Error("MATCHING_VARIANT_PARENT_MISMATCH");
 if(input.kind==="product"&&products.some(p=>norm(p.item)===norm(item)&&norm(p.category)===norm(category)))throw Error("MATCHING_EXISTING_PRODUCT_USE_VARIANT");
 if(products.some(p=>norm(p.item)===norm(item)&&norm(p.category)===norm(category)&&norm(p.unit)===norm(unit)&&Number(p["Bottle Size"])===size&&Number(p["case size"])===pack))throw Error("MATCHING_DUPLICATE_VARIANT");
 // Supplier commercial rates remain in the separate offer catalogue. The master
 // receives neutral price/location defaults and no formula assignments.
 return {item,category,unit,"Bottle Size":size,"case size":pack,Yield:yieldQty,Source:"Supplier",unit_price:0,price_basis:"Pack",available_locations:"[]"};
}
