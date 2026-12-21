import {kitchenBlueCatalogue,kitchenLinkedUnitView} from './weekly-planning.mjs';
import {yellowCatalog} from './yellow-ops.mjs';
const cleanText=(v,max)=>typeof v==='string'&&v.length<=max&&!/[<>\x00-\x1f]/.test(v)?v.trim():null;
export function cleanKitchenRequirements(input,catalogue,event){
 if(!Array.isArray(input)||input.length>200)throw Error('Enter up to 200 requirements');
 const sessions=event.sessions||[],seen=new Set();
 return input.map(row=>{
  if(!row||!['BLUE','YELLOW','REVIEW'].includes(row.zone)||!Number.isSafeInteger(row.qty)||row.qty<1||row.qty>1000000)throw Error('Choose a zone and positive whole quantity');
  const session=cleanText(row.session??'',48),hall=cleanText(row.hall??'',100);
  if(session===null||hall===null||session&&!sessions.some(s=>s.name===session))throw Error('Choose a valid session');
  const allowedHalls=new Set([event.hall,...sessions.filter(s=>!session||s.name===session).map(s=>s.hall)].filter(Boolean));
  if(hall&&!allowedHalls.has(hall))throw Error('Choose a valid hall');
  const itemId=cleanText(row.itemId??'',180);
  if(itemId===null)throw Error('Invalid item');
  const item=itemId?catalogue.find(x=>x.zone===row.zone&&x.id===itemId):null;
  if(itemId&&!item)throw Error('Catalogue item no longer available — remove or select again');
  if(row.zone==='REVIEW'&&itemId)throw Error('Unmapped requests must not specify a catalogue item');
  const name=item?item.name:cleanText(row.name,160),unit=item?item.unit:cleanText(row.unit,32);
  if(!name||!unit)throw Error('Enter custom item name and unit');
  if(/\bgarnish(?:es)?\b/i.test(name+' '+(item?.category||'')))throw Error('Garnishes are excluded from Kitchen requirements');
  if(!item&&catalogue.some(x=>(row.zone==='REVIEW'||x.zone===row.zone)&&x.name.trim().toLowerCase()===name.toLowerCase()))throw Error('Select the existing catalogue item instead of duplicating it');
  const key=JSON.stringify([row.zone,itemId||name.toLowerCase(),session,hall]);
  if(seen.has(key))throw Error('Duplicate requirement — edit its quantity instead');seen.add(key);
  return {zone:row.zone,itemId,name,unit,qty:row.qty,session,hall,...(!item&&row.zone!=='REVIEW'&&row.eventOnly===true?{eventOnly:true}:{})};
 });
}
// Saved Yellow quantities share the existing catalogue identifiers. Keep them
// separate from linked PO allocations so the planner can review overlaps.
export async function kitchenRequirementLinks(db,event){
 const [po,yellow,qty]=await Promise.all([kitchenLinkedUnitView(db,event),yellowCatalog(db),db.prepare("SELECT item_id AS itemId,session_name AS session,quantity FROM ops_blue_accessory_qty WHERE event_id=?").bind(event.id).all()]);
 const catalog=new Map(yellow.map(x=>[x.id,x])),rows=new Map();
 for(const x of qty.results||[]){const item=catalog.get(x.itemId);if(!item||!Number.isSafeInteger(x.quantity)||x.quantity<=0)continue;
  if(!rows.has(item.id))rows.set(item.id,{id:item.id,zone:"YELLOW",name:item.name,unit:item.unit,pack:1,qty:0,halls:[],source:"Yellow Zone",review:false});
  const row=rows.get(item.id);row.qty+=x.quantity;const hall=(event.sessions||[]).find(v=>v.name===x.session)?.hall||event.hall||"";
  if(hall){const existing=row.halls.find(h=>h.hall===hall);if(existing)existing.qty+=x.quantity;else row.halls.push({hall,qty:x.quantity});}
 }
 return [...po,...rows.values()];
}
export async function kitchenRequirementsRoute({db,request,found,session,canEdit,plannerEdit}){
 const id=found.event.id;
 const result=(x,status=200)=>new Response(JSON.stringify(x),{status,headers:{'Content-Type':'application/json','Cache-Control':'private, no-store'}});
 if(request.method==='GET'&&new URL(request.url).searchParams.get('linked')==='1')return result({ok:true,eventId:id,linked:await kitchenRequirementLinks(db,found.event)});
 const existing=await db.prepare('SELECT revision,payload FROM r22_kitchen_requirements WHERE event_id=?').bind(id).first();
 const [blue,yellow,sheet,linked]=await Promise.all([kitchenBlueCatalogue(db),yellowCatalog(db),db.prepare('SELECT revision,status,planner_approved_at,client_approved_at FROM ops_event_sheet WHERE event_id=?').bind(id).first(),kitchenRequirementLinks(db,found.event)]);
 const catalogue=[...blue.map(i=>({id:i.id,name:i.name,unit:i.unit,category:i.category,zone:'BLUE'})),...yellow.map(i=>({id:i.id,name:i.name,unit:i.unit,category:i.category,zone:'YELLOW'}))].filter(i=>!/\bgarnish(?:es)?\b/i.test(i.category+' '+i.name));
 const editable=canEdit&&(!plannerEdit||!!sheet&&sheet.status!=='Final'&&!sheet.planner_approved_at&&!sheet.client_approved_at);
 if(request.method==='GET')return result({ok:true,eventId:id,revision:existing?.revision||0,rows:existing?JSON.parse(existing.payload):[],linked,editable,canCreatePermanent:editable&&session.role==='Admin',catalogue:editable?catalogue:[],sessions:(found.event.sessions||[]).map(s=>({name:s.name,hall:s.hall||found.event.hall||''})),hall:found.event.hall||''});
 if(request.method!=='POST')return result({ok:false,error:'METHOD_NOT_ALLOWED'},405);
 if(!editable)return result({ok:false,error:'KITCHEN_REQUIREMENTS_READ_ONLY'},403);
 const raw=await request.text();if(raw.length>100000)return result({ok:false,error:'REQUEST_TOO_LARGE'},413);
 let input,rows;try{input=JSON.parse(raw);rows=cleanKitchenRequirements(input.rows,catalogue,found.event);}catch(e){return result({ok:false,error:e.message||'INVALID_REQUIREMENTS'},422);}
 const rev=existing?.revision||0;
 if(input.expectedRevision!==rev)return result({ok:false,error:'REQUIREMENTS_REVISION_CONFLICT'},409);
 const sql=`INSERT INTO r22_kitchen_requirements(event_id,revision,payload,updated_by)
 SELECT ?,1,?,? WHERE EXISTS(SELECT 1 FROM weekly_planning_state WHERE singleton=1 AND revision=?)
 AND (?=0 OR EXISTS(SELECT 1 FROM r22_kitchen_requirements WHERE event_id=? AND revision=?))
 AND (?=0 OR EXISTS(SELECT 1 FROM ops_event_sheet WHERE event_id=? AND revision=? AND status<>'Final' AND planner_approved_at IS NULL AND client_approved_at IS NULL))
 ON CONFLICT(event_id) DO UPDATE SET payload=excluded.payload,revision=r22_kitchen_requirements.revision+1,updated_by=excluded.updated_by,updated_at=unixepoch()
 WHERE r22_kitchen_requirements.revision=?`;
 const save=db.prepare(sql).bind(id,JSON.stringify(rows),session.id,found.planningRevision,rev,id,rev,plannerEdit?1:0,id,sheet?.revision||0,rev);
 const log=db.prepare("INSERT INTO ops_operations_audit(id,event_id,record_type,record_id,action,payload,actor_id) SELECT ?,?,'kitchen-requirements',?,'saved',?,? WHERE changes()=1").bind(crypto.randomUUID(),id,id,JSON.stringify({revision:rev+1,count:rows.length}),session.id);
 const written=await db.batch([save,log]);
 if(written[0].meta?.changes!==1)return result({ok:false,error:'REQUIREMENTS_REVISION_CONFLICT'},409);
 return result({ok:true,revision:rev+1,rows});
}
