import {sheetThaliLines} from "./public/session-service.mjs";

// Recompute from saved meals on each read. Consume matching deliveries once,
// even with multiple meals in the same hall. Keep manual extras additive.
export function thaliWarehouseDemand(event,yellow){
 const allocations=[],warnings=[],key=x=>String(x||"").trim().toLowerCase();
 const deliveries=(event.cclg?.deliveries||[]).filter(d=>d.order>0).map(d=>({...d,left:d.order*d.pack}));
 for(const s of event.sessions||[])for(const {name,qty} of sheetThaliLines(s)){
  const hall=s.hall||event.hall||"",matches=yellow.filter(p=>p.productId&&key(p.name)===key(name)&&/^(each|ea|piece|pc)$/i.test(p.unit));
  if(matches.length!==1){warnings.push({name,status:"Review Yellow product mapping for "+s.name});continue;}
  const item=matches[0];
  let quantity=qty;
  for(const d of deliveries){
   if(!d.left||d.hall&&key(d.hall)!==key(hall))continue;
   const line=d.lineKey?event.cclg.extraLines?.find(l=>l.key===d.lineKey):event.cclg.lines?.[d.id];
   if(!(line?.sku&&String(line.sku)===String(item.productSku))&&
    ![d.name,d.variety,[d.variety,d.name].join(" "),[d.variety,d.id].join(" ")].some(x=>key(x)===key(name)))continue;
   const used=Math.min(d.left,quantity);quantity-=used;d.left-=used;
  }
  if(quantity)allocations.push({key:JSON.stringify(["sheet-thali",event.id,item.id,s.name,hall]),zone:"YELLOW",itemId:item.id,name:item.name,category:item.category,productId:item.productId,unit:item.unit,pack:1,quantity,hall,session:s.name,sheetThali:true});
 }
 return {allocations,warnings};
}
import {yellowCatalog} from "./yellow-ops.mjs";
// Explicit additional quantities only: source identity does not depend on qty.
// Keep a separate packing line, never merge into an issued purchase order.
export function officeWarehouseDemand(rows,event,catalogue){
 const allocations=[],warnings=[],seen=new Set();
 const halls=new Set([event.hall,...(event.sessions||[]).map(s=>s.hall)].filter(Boolean));
 for(const r of rows||[]){
  const custom=!r.itemId&&["BLUE","YELLOW"].includes(r.zone)&&typeof r.name==="string"&&r.name.trim()&&typeof r.unit==="string"&&r.unit.trim();
  const nameKey=String(r.name||"").trim().toLowerCase().replace(/\s+/g," "),unitKey=String(r.unit||"").trim().toLowerCase();
  const item=custom?{id:"office-custom:"+encodeURIComponent(JSON.stringify([r.zone,nameKey,unitKey])),name:r.name.trim(),category:"Office requirements",unit:r.unit.trim(),pack:1,custom:true}:catalogue.find(x=>x.zone===r.zone&&x.id===r.itemId);
  const key=JSON.stringify([event.id,r.zone,r.itemId||(custom?nameKey:r.name),r.session||"",r.hall||""]);
  if(seen.has(key)){warnings.push({name:r.name,status:"Duplicate additional requirement"});continue;}seen.add(key);
  if(!item||!Number.isSafeInteger(r.qty)||r.qty<=0||r.qty>1000000||r.unit!==item.unit||r.hall&&!halls.has(r.hall)||r.session&&!(event.sessions||[]).some(s=>s.name===r.session&&(!r.hall||r.hall===(s.hall||event.hall)))){
   warnings.push({name:r.name,status:"Review unmapped item, unit or allocation"});continue;
  }
  allocations.push({key,zone:r.zone,itemId:item.id,name:item.name,category:item.category,...(item.custom?{custom:true}:{}),productId:item.productId||null,unit:item.unit,pack:Number(item.pack)||1,quantity:r.qty,hall:r.hall||((event.sessions||[]).find(s=>s.name===r.session)?.hall||"")||event.hall||"",session:r.session||""});
 }
 return {allocations,warnings};
}
export async function readOfficeWarehouseDemand(db,events,blueCatalogue){
 const entries=new Map();
 if(!events.length)return entries;
 const yellow=await yellowCatalog(db);
 const catalogue=[...blueCatalogue.map(x=>({...x,zone:"BLUE"})),...yellow.map(x=>({...x,zone:"YELLOW",pack:1}))];
 for(let i=0;i<events.length;i+=50){
  const group=events.slice(i,i+50),ids=group.map(e=>e.id);
  const result=await db.prepare("SELECT event_id,revision,payload FROM r22_kitchen_requirements WHERE event_id IN ("+ids.map(()=>"?").join(",")+")").bind(...ids).all();
  for(const e of group){
   const row=(result.results||[]).find(r=>r.event_id===e.id);
   const automatic=thaliWarehouseDemand(e,yellow);
   if(!row&&!automatic.allocations.length&&!automatic.warnings.length)continue;
   const entry=officeWarehouseDemand(row?JSON.parse(row.payload):[],e,catalogue);
   entry.allocations.push(...automatic.allocations);
   entry.warnings.push(...automatic.warnings);
   entries.set(e.id,{...entry,revision:row?.revision||0});
  }
 }
 return entries;
}
export function officeDispatchRows(entries,zone){
 const result=[],customRows=new Map();
 for(const [eventId,entry] of entries)for(const a of entry.allocations.filter(x=>x.zone===zone)){
  const halls=a.hall?[{hall:a.hall,qty:a.quantity}]:[];
  if(a.custom||a.sheetThali){
   let row=customRows.get(a.itemId);
   if(!row){row={id:a.sheetThali?"sheet-"+a.itemId:a.itemId,name:a.name+(a.sheetThali?" · Event Sheet":" · Custom"),category:"Office requirements",unit:a.unit,pack:1,stockTracked:false,officeRequirement:true,events:{}};customRows.set(a.itemId,row);result.push(row);}
   const line=row.events[eventId]||={qty:0,sourceQty:0,halls:[],sourceHalls:[],picked:0,topup:0,topupKnown:false};
   line.qty+=a.quantity;line.sourceQty+=a.quantity;line.halls.push(...halls);line.sourceHalls.push(...halls);
   continue;
  }
  result.push({id:"office-requirement:"+encodeURIComponent(a.key),name:a.name+" · Additional requirement",category:"Office requirements",unit:a.unit,pack:a.pack,stockTracked:false,officeRequirement:true,events:{[eventId]:{qty:a.quantity,sourceQty:a.quantity,halls,sourceHalls:halls,picked:0,topup:0,topupKnown:false}}});
 }
 return result;
}

 // Canonical Blue quantities consume the same allocation and stock balance
 // as saved PO rows. Keep the source register authoritative and read-only.
