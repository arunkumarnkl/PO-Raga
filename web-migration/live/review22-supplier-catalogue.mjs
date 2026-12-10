// Supplier offers are a separate commercial catalogue, never a rewrite of PO formula IDs.
import {productMasterType,supplierMasterTypes} from "./public/products-ui.mjs";
import {supplierActive,supplierPlanningTypes} from "./public/supplier-record-groups.mjs";
import {resolveCclgOffer} from "./review22-cclg-identity.mjs";
import {items} from "./public/cclg-rules.mjs";
import {records} from "./po-engine.mjs";
import {loadLookupMasters} from "./po-api.mjs";
const str=(s,max=160)=>{if(typeof s!=="string"||s.length>max||/[\x00-\x1f]/.test(s))throw Error("INVALID_CATALOGUE_TEXT");return s.trim();};
const integer=(n,min,max)=>{if(!Number.isSafeInteger(n)||n<min||n>max)throw Error("INVALID_CATALOGUE_NUMBER");return n;};
const equipment=p=>/^(?:crockery|cutlery|glass(?:es|ware)?|unit list|service accessories|serving ware|tableware|accessories|equipment|warehouse items)$/i.test(String(p.category||"").trim());
export function catalogueMasters(matrix){
 const products=records(matrix||[]).filter(equipment);
 return products.filter(p=>/^\d+$/.test(String(p.sku||""))&&products.filter(x=>String(x.sku)===String(p.sku)).length===1).map(p=>({sku:String(p.sku),productId:String(p.id),name:String(p.item||""),category:String(p.category),packSize:Number(p["case size"])||1}));
}
// The existing CCLG-only projection remains unchanged for CCLG quote callers.
export function allCatalogueMasters(matrix){
 const products=records(matrix||[]);
 const type=p=>equipment(p)?"cclg":productMasterType(p);
 const counts=new Map();
 for(const p of products){const sku=String(p.sku||"");counts.set(sku,(counts.get(sku)||0)+1);}
 return products.filter(p=>/^\d+$/.test(String(p.sku||""))&&counts.get(String(p.sku))===1&&type(p)!=="review")
  .map(p=>({sku:String(p.sku),productId:String(p.id),name:String(p.item||""),category:String(p.category),masterType:type(p),packSize:Number(p["case size"])||1,unit:String(p.unit||""),size:p["Bottle Size"]??""}));
}
export function catalogueSupplier(v){
 const name=String(v.vendor_name||""),planningTypes=supplierPlanningTypes(v);
 return {id:String(v.id),name,masterTypes:supplierMasterTypes({name,planningTypes})};
}
export function cleanSupplierOffer(input,masters,suppliers,offerId){
 if(!input||!suppliers.some(s=>s.id===input.supplierId))throw Error("UNKNOWN_SUPPLIER");
 const masterSku=str(input.masterSku,64),supplierId=str(input.supplierId,64);
 const mapped=resolveCclgOffer({masterSku,supplierId,offerId},masters);
 const master=masters.find(m=>m.sku===masterSku),supplier=suppliers.find(s=>s.id===supplierId),type=master.masterType||"cclg";
 // Existing CCLG offers continue to work; new drinks offers require a drinks-routed supplier.
 if((type==="soft"||type==="alcohol")&&!supplier.masterTypes?.includes(type))throw Error("SUPPLIER_SCOPE_MISMATCH");
 if(type==="cclg"&&supplier.masterTypes?.length&&!supplier.masterTypes.includes("cclg"))throw Error("SUPPLIER_SCOPE_MISMATCH");
 const calculationCode=input.calculationCode==null||input.calculationCode===""?null:str(input.calculationCode,32);
 if(calculationCode!==null&&(type!=="cclg"||!Object.hasOwn(items,calculationCode)||input.confirmCalculationMapping!==true))throw Error("CALCULATION_MAPPING_REVIEW_REQUIRED");
 const supplierName=str(input.supplierName),supplierCode=str(input.supplierCode??"",80),variety=str(input.variety??"");
 if(!supplierName)throw Error("SUPPLIER_PRODUCT_NAME_REQUIRED");
 const effectiveDate=input.effectiveDate;
 if(typeof effectiveDate!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(effectiveDate)||!Number.isFinite(Date.parse(effectiveDate+"T00:00:00Z"))||new Date(effectiveDate+"T00:00:00Z").toISOString().slice(0,10)!==effectiveDate)throw Error("INVALID_EFFECTIVE_DATE");
 if(!["hire","purchase"].includes(input.priceBasis)||(type!=="cclg"&&input.priceBasis!=="purchase")||typeof input.available!=="boolean")throw Error("INVALID_OFFER_STATUS");
 return {...mapped,calculationCode,supplierName,supplierCode,variety,packSize:integer(input.packSize,1,100000),minimumQuantity:integer(input.minimumQuantity??0,0,1000000),packPricePence:input.packPricePence==null?null:integer(input.packPricePence,0,1000000000),priceBasis:input.priceBasis,available:input.available,effectiveDate};
}
const reply=(v,status=200)=>new Response(JSON.stringify(v),{status,headers:{"Content-Type":"application/json","Cache-Control":"private, no-store"}});
const fail=(error,status=422)=>reply({ok:false,error},status);
export async function supplierCatalogueRoute(request,db,session,editable,mayViewPrices,mayEditPrices){
 const method=request.method;
 if(!["GET","POST"].includes(method))return fail("METHOD_NOT_ALLOWED",405);
 const [source,lookup]=await Promise.all([db.prepare("SELECT payload FROM po_master_snapshots WHERE dataset='ingredients'").first(),loadLookupMasters(db)]);
 const masters=allCatalogueMasters(source?JSON.parse(source.payload):[]);
 const suppliers=lookup.vendors.filter(supplierActive).map(catalogueSupplier).filter(v=>v.id&&v.name);
 const url=new URL(request.url);
 if(method==="GET"){
  const history=url.searchParams.get("history"),supplier=url.searchParams.get("supplier");
  if(history&&supplier){
   if(!mayViewPrices)return fail("ROLE_FORBIDDEN",403);
   const entries=(await db.prepare("SELECT revision,snapshot,recorded_at FROM r22_supplier_offer_history WHERE supplier_id=? AND offer_id=? ORDER BY revision DESC").bind(supplier,history).all()).results||[];
   return reply({ok:true,history:entries.map(r=>({...r,snapshot:JSON.parse(r.snapshot)}))});
  }
  const offers=(await db.prepare("SELECT * FROM r22_supplier_offers ORDER BY master_sku,supplier_id,offer_id").all()).results||[];
  return reply({ok:true,editable,mayViewPrices,mayEditPrices,masters,suppliers,calculationCodes:Object.entries(items).map(([code,v])=>({code,name:v[1]})),offers:offers.map(r=>{const {pack_price_pence,...other}=r;return {...other,...(mayViewPrices?{pack_price_pence}:{})};})});
 }
 if(!editable)return fail("ROLE_FORBIDDEN",403);
 let input;try{input=await request.json();}catch{return fail("INVALID_CATALOGUE_REQUEST");}
 try{
  if(!input||typeof input!=="object")throw Error("INVALID_CATALOGUE_REQUEST");
  const offerId=input.offerId||crypto.randomUUID(),supplierId=str(input.supplierId,64);
  if(!/^[a-z0-9-]{1,64}$/i.test(offerId))throw Error("INVALID_OFFER_ID");
  const old=await db.prepare("SELECT * FROM r22_supplier_offers WHERE supplier_id=? AND offer_id=?").bind(supplierId,offerId).first();
  if(input.expectedRevision!==(old?.revision||0)||input.offerId&&!old)return fail("CATALOGUE_REVISION_CONFLICT",409);
  if(!mayEditPrices&&Object.hasOwn(input,"packPricePence"))return fail("ROLE_FORBIDDEN",403);
  const v=cleanSupplierOffer({...input,packPricePence:mayEditPrices?input.packPricePence:old?.pack_price_pence??null},masters,suppliers,offerId);
  if(old&&old.master_sku!==v.masterSku)return fail("OFFER_MASTER_SKU_IMMUTABLE",409);
  if(old&&v.effectiveDate<old.effective_date)return fail("EFFECTIVE_DATE_BEFORE_CURRENT",409);
  // Imported offers must not silently create a duplicate of another existing offer.
  const duplicateGuard=" AND NOT EXISTS(SELECT 1 FROM r22_supplier_offers WHERE supplier_id=? AND master_sku=? AND lower(trim(CASE WHEN supplier_code='' THEN supplier_name ELSE supplier_code END))=lower(trim(?)) AND lower(trim(variety))=lower(trim(?)) AND price_basis=? AND offer_id<>?)";
  const duplicateArgs=[supplierId,v.masterSku,v.supplierCode||v.supplierName,v.variety,v.priceBasis,offerId];
  const importGuard=input.importReviewed===true?duplicateGuard:"",importArgs=input.importReviewed===true?duplicateArgs:[];
  const rev=(old?.revision||0)+1;
  const values=[v.supplierCode,v.supplierName,v.variety,v.calculationCode,v.packSize,v.minimumQuantity,v.packPricePence,v.priceBasis,v.available?1:0,v.effectiveDate,session.id];
  const write=old?db.prepare("UPDATE r22_supplier_offers SET supplier_code=?,supplier_name=?,variety=?,calculation_code=?,pack_size=?,minimum_quantity=?,pack_price_pence=?,price_basis=?,available=?,effective_date=?,updated_by=?,revision=revision+1,updated_at=unixepoch() WHERE supplier_id=? AND offer_id=? AND revision=? AND EXISTS(SELECT 1 FROM po_master_snapshots WHERE dataset='ingredients' AND payload=?)"+importGuard).bind(...values,supplierId,offerId,old.revision,source?.payload||"",...importArgs):
   db.prepare("INSERT OR IGNORE INTO r22_supplier_offers(supplier_code,supplier_name,variety,calculation_code,pack_size,minimum_quantity,pack_price_pence,price_basis,available,effective_date,updated_by,supplier_id,offer_id,master_sku) SELECT ?,?,?,?,?,?,?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM po_master_snapshots WHERE dataset='ingredients' AND payload=?)"+importGuard).bind(...values,supplierId,offerId,v.masterSku,source?.payload||"",...importArgs);
  const result=await db.batch([write,db.prepare("INSERT INTO r22_supplier_offer_history(supplier_id,offer_id,revision,snapshot,actor_id) SELECT ?,?,?,?,? WHERE changes()=1").bind(supplierId,offerId,rev,JSON.stringify(v),session.id),db.prepare("INSERT INTO r22_audit(id,actor_id,record_type,record_id,action,details_json) SELECT ?,?,?,?,?,? WHERE changes()=1").bind(crypto.randomUUID(),session.id,"supplier_offer",v.offerKey,old?"updated":"created",JSON.stringify({revision:rev,masterSku:v.masterSku}))]);
  if(!result[0]?.meta?.changes)return fail("CATALOGUE_REVISION_CONFLICT",409);
  return reply({ok:true,supplierId,offerId,revision:rev});
 }catch(e){if(/^[A-Z_]+$/.test(e.message))return fail(e.message);throw e;}
}
