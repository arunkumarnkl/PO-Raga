import {readOperationalExtras,financeExtraCatalog,projectExtraDemand} from "./finance-extra-operational.mjs";
const zones=["BLUE","YELLOW","PURPLE","GREEN"];
export function warehouseExtraZone(extra){
 if(extra.target!=="Warehouse")return "";
 const parts=String(extra.key||"").split(":");
 return parts[0]==="custom"&&parts[1]==="Warehouse"&&zones.includes(parts[2])?parts[2]:parts[0]==="warehouse"&&zones.includes(parts[1])?parts[1]:"";
}
export function warehouseReviewRows(demand,saved,zone){
 const relevant=demand.filter(x=>warehouseExtraZone(x)===zone);
 return [...relevant.map(x=>{
  const prior=saved.find(r=>r.extraId===x.extraId);
  return {...x,review:prior||null,reviewStatus:!prior?(x.status==="Confirmed"?"Ready for review":"Provisional"):prior.sourceRevision===x.revision&&x.status==="Confirmed"?"Reviewed":"Needs review"};
 }),...saved.filter(r=>!relevant.some(x=>x.extraId===r.extraId)).map(r=>({extraId:r.extraId,name:r.name,quantity:r.quantity,review:r,reviewStatus:"Changed or cancelled",status:"Unavailable"}))];
}
export async function warehouseExtraReview(db,event,zone){
 const [demand,saved]=await Promise.all([readOperationalExtras(db,event.id),db.prepare("SELECT extra_id AS extraId,source_revision AS sourceRevision,review_revision AS reviewRevision,source_key AS sourceKey,item_name AS name,quantity,unit,hall FROM ops_finance_warehouse_review WHERE event_id=? AND zone=? ORDER BY extra_id").bind(event.id,zone).all()]);
 const rows=warehouseReviewRows(demand,saved.results||[],zone);
 if(rows.some(r=>r.key&&!r.custom)){const catalog=await financeExtraCatalog(db);for(const r of rows)if(r.key&&!r.custom)r.masterUnit=catalog.find(x=>x.key===r.key)?.unit||"";}
 return {rows,halls:[...new Set((event.sessions||[]).map(s=>s.hall||event.hall||"").filter(Boolean))]};
}
export async function saveWarehouseExtraReview(db,event,zone,input,actor){
 if(!zones.includes(zone))throw Error("INVALID_ZONE");
 const current=await warehouseExtraReview(db,event,zone),row=current.rows.find(x=>x.extraId===input.extraId);
 if(!row||row.status!=="Confirmed"||row.revision!==input.sourceRevision)throw Error("FINANCE_EXTRA_CHANGED");
 if((row.review?.reviewRevision||0)!==input.expectedRevision)throw Error("REVISION_CONFLICT");
 if(!Number.isSafeInteger(input.quantity)||input.quantity<=0||input.quantity>1000000||typeof input.unit!=="string"||!input.unit.trim()||input.unit.length>32||/[\x00-\x1f]/.test(input.unit)||!current.halls.includes(input.hall))throw Error("CONFIRM_QUANTITY_UNIT_HALL");
 if(!row.custom){const catalog=await financeExtraCatalog(db),item=catalog.find(x=>x.key===row.key);if(!item||item.unit!==input.unit)throw Error("REVIEW_MASTER_ITEM_UNIT");}
 const result=await db.prepare("INSERT INTO ops_finance_warehouse_review(event_id,zone,extra_id,source_revision,review_revision,source_key,item_name,quantity,unit,hall,reviewed_by) SELECT ?,?,?,?,1,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM ops_finance_extras WHERE id=? AND event_id=? AND revision=? AND client_status='Accepted') ON CONFLICT(event_id,zone,extra_id) DO UPDATE SET source_revision=excluded.source_revision,review_revision=review_revision+1,source_key=excluded.source_key,item_name=excluded.item_name,quantity=excluded.quantity,unit=excluded.unit,hall=excluded.hall,reviewed_by=excluded.reviewed_by,reviewed_at=unixepoch() WHERE review_revision=?").bind(event.id,zone,row.extraId,row.revision,row.key,row.name,input.quantity,input.unit.trim(),input.hall,actor,row.extraId,event.id,row.revision,input.expectedRevision).run();
 if(!result.meta?.changes)throw Error("REVISION_CONFLICT");
 return {ok:true};
}

 // Keep the last reviewed allocation visible on a source change, but block new
 // preparation/printing until it is reconciled. Never silently remove stock demand.