export function officeBlueAllocation(entry){
 return (entry?.allocations||[]).filter(a=>a.zone==="BLUE").map(a=>({key:a.key,item:{id:a.itemId,name:a.name,category:a.category,unit:a.unit,pack:a.pack,officeZone:a.custom?"BLUE":undefined},qty:a.quantity,hall:a.hall}));
}

/** A linked PO's live supplemental warehouse schedule. This is a projection,
 * never a second set of stock demand or an external supplier order. */
export function officePOSupplement(entry){
 const rows=(entry?.allocations||[]).map(a=>({key:a.key,zone:a.zone,itemId:a.itemId,name:a.name,unit:a.unit,pack:a.pack,quantity:a.quantity,hall:a.hall,session:a.session}));
 return {revision:entry?.revision||0,rows,warnings:entry?.warnings||[]};
}

/** Count only explicit Yellow product references in verified individual units.
 * Other packing requirements remain visible for manual inventory review. */
export function officeEquipmentStockDemand(entries,inventory){
 const demand=[],unmatched=[],seen=new Set();
 for(const [eventId,entry] of entries)for(const a of entry.allocations||[]){
  if(a.zone!=="YELLOW"||seen.has(a.key))continue;
  seen.add(a.key);
  const productId=String(a.productId||""),id="office-requirement:"+encodeURIComponent(a.key);
  const pieceUnit=/^(?:each|ea|unit|units|piece|pieces|pc|pcs)$/i.test(String(a.unit||"").trim());
  const reason=!/^\d+$/.test(productId)||a.itemId!=="YPR-"+productId?"No exact inventory product reference":!Object.hasOwn(inventory,productId)?"Inventory not counted":!pieceUnit||a.pack!==1||!Number.isSafeInteger(a.quantity)||a.quantity<=0?"Confirm individual-piece conversion":"";
  if(reason){unmatched.push({eventId,id,name:a.name,quantity:a.quantity,unit:a.unit,reason});continue;}
  demand.push({eventId,extraId:id,productId,quantity:a.quantity});
 }
 return {demand,unmatched};
}
