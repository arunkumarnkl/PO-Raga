import {plannerOwnsEvent,eventSheetCreationOptions,createPlanningEventFromSheet} from "./weekly-planning.mjs";
import {can} from "./public/permissions.mjs";

const reply=(value,status=200)=>new Response(JSON.stringify(value),{status,headers:{"Content-Type":"application/json","Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}});
export const hubAccess=(session,access)=>Boolean(session&&!session.must_reset&&can(session,"planning")&&["OPM","GM","Planner"].includes(access?.role));
const allRecords=access=>["OPM","GM"].includes(access.role);
const str=(v,max)=>typeof v==="string"&&v.length<=max&&!/[\x00-\x1f]/.test(v)?v.trim():null;
export function cleanHubRecord(raw){
 if(!raw||typeof raw!=="object"||Array.isArray(raw))return null;
 const clientName=str(raw.clientName,120),email=str(raw.email,254),phone=str(raw.phone,40),title=str(raw.title,160),notes=typeof raw.notes==="string"&&raw.notes.length<=2000&&!/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(raw.notes)?raw.notes.trim():null,eventId=str(raw.eventId,64),date=str(raw.date,10),consentSource=str(raw.consentSource,250);
 if(!clientName||!title||email===null||phone===null||notes===null||eventId===null||date===null||consentSource===null)return null;
 if(email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return null;
 if(eventId&&!/^[a-z0-9][a-z0-9-]{0,63}$/i.test(eventId))return null;
 if(date&&(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date+"T12:00:00Z"))||new Date(date+"T12:00:00Z").toISOString().slice(0,10)!==date))return null;
 if(!["Enquiry","Proposal draft","Sent","Accepted","Closed"].includes(raw.status)||!["Not recorded","Granted","Declined","Withdrawn"].includes(raw.consent))return null;
 if(raw.consent!=="Not recorded"&&!consentSource)return null;
 if(!Number.isSafeInteger(raw.amountPence)||raw.amountPence<0||raw.amountPence>1000000000)return null;
 return {clientName,email,phone,title,notes,eventId,date,consentSource,status:raw.status,consent:raw.consent,amountPence:raw.amountPence};
}
async function visibleEvents(db,session,access){
 const row=await db.prepare("SELECT payload FROM weekly_planning_state WHERE singleton=1").first();
 const data=row?JSON.parse(row.payload):{};
 return (data.events||[]).filter(e=>allRecords(access)||plannerOwnsEvent(session,e));
}
const visibleRecord=(row,session,access)=>row&&(allRecords(access)||row.owner_id===session.id);
export async function hubRoute(request,env,session,csrfOkay,access){
 if(!hubAccess(session,access))return reply({ok:false,error:"HUB_ACCESS_DENIED"},403);
 const path=new URL(request.url).pathname,method=request.method,db=env.DB;
 const conversion=path.match(/^\/api\/hub\/records\/([0-9a-f-]{36})\/convert$/i);
 if(conversion){
  if(!can(session,"planning","edit")||!can(session,"eventSheets","add")||!["OPM","Planner"].includes(access.role))
   return reply({ok:false,error:"HUB_EDIT_DENIED"},403);
  const row=await db.prepare("SELECT * FROM hub_records WHERE id=?").bind(conversion[1]).first();
  if(!visibleRecord(row,session,access))return reply({ok:false,error:"NOT_FOUND"},404);
  const record=JSON.parse(row.payload);
  if(method==="GET"){
   const options=await eventSheetCreationOptions(db,session,access);
   if(!options.ok)return reply({ok:false,error:"EVENT_OPTIONS_UNAVAILABLE"},options.status||403);
   return reply({ok:true,options,revision:row.revision,eligible:record.status==="Accepted"&&!record.eventId});
  }
  if(method!=="POST")return reply({ok:false,error:"METHOD_NOT_ALLOWED"},405);
  if(!csrfOkay(request,session))return reply({ok:false,error:"CSRF_CHECK_FAILED"},403);
  if(!request.headers.get("Content-Type")?.toLowerCase().startsWith("application/json"))return reply({ok:false,error:"JSON_REQUIRED"},415);
  const body=await request.text();if(body.length>12000)return reply({ok:false,error:"BODY_TOO_LARGE"},413);
  let input;try{input=JSON.parse(body);}catch{return reply({ok:false,error:"INVALID_JSON"},400);}
  if(!Number.isSafeInteger(input.revision)||input.revision!==row.revision||record.status!=="Accepted"||record.eventId)
   return reply({ok:false,error:"HUB_CONVERSION_CONFLICT"},409);
  const details=input.details;
  if(!details||typeof details!=="object"||typeof details.title!=="string"||!details.title.trim()||details.title.length>100||
     !/^\d{4}-\d{2}-\d{2}$/.test(String(details.date||""))||!Array.isArray(details.sessions)||!details.sessions.length||
     typeof details.venueId!=="string"||!details.venueId)return reply({ok:false,error:"INVALID_EVENT_DETAILS"},422);
  // Only explicit, bounded event fields reach the existing Planning validation.
  const safe={title:details.title,date:details.date,venueId:details.venueId,hall:details.hall||"",
   eventType:details.eventType||"",sessions:details.sessions};
  const result=await createPlanningEventFromSheet(db,session,access,safe,{commit:async({next,planningRevision,planningStatement,sheetStatement})=>{
   await db.batch([
    db.prepare("INSERT INTO hub_event_conversions(record_id,event_id,record_revision,planning_revision,created_by,created_at) VALUES(?,?,?,?,?,?)")
     .bind(row.id,next.id,row.revision,planningRevision,session.id,Math.floor(Date.now()/1000)),
    planningStatement,sheetStatement,
    db.prepare("UPDATE hub_records SET payload=json_set(payload,'$.eventId',?),revision=revision+1,updated_at=? WHERE id=?")
     .bind(next.id,Math.floor(Date.now()/1000),row.id),
    db.prepare("INSERT INTO hub_record_audit(id,record_id,actor_id,action,created_at) VALUES(?,?,?,?,?)")
     .bind(crypto.randomUUID(),row.id,session.id,"event_created",Math.floor(Date.now()/1000))
   ]);
  }});
  if(!result.ok){
   if(/HUB_CONVERSION_CONFLICT|UNIQUE constraint/i.test(String(result.error)))return reply({ok:false,error:"HUB_CONVERSION_CONFLICT"},409);
   if(result.error==="POTENTIAL_DUPLICATE_EVENT")return reply({ok:false,error:result.error,message:result.message},409);
   return reply({ok:false,error:"EVENT_CREATION_FAILED"},result.status===403?403:422);
  }
  return reply({ok:true,eventId:result.id,eventNo:result.eventNo},201);
 }
 const match=path.match(/^\/api\/hub\/records\/([0-9a-f-]{36})$/i);
 if(path!=="/api/hub/records"&&!match)return reply({ok:false,error:"NOT_FOUND"},404);
 if(method==="GET"&&!match){
  const offset=Number(new URL(request.url).searchParams.get("offset")||0);
  if(!Number.isSafeInteger(offset)||offset<0||offset>100000)return reply({ok:false,error:"INVALID_OFFSET"},422);
  const rows=await db.prepare("SELECT * FROM hub_records WHERE (?=1 OR owner_id=?) ORDER BY updated_at DESC,id DESC LIMIT 101 OFFSET ?").bind(allRecords(access)?1:0,session.id,offset).all();
  const page=rows.results||[];
  const events=await visibleEvents(db,session,access);
  return reply({ok:true,nextOffset:page.length>100?offset+100:null,records:page.slice(0,100).map(r=>({id:r.id,revision:r.revision,...JSON.parse(r.payload)})),events:events.map(e=>({id:e.id,no:e.no,title:e.title,date:e.date}))});
 }
 if(!((method==="POST"&&!match)||(method==="PATCH"&&match)))return reply({ok:false,error:"METHOD_NOT_ALLOWED"},405);
 if(!can(session,"planning","edit"))return reply({ok:false,error:"HUB_EDIT_DENIED"},403);
 if(!csrfOkay(request,session))return reply({ok:false,error:"CSRF_CHECK_FAILED"},403);
 if(!request.headers.get("Content-Type")?.toLowerCase().startsWith("application/json"))return reply({ok:false,error:"JSON_REQUIRED"},415);
 const content=await request.text();
 if(content.length>12000)return reply({ok:false,error:"BODY_TOO_LARGE"},413);
 let input;try{input=JSON.parse(content);}catch{return reply({ok:false,error:"INVALID_JSON"},400);}
 const data=cleanHubRecord(input?.record);
 if(!data)return reply({ok:false,error:"INVALID_RECORD"},422);
 if(data.eventId){
  const events=await visibleEvents(db,session,access);
  if(!events.some(e=>e.id===data.eventId))return reply({ok:false,error:"EVENT_NOT_AVAILABLE"},403);
 }
 const stamp=Math.floor(Date.now()/1000),id=match?.[1]||crypto.randomUUID();
 if(match){
  const row=await db.prepare("SELECT * FROM hub_records WHERE id=?").bind(id).first();
  if(!visibleRecord(row,session,access))return reply({ok:false,error:"NOT_FOUND"},404);
  if(!Number.isSafeInteger(input.revision)||input.revision!==row.revision)return reply({ok:false,error:"REVISION_CONFLICT"},409);
  const conversion=await db.prepare("SELECT event_id FROM hub_event_conversions WHERE record_id=?").bind(id).first();
  if(conversion&&data.eventId!==conversion.event_id)return reply({ok:false,error:"CONVERTED_EVENT_LINK_LOCKED"},409);
  const result=await db.batch([
   db.prepare("UPDATE hub_records SET payload=?,revision=revision+1,updated_at=? WHERE id=? AND revision=?").bind(JSON.stringify(data),stamp,id,input.revision),
   db.prepare("INSERT INTO hub_record_audit(id,record_id,actor_id,action,created_at) SELECT ?,?,?,?,? WHERE changes()=1").bind(crypto.randomUUID(),id,session.id,"updated",stamp)
  ]);
  if(!result[0].meta?.changes)return reply({ok:false,error:"REVISION_CONFLICT"},409);
  return reply({ok:true,id,revision:input.revision+1});
 }
 await db.batch([
  db.prepare("INSERT INTO hub_records(id,owner_id,payload,revision,created_at,updated_at) VALUES(?,?,?,1,?,?)").bind(id,session.id,JSON.stringify(data),stamp,stamp),
  db.prepare("INSERT INTO hub_record_audit(id,record_id,actor_id,action,created_at) VALUES(?,?,?,?,?)").bind(crypto.randomUUID(),id,session.id,"created",stamp)
 ]);
 return reply({ok:true,id,revision:1},201);
}