export function reviewedDispatchExtras(demand,saved,zone,halls=[]){
 const rows=warehouseReviewRows(demand,saved,zone),allocations=[],warnings=[];
 for(const r of rows){
  if(r.reviewStatus==="Provisional"&&!r.review)continue;
  if(r.reviewStatus!=="Reviewed")warnings.push({extraId:r.extraId,name:r.name,status:r.reviewStatus});
  if(!r.review)continue;
  const p=r.review;
  if(!halls.includes(p.hall))warnings.push({extraId:r.extraId,name:r.name,status:"Hall changed"});
  allocations.push({id:"finance-extra-"+p.extraId,name:p.name,quantity:p.quantity,unit:p.unit,hall:p.hall,sourceRevision:p.sourceRevision,reviewRevision:p.reviewRevision,sourceKey:p.sourceKey||(r.reviewStatus==="Reviewed"?r.key:"")});
 }
 return {allocations,warnings};
}
export async function readWarehouseDispatchExtras(db,events,zone){
 const result=new Map();
 for(let i=0;i<events.length;i+=50){
  const group=events.slice(i,i+50),ids=group.map(e=>e.id),marks=ids.map(()=>"?").join(",");
  const [source,saved]=await Promise.all([
   db.prepare("SELECT id,event_id,operational_key,operational_target,description,quantity,units,client_status,revision FROM ops_finance_extras WHERE event_id IN ("+marks+") AND operational_target='Warehouse' ORDER BY id").bind(...ids).all(),
   db.prepare("SELECT event_id,extra_id AS extraId,source_revision AS sourceRevision,review_revision AS reviewRevision,source_key AS sourceKey,item_name AS name,quantity,unit,hall FROM ops_finance_warehouse_review WHERE event_id IN ("+marks+") AND zone=? ORDER BY extra_id").bind(...ids,zone).all()
  ]);
  for(const e of group){
   const demand=projectExtraDemand((source.results||[]).filter(r=>r.event_id===e.id));
   const review=(saved.results||[]).filter(r=>r.event_id===e.id);
   const halls=[...new Set([e.hall,...(e.sessions||[]).map(s=>s.hall)].filter(Boolean))];
   result.set(e.id,reviewedDispatchExtras(demand,review,zone,halls));
  }
 }
 return result;
}
export function financeDispatchRows(extras,category){
 const rows=new Map();
 for(const [eventId,entry] of extras)for(const a of entry.allocations){
  const r=rows.get(a.id)||{id:a.id,name:a.name+" · Finance extra",category,unit:a.unit,pack:1,stockTracked:false,financeExtra:true,events:{}};
  r.events[eventId]={qty:a.quantity,sourceQty:a.quantity,halls:[{hall:a.hall,qty:a.quantity}],sourceHalls:[{hall:a.hall,qty:a.quantity}],topupKnown:false,picked:0,topup:0};rows.set(a.id,r);
 }
 return [...rows.values()];
}

// Keep legacy preparation receipts valid for events without Finance additions.
export function financePackingBasis(base,finance){
 return finance?.allocations?.length||finance?.warnings?.length?[...base,finance]:base;
}

 // Unit inventory counts individual pieces. Only exact product-master references
 // and unambiguous piece units qualify; custom sets and unknown packs need review.
export function financeEquipmentStockDemand(entries,inventory){
  const demand=[],unmatched=[];
  for(const [eventId,entry] of entries)for(const a of entry.allocations||[]){
   const match=/^warehouse:YELLOW:YPR-([0-9]+)$/.exec(a.sourceKey||"");
   const id=match?.[1]||"";
   const unit=String(a.unit||"").trim().toLowerCase();
   if(!id||!["each","piece","pieces","pc","pcs"].includes(unit)||!Number.isSafeInteger(a.quantity)||a.quantity<=0||!Object.hasOwn(inventory,id)){
    unmatched.push({eventId,id:a.id,name:a.name,quantity:a.quantity,unit:a.unit,reason:!id?"No exact inventory product reference":!Object.hasOwn(inventory,id)?"Inventory not counted":"Confirm individual-piece conversion"});continue;
   }
   demand.push({eventId,extraId:a.id,productId:id,quantity:a.quantity});
  }
  return {demand,unmatched};
 }
