import {yellowCatalog} from "./yellow-ops.mjs";
const categories=new Set(["Tea, coffee & creams","Canapé & Service Accessories"]);
export function miseCell(rows=[],pack=null){
 return {quantity:pack?.prepareQty!=null?pack.prepareQty:rows.some(r=>r.quantity!=null)?rows.reduce((n,r)=>n+(r.quantity??0),0):null,packOverride:pack?.prepareQty!=null,rows};
}
export function miseBasis(event,items,quantities,packs,sheetRevision){
 const sorted=(a,key)=>[...a].sort((x,y)=>key(x).localeCompare(key(y)));
 return JSON.stringify([event.id,event.date,event.venueId,event.hall,event.sessions,sheetRevision,sorted(items,x=>x.zone+"|"+x.id).map(x=>[x.zone,x.id,x.name,x.unit]),sorted(quantities,x=>x.zone+"|"+x.itemId+"|"+x.session).map(x=>[x.zone,x.itemId,x.session,x.quantity,x.revision]),sorted(packs,x=>x.itemId).map(x=>[x.itemId,x.required,x.prepareQty,x.reason])]);
}
const fingerprint=async v=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(v)))).map(x=>x.toString(16).padStart(2,"0")).join("");
export async function miseEnPlaceRoute({request,db,session,events,planningRevision,venues,canEdit,isVisible}){
 const u=new URL(request.url),method=request.method,week=u.searchParams.get("week")||"",date=new Date(week+"T12:00:00Z");
 const out=(v,status=200)=>new Response(JSON.stringify(v),{status,headers:{"Content-Type":"application/json","Cache-Control":"private, no-store"}});
 const fail=(error,status=422)=>out({ok:false,error},status);
 if(!["GET","POST"].includes(method))return fail("METHOD_NOT_ALLOWED",405);
 if(!/^\d{4}-\d{2}-\d{2}$/.test(week)||!Number.isFinite(+date)||date.toISOString().slice(0,10)!==week||date.getUTCDay()!==1)return fail("INVALID_WEEK");
 date.setUTCDate(date.getUTCDate()+7);const end=date.toISOString().slice(0,10);
 let input=null;
 if(method==="POST"){
  if(!canEdit)return fail("ROLE_FORBIDDEN",403);
  input=await request.json().catch(()=>null);
  if(!input||typeof input.eventId!=="string"||typeof input.completed!=="boolean"||!Number.isSafeInteger(input.expectedRevision)||typeof input.fingerprint!=="string")return fail("INVALID_COMPLETION");
 }
 const [catalog,yellow]=await Promise.all([db.prepare("SELECT item_id AS id,zone,department,item_name AS name,unit FROM ops_kitchen_items WHERE active=1 AND item_id NOT IN (SELECT source_kitchen_item_id FROM ops_blue_accessories WHERE source_kitchen_item_id IS NOT NULL) ORDER BY zone,department,item_name").all(),yellowCatalog(db)]);
 const items=[...(catalog.results||[]),...yellow.filter(x=>categories.has(x.category)).map(x=>({id:x.id,zone:"YELLOW",department:x.category,name:x.name,unit:x.unit}))];
 const keys=new Set(items.map(x=>x.zone+"|"+x.id)),byId=new Map(items.filter(x=>x.zone!=="YELLOW").map(x=>[x.id,x.zone])),result=[];
 const selected=events.filter(e=>e.date>=week&&e.date<end&&(!input||input.eventId===e.id));
 for(let offset=0;offset<selected.length;offset+=40){
  const batch=selected.slice(offset,offset+40),ids=batch.map(e=>e.id),q=ids.map(()=>"?").join(",");
  const [sheets,qty,yqty,packs,completion]=await Promise.all([
   db.prepare("SELECT event_id,status,revision FROM ops_event_sheet WHERE event_id IN ("+q+")").bind(...ids).all(),
   db.prepare("SELECT event_id,item_id AS itemId,session_name AS session,quantity,revision FROM ops_kitchen_session_qty WHERE event_id IN ("+q+")").bind(...ids).all(),
   db.prepare("SELECT event_id,item_id AS itemId,session_name AS session,quantity,revision FROM ops_blue_accessory_qty WHERE event_id IN ("+q+")").bind(...ids).all(),
   db.prepare("SELECT event_id,item_id AS itemId,required,prepare_qty AS prepareQty,override_reason AS reason FROM ops_kitchen_event_packing WHERE event_id IN ("+q+")").bind(...ids).all(),
   db.prepare("SELECT * FROM r22_mise_en_place_completion WHERE event_id IN ("+q+")").bind(...ids).all()
  ]);
  for(const e of batch){
   const sheet=(sheets.results||[]).find(x=>x.event_id===e.id);
   if(!isVisible(e,sheet))continue;
   const quantities=[...(qty.results||[]).filter(x=>x.event_id===e.id).map(x=>({...x,zone:byId.get(x.itemId)})),...(yqty.results||[]).filter(x=>x.event_id===e.id).map(x=>({...x,zone:"YELLOW"}))].filter(x=>keys.has(x.zone+"|"+x.itemId));
   const eventPacks=(packs.results||[]).filter(x=>x.event_id===e.id&&byId.has(x.itemId));
   const hash=await fingerprint(miseBasis(e,items,quantities,eventPacks,sheet?.revision||0));
   let record=(completion.results||[]).find(x=>x.event_id===e.id),revision=record?.revision||0;
   if(input){
    if(input.expectedRevision!==revision||input.fingerprint!==hash||input.planningRevision!==planningRevision)return fail("MISE_REVISION_CONFLICT",409);
    const guard="EXISTS(SELECT 1 FROM weekly_planning_state WHERE singleton=1 AND revision=?) AND COALESCE((SELECT revision FROM ops_event_sheet WHERE event_id=?),0)=?";
    const args=[planningRevision,e.id,sheet?.revision||0];
    const write=record?db.prepare("UPDATE r22_mise_en_place_completion SET completed=?,fingerprint=?,revision=revision+1,updated_by=?,updated_at=unixepoch() WHERE event_id=? AND revision=? AND "+guard).bind(Number(input.completed),hash,session.id,e.id,revision,...args):db.prepare("INSERT OR IGNORE INTO r22_mise_en_place_completion(event_id,fingerprint,completed,revision,updated_by) SELECT ?,?,?,1,? WHERE "+guard).bind(e.id,hash,Number(input.completed),session.id,...args);
    const [saved]=await db.batch([write,db.prepare("INSERT INTO ops_operations_audit(id,event_id,record_type,record_id,action,payload,actor_id) SELECT ?,?,?,?,?,?,? WHERE changes()=1").bind(crypto.randomUUID(),e.id,"mise-en-place",e.id,input.completed?"completed":"reopened",JSON.stringify({fingerprint:hash}),session.id)]);
    if(!saved.meta?.changes)return fail("MISE_REVISION_CONFLICT",409);
    revision++;record={completed:Number(input.completed),fingerprint:hash};
   }
   const cells={};
   for(const item of items){
    const rows=quantities.filter(x=>x.zone===item.zone&&x.itemId===item.id).map(({session,quantity,revision})=>({session,quantity,revision})),pack=item.zone==="YELLOW"?null:eventPacks.find(x=>x.itemId===item.id);
    if(rows.length||pack?.prepareQty!=null)cells[item.zone+"|"+item.id]=miseCell(rows,pack);
   }
   result.push({id:e.id,no:e.no||"",date:e.date,venue:venues.find(v=>v.id===e.venueId)?.name||"",sessions:[...new Set((e.sessions||[]).map(s=>s.name).filter(Boolean))],cells,fingerprint:hash,revision,completed:record?.completed===1&&record.fingerprint===hash,stale:record?.completed===1&&record.fingerprint!==hash});
  }
 }
 if(input&&!result.length)return fail("EVENT_NOT_FOUND",404);
 return out({ok:true,week,planningRevision,canEdit,items,events:result.sort((a,b)=>a.date.localeCompare(b.date)||a.venue.localeCompare(b.venue))});
}
