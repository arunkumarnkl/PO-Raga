import {hubAccess} from "./hub-register.mjs";
import {can} from "./public/permissions.mjs";
const reply=(value,status=200)=>new Response(JSON.stringify(value),{status,headers:{"Content-Type":"application/json","Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}});
const str=(v,max)=>typeof v==="string"&&v.length<=max&&!/[\x00-\x1f]/.test(v)?v.trim():null;
export function cleanTakeaway(raw){
 if(!raw||typeof raw!=="object")return null;
 const customer=str(raw.customer,120),contact=str(raw.contact,254),date=str(raw.date,10),time=str(raw.time,5),notes=str(raw.notes,1000);
 if(!customer||contact===null||notes===null||!date||!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date+"T12:00:00Z"))||new Date(date+"T12:00:00Z").toISOString().slice(0,10)!==date||!time||!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))return null;
 if(!["Draft","Confirmed","Preparing","Ready","Collected","Cancelled"].includes(raw.status)||!["Unpaid","Part paid","Paid","Refunded"].includes(raw.payment))return null;
 if(!Array.isArray(raw.items)||!raw.items.length||raw.items.length>50)return null;
 let totalPence=0;const items=[];
 for(const x of raw.items){
  const name=str(x?.name,150),qty=x?.qty,unitPence=x?.unitPence;
  if(!name||!Number.isSafeInteger(qty)||qty<1||qty>10000||!Number.isSafeInteger(unitPence)||unitPence<0||unitPence>100000000)return null;
  totalPence+=qty*unitPence;if(totalPence>1000000000)return null;
  items.push({name,qty,unitPence});
 }
 return {customer,contact,date,time,notes,status:raw.status,payment:raw.payment,items,totalPence};
}
export async function hubTakeawayRoute(request,env,session,csrfOkay,access){
 const denied=(error,status=403)=>reply({ok:false,error},status);
 if(!hubAccess(session,access))return denied("HUB_ACCESS_DENIED");
 const url=new URL(request.url),path=url.pathname,method=request.method,db=env.DB;
 const match=path.match(/^\/api\/hub\/takeaways\/([0-9a-f-]{36})$/i);
 if(path!=="/api/hub/takeaways"&&!match)return denied("NOT_FOUND",404);
 const all=["OPM","GM"].includes(access.role);
 if(method==="GET"&&!match){
  const offset=Number(url.searchParams.get("offset")||0);
  if(!Number.isSafeInteger(offset)||offset<0||offset>100000)return denied("INVALID_OFFSET",422);
  const result=await db.prepare("SELECT * FROM hub_takeaway_orders WHERE (?=1 OR owner_id=?) ORDER BY updated_at DESC,id DESC LIMIT 101 OFFSET ?").bind(all?1:0,session.id,offset).all();
  const rows=result.results||[];
  return reply({ok:true,nextOffset:rows.length>100?offset+100:null,orders:rows.slice(0,100).map(r=>({...JSON.parse(r.payload),id:r.id,revision:r.revision}))});
 }
 if(!((method==="POST"&&!match)||(method==="PATCH"&&match)))return denied("METHOD_NOT_ALLOWED",405);
 if(!can(session,"planning","edit")||!csrfOkay(request,session))return denied("HUB_EDIT_DENIED");
 if(!request.headers.get("Content-Type")?.toLowerCase().startsWith("application/json"))return denied("JSON_REQUIRED",415);
 const body=await request.text();if(body.length>20000)return denied("BODY_TOO_LARGE",413);
 let input;try{input=JSON.parse(body);}catch{return denied("INVALID_JSON",400);}
 const order=cleanTakeaway(input?.order);if(!order)return denied("INVALID_ORDER",422);
 const stamp=Math.floor(Date.now()/1000),id=match?.[1]||crypto.randomUUID();
 if(match){
  const row=await db.prepare("SELECT owner_id,revision FROM hub_takeaway_orders WHERE id=?").bind(id).first();
  if(!row||(!all&&row.owner_id!==session.id))return denied("NOT_FOUND",404);
  if(!Number.isSafeInteger(input.revision)||row.revision!==input.revision)return denied("REVISION_CONFLICT",409);
  const result=await db.batch([
   db.prepare("UPDATE hub_takeaway_orders SET payload=?,revision=revision+1,updated_at=? WHERE id=? AND revision=?").bind(JSON.stringify(order),stamp,id,input.revision),
   db.prepare("INSERT INTO hub_takeaway_audit(id,order_id,actor_id,action,created_at) SELECT ?,?,?,?,? WHERE changes()=1").bind(crypto.randomUUID(),id,session.id,"updated",stamp)
  ]);
  if(!result[0].meta?.changes)return denied("REVISION_CONFLICT",409);
  return reply({ok:true,id,revision:input.revision+1});
 }
 await db.batch([
  db.prepare("INSERT INTO hub_takeaway_orders(id,owner_id,payload,revision,created_at,updated_at) VALUES(?,?,?,1,?,?)").bind(id,session.id,JSON.stringify(order),stamp,stamp),
  db.prepare("INSERT INTO hub_takeaway_audit(id,order_id,actor_id,action,created_at) VALUES(?,?,?,?,?)").bind(crypto.randomUUID(),id,session.id,"created",stamp)
 ]);
 return reply({ok:true,id,revision:1},201);
}
