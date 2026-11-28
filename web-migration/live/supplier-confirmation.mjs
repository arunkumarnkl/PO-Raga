import {sha256Hex} from "./auth.mjs";
import {defaultCCLGLogistics,isWarehouseBlueRoute} from "./public/cclg-engine.mjs";
const kinds=["CCLG","Linen","Furniture","Ice"];
const norm=s=>String(s??"").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/g," ").trim();
const digest=value=>sha256Hex(JSON.stringify(value));
const external=s=>typeof s==="string"&&s.trim()&&!["venue provided","unassigned"].includes(norm(s))&&!isWarehouseBlueRoute(s);
export async function currentSupplierOrders(event,venue,vendors){
 const out=[];
 for(const kind of kinds){
  const order=event[kind.toLowerCase()];
  if(!order?.finalised||(order.routingUpdates||[]).length)continue;
  const logistics=defaultCCLGLogistics(event,venue||{},order.logistics);
  const deliveries=order.deliveries||[];
  for(const source of new Set(deliveries.filter(d=>Number(d.qty)>0&&external(d.source)).map(d=>d.source))){
   const matches=vendors.filter(v=>norm(v.vendor_name)===norm(source));
   if(matches.length!==1||!matches[0].id)continue;
   const supplierKey=String(matches[0].id),matching=deliveries.filter(d=>norm(d.source)===norm(source));
   const lines=matching.map(d=>d.name+(d.variety?" ("+d.variety+")":"")+" · "+d.hall+" · "+(d.pack>1?d.order+" crate(s) × "+d.pack+" ("+d.qty+" required)":d.order+" units"));
   // Same current-order key as planning-mail.mjs; do not infer historical submissions.
   const orderKey=await digest([event.no||event.id,event.date,venue?.name||"",logistics,lines]);
   const dispatchKey="cclg:"+await digest([[event.id],supplierKey,orderKey]);
   const orderHash=await digest(["supplier-confirmation-v1",kind,event.id,event.venueId,supplierKey,orderKey,matching]);
   if(!out.some(x=>x.kind===kind&&x.supplierKey===supplierKey))out.push({kind,supplierKey,supplier:String(matches[0].vendor_name),orderHash,dispatchKey});
  }
 }
 return out;
}
export async function supplierConfirmationView(db,eventId,orders){
 const result=[];
 for(const order of orders){
  const [record,mail]=await Promise.all([
   db.prepare("SELECT revision,status,evidence FROM ops_supplier_confirmation WHERE event_id=? AND kind=? AND supplier_key=? AND order_hash=?").bind(eventId,order.kind,order.supplierKey,order.orderHash).first(),
   orders.filter(o=>o.dispatchKey===order.dispatchKey).length===1?db.prepare("SELECT state FROM po_mail_dispatch WHERE dispatch_key=?").bind(order.dispatchKey).first():Promise.resolve(null)
  ]);
  const {dispatchKey,...safe}=order;
  result.push({...safe,revision:record?.revision||0,status:record?.status==="confirmed"?"confirmed":record?.status==="revoked"?"revoked":"not-recorded",evidence:record?.evidence||"",mailState:orders.filter(o=>o.dispatchKey===order.dispatchKey).length!==1?"ambiguous":mail?.state==="submitted"?"submitted":mail?.state==="pending"?"pending-review":"not-recorded"});
 }
 return result;
}
export function cleanSupplierConfirmation(input){
 if(!input||typeof input!=="object"||Array.isArray(input)||Object.keys(input).length!==6||!["kind","supplierKey","orderHash","expectedRevision","action","evidence"].every(k=>Object.hasOwn(input,k)))return null;
 if(!kinds.includes(input.kind)||typeof input.supplierKey!=="string"||!input.supplierKey.length||input.supplierKey.length>128||typeof input.orderHash!=="string"||!/^[a-f0-9]{64}$/.test(input.orderHash)||!Number.isSafeInteger(input.expectedRevision)||input.expectedRevision<0||input.expectedRevision>=2147483647||!["confirm","revoke"].includes(input.action)||input.action==="revoke"&&!input.expectedRevision||typeof input.evidence!=="string"||input.evidence.length>500||!input.evidence.trim()||/[\x00-\x1f\x7f]/.test(input.evidence))return null;
 return {...input,evidence:input.evidence.trim()};
}
export async function saveSupplierConfirmation(db,{eventId,orders,input,planningRevision,actor}){
 const v=cleanSupplierConfirmation(input);
 if(!v)return {ok:false,error:"INVALID_SUPPLIER_CONFIRMATION",status:422};
 if(orders.filter(o=>o.kind===v.kind&&o.supplierKey===v.supplierKey&&o.orderHash===v.orderHash).length!==1)return {ok:false,error:"SUPPLIER_ORDER_CHANGED",status:409};
 const rev=v.expectedRevision+1,status=v.action==="confirm"?"confirmed":"revoked";
 const write=db.prepare("INSERT INTO ops_supplier_confirmation(event_id,kind,supplier_key,order_hash,revision,status,evidence,updated_by) SELECT ?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM weekly_planning_state WHERE singleton=1 AND revision=?) AND (?=0 OR EXISTS(SELECT 1 FROM ops_supplier_confirmation WHERE event_id=? AND kind=? AND supplier_key=? AND order_hash=? AND revision=?)) ON CONFLICT(event_id,kind,supplier_key,order_hash) DO UPDATE SET revision=excluded.revision,status=excluded.status,evidence=excluded.evidence,updated_by=excluded.updated_by,updated_at=unixepoch() WHERE ops_supplier_confirmation.revision=?").bind(eventId,v.kind,v.supplierKey,v.orderHash,rev,status,v.evidence,actor,planningRevision,v.expectedRevision,eventId,v.kind,v.supplierKey,v.orderHash,v.expectedRevision,v.expectedRevision);
 const audit=db.prepare("INSERT INTO ops_operations_audit(id,event_id,record_type,record_id,action,payload,actor_id) SELECT ?,?,?,?,?,?,? WHERE changes()=1").bind(crypto.randomUUID(),eventId,"supplier-confirmation",v.kind+":"+v.supplierKey,v.action,JSON.stringify({revision:rev,orderHash:v.orderHash,evidence:v.evidence}),actor);
 const [result]=await db.batch([write,audit]);
 return result.meta?.changes?{ok:true,revision:rev}:{ok:false,error:"REVISION_CONFLICT",status:409};
}

