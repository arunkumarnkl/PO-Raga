import {dispatchQuantitySnapshot,dispatchQuantityChanges} from "./dispatch-quantity-history.mjs";
import {records} from "./po-engine.mjs";
import {YELLOW_CATEGORIES,yellowCategory,yellowCatalogId,yellowRowConflict} from "./public/yellow-zone.mjs";
const out=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{"Content-Type":"application/json","Cache-Control":"private, no-store"}});
const error=(reason,status=400)=>out({ok:false,error:reason},status);
const idOk=x=>typeof x==="string"&&/^[a-z0-9-]{1,64}$/i.test(x);
const textOk=(x,max)=>typeof x==="string"&&x.trim().length>0&&x.length<=max&&!/[\x00-\x1f]/.test(x);
const qtyOk=x=>x===null||Number.isSafeInteger(x)&&x>=0&&x<=1000000;
const whole=x=>Number.isSafeInteger(x)&&x>=0&&x<=1000000;
const unitSource=p=>/^(unit|warehouse)$/i.test(String(p.Source||""))||
 /"warehouse"|"warehouse-alc"/i.test(String(p.available_locations||""));
const normalize=x=>String(x||"").trim().toLowerCase().replace(/\s+/g," ");
async function productMaster(db){
 const row=await db.prepare("SELECT payload FROM po_master_snapshots WHERE dataset='ingredients'").first();
 if(!row?.payload)return [];
 const data=records(JSON.parse(row.payload));
 return data.filter(p=>idOk(String(p.id))&&p.item&&unitSource(p))
  .flatMap(p=>{const category=yellowCategory({category:p.category,name:p.item});
   if(!category)return [];
   return [{id:yellowCatalogId(p.id),name:String(p.item).slice(0,160),
    category,unit:String(p.unit||"Each").slice(0,32),productSku:String(p.sku||p.id),
    productId:String(p.id),source:"Product master"}];
  });
}
async function manualItems(db){
 const r=await db.prepare("SELECT item_id AS id,item_name AS name,department AS category,product_sku AS productSku,unit,source_kitchen_item_id AS kitchenItemId FROM ops_blue_accessories WHERE active=1 ORDER BY department,item_name").all();
 return (r.results||[]).map(x=>({...x,category:YELLOW_CATEGORIES.includes(x.category)?x.category:YELLOW_CATEGORIES[2],
  source:"Kitchen accessories"}));
}
export async function yellowCatalog(db){
 const [products,existing]=await Promise.all([productMaster(db),manualItems(db)]);
 const saved=new Set(existing.map(x=>x.id));
 // Keep a canonical ID once, without inserting duplicates into Products.
 return [...products.filter(x=>!saved.has(x.id)),...existing].sort((a,b)=>
  YELLOW_CATEGORIES.indexOf(a.category)-YELLOW_CATEGORIES.indexOf(b.category)||
  a.name.localeCompare(b.name)||a.id.localeCompare(b.id));
}
async function quantities(db,eventId){
 const x=await db.prepare("SELECT event_id AS eventId,item_id AS itemId,session_name AS session,quantity,revision FROM ops_blue_accessory_qty WHERE event_id=?").bind(eventId).all();
 return x.results||[];
}
export function yellowPackingBasis(event,rows,handover,sourceRows=[]){
 const sorted=(items,key)=>[...items].sort((a,b)=>key(a).localeCompare(key(b)));
 const quantities=sorted(rows.filter(r=>r.events?.[event.id]?.qty!=null),r=>r.source+"|"+r.id).map(r=>{
  const v=r.events[event.id];
  return [r.source,r.id,r.name,r.category,r.unit,v.qty,sorted(v.sessions||[],x=>x.name),sorted(v.halls||[],x=>x.hall+"|"+x.qty)];
 });
 return [event.id,event.date,event.venue,sorted(event.halls||[],x=>String(x)),handover?.status||"Draft",handover?.version||0,quantities,sorted(sourceRows,x=>x.itemId+"|"+x.session),event.yellowFinanceWarnings||[],event.officeWarnings||[]];
}
export function yellowReceiptStatus(fingerprint,receipt,blocked=false){
 if(receipt?.fingerprint===fingerprint&&!blocked)return receipt.printed_at?"Printed":"Prepared";
 return receipt?.last_printed_fingerprint||receipt?.printed_at?"Needs reprint":receipt?"Needs review":"To prepare";
}
async function yellowFingerprint(basis){
 return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify(basis))))).map(x=>x.toString(16).padStart(2,"0")).join("");
}
// Canonical saved preparation comparison: single source for weekly screen and global alert.
export async function yellowDispatchSnapshot(db,base,receiptMap=null){
 if(base.incomplete)return {rows:[],eventStatuses:[],incomplete:true};
  const catalog=await yellowCatalog(db),eventIds=base.events.map(e=>e.id),saved=[];
  for(let i=0;i<eventIds.length;i+=80){
   const ids=eventIds.slice(i,i+80);
   if(!ids.length)continue;
   const q=await db.prepare("SELECT event_id AS eventId,item_id AS itemId,session_name AS session,quantity,revision FROM ops_blue_accessory_qty WHERE event_id IN ("+ids.map(()=>"?").join(",")+")").bind(...ids).all();
   saved.push(...(q.results||[]));
  }
  const manual=catalog.map(item=>{
   const relevant=saved.filter(x=>x.itemId===item.id);
   return {...item,source:"Kitchen",events:Object.fromEntries(eventIds.flatMap(eventId=>{
    const lines=relevant.filter(r=>r.eventId===eventId);
    if(!lines.length)return [];
    return [[eventId,{qty:lines.some(l=>l.quantity!==null)?lines.reduce((n,l)=>n+(l.quantity||0),0):null,
     sessions:lines.map(l=>({name:l.session,quantity:l.quantity}))}]];
   }))};
  });
  const fromPO=(base.yellowRows||[]).map(row=>({
   id:row.id,name:row.name,category:row.yellowCategory,unit:row.unit,source:row.financeExtra?"Finance extra":row.officeRequirement?"Office requirement":"Saved PO",
   events:Object.fromEntries(Object.entries(row.events||{}).map(([eventId,x])=>[eventId,{qty:x.qty??null,halls:x.halls||[]}])),
   possibleDuplicate:!row.financeExtra&&!row.officeRequirement&&catalog.some(item=>yellowRowConflict(item,{name:row.name}))
  }));
  const handovers=new Map(),receipts=receiptMap||new Map();
  for(let i=0;i<eventIds.length;i+=80){
   const ids=JSON.stringify(eventIds.slice(i,i+80));
   const h=await db.prepare("SELECT event_id,status,version FROM ops_blue_accessory_handover WHERE event_id IN (SELECT value FROM json_each(?))").bind(ids).all();
   for(const row of h.results||[])handovers.set(row.event_id,row);
   if(!receiptMap){const r=await db.prepare("SELECT * FROM ops_yellow_dispatch_receipts WHERE event_id IN (SELECT value FROM json_each(?))").bind(ids).all();for(const row of r.results||[])receipts.set(row.event_id,row);}
  }
  const rows=[...manual,...fromPO];
  const eventStatuses=await Promise.all(base.events.map(async e=>{
   const receipt=receipts.get(e.id),handover=handovers.get(e.id);
   const fingerprint=await yellowFingerprint(yellowPackingBasis(e,rows,handover,saved.filter(x=>x.eventId===e.id)));
   const blocked=!!(e.yellowFinanceWarnings?.length||e.officeWarnings?.length);
   let previous=null;try{previous=JSON.parse(receipt?.printed_quantities||"null");}catch{}
   return {...e,kitchenHandover:handover?.status||"Draft",yellowFingerprint:fingerprint,yellowDispatch:yellowReceiptStatus(fingerprint,receipt,blocked),yellowBlocked:blocked,yellowPrintedAt:receipt?.snapshot_printed_at||null,yellowQuantityChanges:dispatchQuantityChanges(previous,dispatchQuantitySnapshot(rows,e.id))};
  }));
 return {rows,eventStatuses,incomplete:base.incomplete===true};
}
export async function yellowRoute({request,db,session,access,kitchen,eventContext,canKitchenEdit,audit,blueView}){
 const url=new URL(request.url),path=url.pathname,method=request.method;
 const privileged=access.role==="OPM",editor=canKitchenEdit(session,access,kitchen);
 if(!privileged&&!kitchen)return error("ROLE_FORBIDDEN",403);
 if(path==="/api/ops/yellow/catalog"&&method==="GET")return out({ok:true,categories:YELLOW_CATEGORIES,items:await yellowCatalog(db)});
 const eventMatch=path.match(/^\/api\/ops\/yellow\/event\/([a-z0-9-]{1,64})$/i);
 if(eventMatch&&method==="GET"){
  const found=await eventContext(eventMatch[1]);
  if(!found)return error("EVENT_NOT_FOUND",404);
  const [items,saved,stamp]=await Promise.all([
   yellowCatalog(db),quantities(db,eventMatch[1]),
   db.prepare("SELECT status,version,note FROM ops_blue_accessory_handover WHERE event_id=?").bind(eventMatch[1]).first()
  ]);
  return out({ok:true,eventId:eventMatch[1],items,quantities:saved,sessions:(found.event.sessions||[]).map(s=>({name:s.name})),
   handover:stamp||{status:"Draft",version:0,note:""},editable:editor,canArchive:privileged&&editor});
 }
 if(path==="/api/ops/yellow/week"&&["GET","POST"].includes(method)){
  if(!privileged||method==="POST"&&!editor)return error("ROLE_FORBIDDEN",403);
  const base=await blueView(url.searchParams.get("week")||"");
  if(!base.ok)return out(base,base.status||400);
  if(method==="POST"&&!base.canEdit)return error("ROLE_FORBIDDEN",403);
  const {rows,eventStatuses}=await yellowDispatchSnapshot(db,base);
  if(method==="POST"){
   let x;try{x=await request.json()}catch{return error("INVALID_JSON");}
   const e=eventStatuses.find(e=>e.id===x?.eventId);
   if(!e||!["prepare","printed"].includes(x?.action)||x.fingerprint!==e.yellowFingerprint)return error("REVISION_CONFLICT",409);
   if(!await eventContext(e.id))return error("EVENT_NOT_FOUND",404);
   if(e.yellowBlocked)return error(e.officeWarnings?.length?"OFFICE_REQUIREMENTS_REVIEW_REQUIRED":"FINANCE_WAREHOUSE_REVIEW_REQUIRED",409);
   if(x.action==="printed"){
    if(!["Prepared","Printed"].includes(e.yellowDispatch))return error("PREPARE_YELLOW_FIRST",409);
    const r=await db.prepare("UPDATE ops_yellow_dispatch_receipts SET printed_at=unixepoch(),printed_by=?,last_printed_fingerprint=fingerprint,printed_quantities=?,snapshot_printed_at=unixepoch() WHERE event_id=? AND fingerprint=?").bind(session.id,JSON.stringify(dispatchQuantitySnapshot(rows,e.id)),e.id,e.yellowFingerprint).run();
    if(!r.meta?.changes)return error("REVISION_CONFLICT",409);
   }else{
    if(x.reviewed!==true)return error("CONFIRM_YELLOW_REVIEW",422);
    await db.prepare("INSERT INTO ops_yellow_dispatch_receipts(event_id,fingerprint,prepared_at,prepared_by) VALUES(?,?,unixepoch(),?) ON CONFLICT(event_id) DO UPDATE SET fingerprint=excluded.fingerprint,prepared_at=excluded.prepared_at,prepared_by=excluded.prepared_by,printed_at=CASE WHEN fingerprint=excluded.fingerprint THEN printed_at ELSE NULL END,printed_by=CASE WHEN fingerprint=excluded.fingerprint THEN printed_by ELSE NULL END").bind(e.id,e.yellowFingerprint,session.id).run();
   }
   await audit(db,e.id,"yellow-dispatch",e.id,x.action,session.id,{fingerprint:e.yellowFingerprint});
   return out({ok:true});
  }
  return out({ok:true,week:base.week,weekEnd:base.weekEnd,events:eventStatuses,canEdit:base.canEdit,
   categories:YELLOW_CATEGORIES,rows,inventoryAlerts:base.inventoryAlerts||[],financeInventoryUnmatched:base.financeInventoryUnmatched||[],officeInventoryUnmatched:base.officeInventoryUnmatched||[],
   note:"PO, Kitchen and Office requirements retain separate source identities. Review matching records before dispatch."});
 }
 if(method!=="POST")return error("NOT_FOUND",404);
 if(!editor)return error("ROLE_FORBIDDEN",403);
 let x;try{x=await request.json()}catch{return error("INVALID_JSON")}
 if(path==="/api/ops/yellow/item"){
  if(x?.action==="archive"){
   if(!privileged||!/^YEL-[a-f0-9-]{36}$/i.test(x.id||""))return error("ROLE_FORBIDDEN",403);
   const result=await db.prepare("UPDATE ops_blue_accessories SET active=0,updated_at=unixepoch() WHERE item_id=? AND active=1 AND NOT EXISTS(SELECT 1 FROM ops_blue_accessory_qty WHERE item_id=ops_blue_accessories.item_id)").bind(x.id).run();
   if(!result.meta?.changes)return error("YELLOW_ITEM_IN_USE",409);
   await audit(db,"","yellow-item",x.id,"archived",session.id,{});return out({ok:true,itemId:x.id});
  }
  if(!textOk(x?.name,160)||!YELLOW_CATEGORIES.includes(x.category)||!textOk(x.unit,32))
   return error("INVALID_YELLOW_ITEM");
  const catalog=await manualItems(db);
  if(catalog.some(p=>p.id!==x.id&&normalize(p.name)===normalize(x.name)&&p.category===x.category))
   return error("YELLOW_ITEM_ALREADY_EXISTS",409);
  let itemId=x.id;
  if(itemId){
   if(!/^YEL-[a-z0-9-]{1,40}$/i.test(itemId))return error("ONLY_CUSTOM_ITEMS_EDITABLE",403);
   const prior=await db.prepare("SELECT item_id FROM ops_blue_accessories WHERE item_id=? AND active=1").bind(itemId).first();
   if(!prior)return error("UNKNOWN_YELLOW_ITEM",404);
   const changed=await db.prepare("UPDATE ops_blue_accessories SET item_name=?,department=?,unit=?,updated_at=unixepoch() WHERE item_id=? AND active=1 AND ((unit=? AND department=?) OR NOT EXISTS(SELECT 1 FROM ops_blue_accessory_qty WHERE item_id=ops_blue_accessories.item_id))")
    .bind(x.name.trim(),x.category,x.unit.trim(),itemId,x.unit.trim(),x.category).run();
   if(!changed.meta?.changes)return error("YELLOW_ITEM_IN_USE",409);
  }else{
   itemId="YEL-"+crypto.randomUUID();
   await db.prepare("INSERT INTO ops_blue_accessories(item_id,item_name,department,unit) VALUES(?,?,?,?)")
    .bind(itemId,x.name.trim(),x.category,x.unit.trim()).run();
  }
  await audit(db,"","yellow-item",itemId,x.id?"edited":"created",session.id,{category:x.category,name:x.name});
  return out({ok:true,itemId},x.id?200:201);
 }
 if(path==="/api/ops/yellow/quantity"){
  const found=await eventContext(x?.eventId||"");
  if(!found)return error("EVENT_NOT_FOUND",404);
  if(!idOk(x.itemId)||!textOk(x.session,48)||!qtyOk(x.quantity)||!whole(x.expectedRevision))
   return error("INVALID_YELLOW_QUANTITY");
  if(!(found.event.sessions||[]).some(s=>s.name===x.session))return error("UNKNOWN_SESSION",422);
  const catalog=await yellowCatalog(db),item=catalog.find(i=>i.id===x.itemId);
  if(!item)return error("UNKNOWN_YELLOW_ITEM",404);
  if(item.id.startsWith("YPR-")){
   // Product master is canonical; only create a lightweight quantity reference.
   await db.prepare("INSERT OR IGNORE INTO ops_blue_accessories(item_id,item_name,department,product_sku,unit) VALUES(?,?,?,?,?)")
    .bind(item.id,item.name,item.category,item.productSku,item.unit).run();
  }
  const result=await db.prepare(
   "INSERT INTO ops_blue_accessory_qty(event_id,item_id,session_name,quantity,revision,updated_by) VALUES(?,?,?,?,1,?) "+
   "ON CONFLICT(event_id,item_id,session_name) DO UPDATE SET quantity=excluded.quantity,revision=revision+1,updated_by=excluded.updated_by,updated_at=unixepoch() WHERE revision=?"
  ).bind(x.eventId,x.itemId,x.session,x.quantity,session.id,x.expectedRevision).run();
  if(!result.meta?.changes)return error("REVISION_CONFLICT",409);
  await audit(db,x.eventId,"yellow-quantity",x.itemId,"saved",session.id,{session:x.session,quantity:x.quantity});
  return out({ok:true,revision:x.expectedRevision+1});
 }
 if(path==="/api/ops/yellow/handover"){
  const found=await eventContext(x?.eventId||"");
  if(!found)return error("EVENT_NOT_FOUND",404);
  if(!["Draft","Ready for Operations","Changes Requested"].includes(x.status)||typeof x.note!=="string"||x.note.length>500)
   return error("INVALID_YELLOW_HANDOVER");
  await db.prepare("INSERT INTO ops_blue_accessory_handover(event_id,status,version,reviewed_by,note) VALUES(?,?,1,?,?) "+
   "ON CONFLICT(event_id) DO UPDATE SET status=excluded.status,version=version+1,reviewed_by=excluded.reviewed_by,note=excluded.note,reviewed_at=unixepoch()")
   .bind(x.eventId,x.status,session.id,x.note).run();
  await audit(db,x.eventId,"yellow-handover",x.eventId,"status",session.id,{status:x.status});
  return out({ok:true,status:x.status});
 }
 return error("NOT_FOUND",404);
}
