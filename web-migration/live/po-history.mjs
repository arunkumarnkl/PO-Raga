// D1-backed draft purchase order history. Every saved snapshot is server-calculated.
import {loadMasters,validatePlan} from "./po-api.mjs";
import {calculateOrder} from "./po-engine.mjs";
const send=(obj,status=200)=>new Response(JSON.stringify(obj),{status,headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store, private","X-Content-Type-Options":"nosniff"}});
const refuse=(code,status)=>send({ok:false,error:code},status);
const clock=()=>Math.floor(Date.now()/1000);
const year=()=>Number(new Intl.DateTimeFormat("en-GB",{timeZone:"Europe/London",year:"numeric"}).format(new Date()));
export function validMetadata(input){
 const eventName=String(input.eventName||"").trim(),eventDate=String(input.eventDate||"").trim(),venue=String(input.venue||"").trim();
 if(eventName.length<2||eventName.length>120||venue.length<2||venue.length>180||!/^\d{4}-\d{2}-\d{2}$/.test(eventDate)||!Number.isFinite(Date.parse(eventDate+"T12:00:00")))throw Error("INVALID_EVENT_METADATA");
 return {eventName,eventDate,venue};
}
const owns=(record,user)=>record.created_by===user.id||user.role==="Admin";
const display=r=>({id:r.id,number:r.po_number,eventName:r.event_name,eventDate:r.event_date,venue:r.venue,status:r.status,revision:r.revision,createdAt:r.created_at,updatedAt:r.updated_at,createdBy:r.created_by});
async function readJSON(request){if(!String(request.headers.get("Content-Type")||"").includes("application/json"))throw Error("JSON_REQUIRED");const s=await request.text();if(s.length>65536)throw Error("BODY_TOO_LARGE");return JSON.parse(s);}
export async function calculateSnapshot(env,input){const plan=validatePlan(input);const meta=validMetadata(input);const data=await loadMasters(env.DB);const result=calculateOrder(data,plan);if(result.issues.length)throw Error("CALCULATION_WARNINGS_MUST_BE_RESOLVED");const vat=result.meta.vat;result.totals.vat=Math.round(result.totals.net*vat)/100;result.totals.gross=Math.round((result.totals.net+result.totals.vat)*100)/100;return {plan:{...plan,...meta},snapshot:result};}
export async function historyRoute(request,env,session,csrfOkay){
 if(!session||session.must_reset||session.role==="Bartenders")return refuse("ROLE_FORBIDDEN",403);
 const method=request.method,url=new URL(request.url),segments=url.pathname.split("/").filter(Boolean);
 if(method!=="GET"&&!csrfOkay(request,session))return refuse("CSRF_CHECK_FAILED",403);
 if(segments.length===2&&method==="GET"){
  const query=session.role==="Admin"?"SELECT id,po_number,created_by,event_name,event_date,venue,status,revision,created_at,updated_at FROM po_orders ORDER BY updated_at DESC LIMIT 100":"SELECT id,po_number,created_by,event_name,event_date,venue,status,revision,created_at,updated_at FROM po_orders WHERE created_by=? ORDER BY updated_at DESC LIMIT 100";
  const rows=await (session.role==="Admin"?env.DB.prepare(query):env.DB.prepare(query).bind(session.id)).all();
  return send({ok:true,orders:(rows.results||[]).map(display)});
 }
 if(segments.length===2&&method==="POST"){
  let input,calculated;try{input=await readJSON(request);calculated=await calculateSnapshot(env,input);}catch(e){return refuse(e.message==="CALCULATION_WARNINGS_MUST_BE_RESOLVED"?e.message:"INVALID_DRAFT",422);}
  if(!calculated.snapshot.order.length)return refuse("EMPTY_PURCHASE_ORDER",422);
  const y=year(),increment=await env.DB.prepare("INSERT INTO po_number_counters(year,last_value) VALUES (?,1) ON CONFLICT(year) DO UPDATE SET last_value=last_value+1 RETURNING last_value").bind(y).first();
  const number="RAG-"+y+"-"+String(increment.last_value).padStart(5,"0"),id=crypto.randomUUID(),ts=clock(),p=JSON.stringify(calculated.plan),s=JSON.stringify(calculated.snapshot);
  await env.DB.batch([
    env.DB.prepare("INSERT INTO po_orders(id,po_number,created_by,event_name,event_date,venue,status,plan_json,snapshot_json,revision,created_at,updated_at) VALUES (?,?,?,?,?,?, 'Draft',?,?,1,?,?)").bind(id,number,session.id,calculated.plan.eventName,calculated.plan.eventDate,calculated.plan.venue,p,s,ts,ts),
    env.DB.prepare("INSERT INTO po_order_revisions(order_id,revision,changed_by,plan_json,snapshot_json,changed_at) VALUES (?,1,?,?,?,?)").bind(id,session.id,p,s,ts)
  ]);
  return send({ok:true,order:{id,number,revision:1,status:"Draft"},message:"DRAFT_SAVED_NOT_ISSUED"},201);
 }
 const id=segments[2];if(!id||!/^[0-9a-f-]{36}$/i.test(id))return refuse("NOT_FOUND",404);
 const record=await env.DB.prepare("SELECT * FROM po_orders WHERE id=?").bind(id).first();
 if(!record)return refuse("NOT_FOUND",404);
 if(!owns(record,session))return refuse("ROLE_FORBIDDEN",403);
 if(segments.length===3&&method==="GET")return send({ok:true,order:display(record),plan:JSON.parse(record.plan_json),snapshot:JSON.parse(record.snapshot_json)});
 if(segments.length===4&&segments[3]==="revisions"&&method==="GET"){
  const rows=await env.DB.prepare("SELECT revision,changed_by,changed_at FROM po_order_revisions WHERE order_id=? ORDER BY revision DESC LIMIT 100").bind(id).all();
  return send({ok:true,revisions:rows.results||[]});
 }
 if(segments.length===3&&method==="PATCH"){
  if(record.status!=="Draft")return refuse("ONLY_DRAFTS_CAN_BE_EDITED",409);
  let input,calculated;try{input=await readJSON(request);if(!Number.isInteger(input.expectedRevision)||input.expectedRevision!==record.revision)return refuse("REVISION_CONFLICT",409);calculated=await calculateSnapshot(env,input);}catch(e){return refuse(e.message==="CALCULATION_WARNINGS_MUST_BE_RESOLVED"?e.message:"INVALID_DRAFT",422);}
  const next=record.revision+1,p=JSON.stringify(calculated.plan),s=JSON.stringify(calculated.snapshot),ts=clock();
  const updated=await env.DB.prepare("UPDATE po_orders SET event_name=?,event_date=?,venue=?,plan_json=?,snapshot_json=?,revision=?,updated_at=? WHERE id=? AND revision=? AND status='Draft'").bind(calculated.plan.eventName,calculated.plan.eventDate,calculated.plan.venue,p,s,next,ts,id,record.revision).run();
  if(!updated.meta?.changes)return refuse("REVISION_CONFLICT",409);
  await env.DB.prepare("INSERT INTO po_order_revisions(order_id,revision,changed_by,plan_json,snapshot_json,changed_at) VALUES (?,?,?,?,?,?)").bind(id,next,session.id,p,s,ts).run();
  return send({ok:true,order:{id,number:record.po_number,revision:next,status:"Draft"},message:"DRAFT_UPDATED"});
 }
 if(segments.length===4&&segments[3]==="cancel"&&method==="POST"){
  if(record.status!=="Draft")return refuse("NOT_A_DRAFT",409);
  await env.DB.prepare("UPDATE po_orders SET status='Cancelled',updated_at=? WHERE id=?").bind(clock(),id).run();
  return send({ok:true,message:"DRAFT_CANCELLED"});
 }
 return refuse("NOT_FOUND",404);
}