/** Current supplier tasks, including unresolved routes which must never be treated as confirmed. */
export async function supplierTaskSource(event,venue,vendors){
 const orders=await currentSupplierOrders(event,venue,vendors),unresolved=[];
 for(const kind of kinds){
  const order=event[kind.toLowerCase()];
  if(!order?.finalised||(order.routingUpdates||[]).length)continue;
  for(const line of order.deliveries||[]){
   if(!(Number(line.qty)>0))continue;
   const source=line.source,n=norm(source);
   if(n==="venue provided"||isWarehouseBlueRoute(source))continue;
   const matches=vendors.filter(v=>norm(v.vendor_name)===n);
   if(!n||n==="unassigned"||matches.length!==1||!matches[0].id||!orders.some(o=>o.kind===kind&&o.supplierKey===String(matches[0].id))){
    if(!unresolved.includes(kind))unresolved.push(kind);
   }
  }
 }
 return {eventId:event.id,orders,unresolved};
}
export async function readSupplierTaskStates(db,sources){
 const current=sources.flatMap(s=>s.orders.map(o=>({eventId:s.eventId,...o})));
 if(!current.length)return new Map(sources.map(s=>[s.eventId,{orders:[],unresolved:s.unresolved}]));
 // Query exact current tuples in small bounded chunks; do not load private evidence or old history.
 const confirmations=new Map(),receipts=new Map(),tuple=(eventId,kind,supplierKey,orderHash)=>JSON.stringify([eventId,kind,supplierKey,orderHash]);
 for(let i=0;i<current.length;i+=100){
  const batch=current.slice(i,i+100);
  const [records,mail]=await Promise.all([
   db.prepare("SELECT c.event_id,c.kind,c.supplier_key,c.order_hash,c.status FROM ops_supplier_confirmation c JOIN json_each(?) j ON c.event_id=json_extract(j.value,'$.eventId') AND c.kind=json_extract(j.value,'$.kind') AND c.supplier_key=json_extract(j.value,'$.supplierKey') AND c.order_hash=json_extract(j.value,'$.orderHash')").bind(JSON.stringify(batch.map(({eventId,kind,supplierKey,orderHash})=>({eventId,kind,supplierKey,orderHash})))).all(),
   db.prepare("SELECT dispatch_key,state FROM po_mail_dispatch WHERE dispatch_key IN (SELECT value FROM json_each(?))").bind(JSON.stringify([...new Set(batch.map(o=>o.dispatchKey))])).all()
  ]);
  for(const row of records.results||[])confirmations.set(tuple(row.event_id,row.kind,row.supplier_key,row.order_hash),row.status);
  for(const row of mail.results||[])receipts.set(row.dispatch_key,row.state);
 }
 const result=new Map();
 for(const source of sources){
  const orders=source.orders.map(o=>{
   const status=confirmations.get(tuple(source.eventId,o.kind,o.supplierKey,o.orderHash))||"not-recorded",mail=receipts.get(o.dispatchKey);
   return {kind:o.kind,supplierKey:o.supplierKey,supplier:o.supplier,status,mailState:source.orders.filter(x=>x.dispatchKey===o.dispatchKey).length!==1?"ambiguous":mail==="submitted"?"submitted":mail==="pending"?"pending-review":"not-recorded"};
  });
  result.set(source.eventId,{orders,unresolved:source.unresolved});
 }
 return result;
}
