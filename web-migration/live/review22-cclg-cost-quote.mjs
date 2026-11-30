import {sha256Hex} from "./auth.mjs";
import {catalogueMasters} from "./review22-supplier-catalogue.mjs";
import {loadLookupMasters} from "./po-api.mjs";
import {matchingOffers,quoteDelivery} from "./public/cclg-supplier-quote.mjs";
const reply=(v,status=200)=>new Response(JSON.stringify(v),{status,headers:{"Content-Type":"application/json","Cache-Control":"private, no-store"}});
const fail=(error,status=422)=>reply({ok:false,error},status);
export const deliveryKey=d=>JSON.stringify([d.id,d.lineKey||"",d.hall,d.source,d.variety||""]);
const external=d=>d.qty>0&&!["Venue provided","Warehouse / Unit","Warehouse","Warehouse-ALC","Unassigned"].includes(d.source);
export function costQuote(event,catalogue,selections){
 if(!event.cclg?.finalised||!Array.isArray(event.cclg.deliveries))throw Error("SAVE_CCLG_PO_FIRST");
 if(!Array.isArray(selections)||!selections.length||selections.length>100)throw Error("INVALID_QUOTE_SELECTION");
 const order=event.cclg,deliveries=order.deliveries.filter(external),seen=new Set();
 const rows=selections.map(s=>{
  if(!s||typeof s.key!=="string"||typeof s.offerId!=="string"||!Number.isSafeInteger(s.revision)||seen.has(s.key))throw Error("INVALID_QUOTE_SELECTION");
  seen.add(s.key);
  const matches=deliveries.filter(d=>deliveryKey(d)===s.key);
  if(matches.length!==1)throw Error("QUOTE_DELIVERY_CHANGED");
  const d=matches[0],line=d.lineKey?order.extraLines?.find(x=>x.key===d.lineKey):order.lines?.[d.id];
  const offers=matchingOffers(d,line,catalogue,event.date).filter(o=>o.offer_id===s.offerId&&o.revision===s.revision);
  if(offers.length!==1)throw Error("QUOTE_OFFER_CHANGED");
  const o=offers[0],q=quoteDelivery(d,o);
  return {key:s.key,delivery:{...d},supplierId:o.supplier_id,offerId:o.offer_id,offerRevision:o.revision,masterSku:o.master_sku,supplierItem:o.supplier_name,supplierCode:o.supplier_code,variety:o.variety,priceBasis:o.price_basis,effectiveDate:o.effective_date,packPricePence:o.pack_price_pence??null,...q};
 });
 const knownCostPence=rows.reduce((n,r)=>n+(r.totalPence??0),0),complete=rows.length===deliveries.length&&rows.every(r=>r.totalPence!==null);
 return {rows,deliveryCount:deliveries.length,knownCostPence,complete,estimatedTotalPence:complete?knownCostPence:null};
}
export async function cclgCostQuoteRoute(request,db,session,found,editable){
 const event=found.event,order=event.cclg;
 const basis=await sha256Hex(JSON.stringify([event.id,event.date,order||null]));
 const rows=(await db.prepare("SELECT revision,basis,payload,created_at FROM r22_cclg_cost_quotes WHERE event_id=? ORDER BY revision DESC LIMIT 30").bind(event.id).all()).results||[];
 const latest=rows[0],history=rows.map(r=>({revision:r.revision,createdAt:r.created_at,stale:r.basis!==basis,quote:JSON.parse(r.payload)}));
 if(request.method==="GET"){
  const [source,lookup,offers]=await Promise.all([db.prepare("SELECT payload FROM po_master_snapshots WHERE dataset='ingredients'").first(),loadLookupMasters(db),db.prepare("SELECT * FROM r22_supplier_offers ORDER BY supplier_id,offer_id").all()]);
  const catalogue={masters:catalogueMasters(source?JSON.parse(source.payload):[]),suppliers:lookup.vendors.map(v=>({id:String(v.id),name:String(v.vendor_name||"")})),offers:offers.results||[],mayViewPrices:true};
  return reply({ok:true,basis,editable,order:order?.finalised?order:null,date:event.date,catalogue,history});
 }
 if(request.method!=="POST")return fail("METHOD_NOT_ALLOWED",405);
 if(!editable)return fail("ROLE_FORBIDDEN",403);
 let input;try{input=await request.json();}catch{return fail("INVALID_QUOTE_REQUEST");}
 if(!input||input.basis!==basis||input.expectedRevision!==(latest?.revision||0))return fail("QUOTE_REVISION_CONFLICT",409);
 const [source,lookup,offers]=await Promise.all([db.prepare("SELECT payload FROM po_master_snapshots WHERE dataset='ingredients'").first(),loadLookupMasters(db),db.prepare("SELECT * FROM r22_supplier_offers ORDER BY supplier_id,offer_id").all()]);
 const catalogue={masters:catalogueMasters(source?JSON.parse(source.payload):[]),suppliers:lookup.vendors.map(v=>({id:String(v.id),name:String(v.vendor_name||"")})),offers:offers.results||[]};
 let quote;try{quote=costQuote(event,catalogue,input.selections);}catch(e){return fail(e.message);}
 const revision=(latest?.revision||0)+1,checked=JSON.stringify(quote.rows.map(r=>({supplierId:r.supplierId,offerId:r.offerId,revision:r.offerRevision})));
 const insert=db.prepare("INSERT OR IGNORE INTO r22_cclg_cost_quotes(event_id,revision,basis,payload,actor_id) SELECT ?,?,?,?,? WHERE EXISTS(SELECT 1 FROM weekly_planning_state WHERE singleton=1 AND revision=?) AND EXISTS(SELECT 1 FROM po_master_snapshots WHERE dataset='ingredients' AND payload=?) AND COALESCE((SELECT MAX(revision) FROM r22_cclg_cost_quotes WHERE event_id=?),0)=? AND NOT EXISTS(SELECT 1 FROM json_each(?) j WHERE NOT EXISTS(SELECT 1 FROM r22_supplier_offers o WHERE o.supplier_id=json_extract(j.value,'$.supplierId') AND o.offer_id=json_extract(j.value,'$.offerId') AND o.revision=json_extract(j.value,'$.revision')))").bind(event.id,revision,basis,JSON.stringify(quote),session.id,found.planningRevision,source?.payload||"",event.id,revision-1,checked);
 const result=await db.batch([insert,db.prepare("INSERT INTO r22_audit(id,actor_id,record_type,record_id,action,details_json) SELECT ?,?,?,?,?,? WHERE changes()=1").bind(crypto.randomUUID(),session.id,"cclg_cost_quote",event.id,"quote_saved",JSON.stringify({revision}))]);
 if(!result[0]?.meta?.changes)return fail("QUOTE_REVISION_CONFLICT",409);
 return reply({ok:true,revision,quote});
}
