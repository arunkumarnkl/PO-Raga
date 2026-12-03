/**
 * Scoped Drinks Package client selection workflow.
 * This is deliberately independent from a PO save/issue path:
 * client choices -> pending proposal -> authenticated planner review -> event package snapshot.
 */
import {randomToken,sha256Hex,cookieValue,sameOrigin} from "./auth.mjs";
import {normalisePackageEntry,selectionGroups,packageProductSuggestions} from "./public/drinks-package-rules.mjs";
import {sendConnectedGmail} from "./email-accounts.mjs";
import {indexIngredients,records,displayCategory} from "./po-engine.mjs";
const now=()=>Math.floor(Date.now()/1000),error=(code,status=422)=>Object.assign(Error(code),{status});
const json=(x,status=200)=>new Response(JSON.stringify(x),{status,headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store,private","Referrer-Policy":"no-referrer","X-Content-Type-Options":"nosniff","X-Frame-Options":"DENY"}});
const fail=(e,s=422)=>json({ok:false,error:e},s);
const EMAIL=/^[^\s@<>]{1,100}@[^\s@<>]{2,180}\.[a-z]{2,}$/i;
const toKey=(x)=>String(x||"").toLowerCase().trim();
const invitationCookie=(token,age)=>"__Host-raga_client_package="+token+"; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age="+age;
const isoDay=/^\d{4}-\d{2}-\d{2}$/,clock=/^(?:[01]\d|2[0-3]):[0-5]\d$/;
function londonTimestamp(day,time){
 if(!isoDay.test(day)||!clock.test(time))throw error("EVENT_FINISH_INVALID");
 const [y,m,d]=day.split("-").map(Number),[hh,mm]=time.split(":").map(Number);
 if(new Date(Date.UTC(y,m-1,d)).toISOString().slice(0,10)!==day)throw error("EVENT_FINISH_INVALID");
 const requested=day+" "+time;
 const fmt=new Intl.DateTimeFormat("en-GB",{timeZone:"Europe/London",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"});
 const base=Date.UTC(y,m-1,d,hh,mm),matching=[];
 for(const offset of [-120,-60,0,60,120]){
  const instant=base+offset*60000,p=Object.fromEntries(fmt.formatToParts(new Date(instant)).map(x=>[x.type,x.value]));
  if(p.year+"-"+p.month+"-"+p.day+" "+p.hour+":"+p.minute===requested)matching.push(instant);
 }
 if(!matching.length)throw error("EVENT_FINISH_INVALID");
 return Math.ceil(Math.max(...matching)/1000);
}
export function packageInviteExpiry(event){
 const finish=event?.calc?.eventFinish;
 if(!clock.test(finish||"")||!isoDay.test(event?.date||""))throw error("SET_EVENT_FINISH_BEFORE_SHARING");
 let day=event.date;
 const start=event?.calc?.dinnerStart||event?.calc?.barOpen||"";
 if(clock.test(start)&&finish<start){const date=new Date(day+"T12:00:00Z");date.setUTCDate(date.getUTCDate()+1);day=date.toISOString().slice(0,10);}
 const stamp=londonTimestamp(day,finish);
 if(stamp<=now())throw error("EVENT_ALREADY_FINISHED");
 return stamp;
}
const snapshot=event=>Object.fromEntries(Object.entries(event.drinkPackages||{}).filter(([,v])=>v&&(v.alcohol||v.base&&v.base!=="No drinks")).map(([session,p])=>[session,{
  base:p.base,tier:p.tier||"",alcohol:p.alcohol===true,
  groups:selectionGroups(p.tier,p.base).map(g=>({id:g.id,label:g.label,options:g.options,limit:g.limit})),
  selected:p.selected||{},cocktails:p.cocktails||[],mocktails:p.mocktails||[],
  cocktailLimit:p.tier?{cocktails:({GOLD:1,DIAMOND:2,PLATINUM:3})[p.tier],mocktails:({GOLD:1,DIAMOND:2,PLATINUM:3})[p.tier]}:null
}]));
async function findEvent(db,id){
 const s=await db.prepare("SELECT revision,payload FROM weekly_planning_state WHERE singleton=1").first();
 if(!s)return null;const state=JSON.parse(s.payload);
 return {revision:s.revision,state,event:(state.events||[]).find(x=>x.id===id&&!x.deleted)};
}
async function invitationBySession(request,db){
 const token=cookieValue(request.headers.get("Cookie"),"__Host-raga_client_package");
 if(!/^[A-Za-z0-9_-]{40,90}$/.test(token))return null;
 const hash=await sha256Hex(token);
 return await db.prepare(`SELECT i.*,s.csrf_token FROM event_package_client_sessions s
 JOIN event_package_invitations i ON i.id=s.invitation_id
 WHERE s.session_hash=? AND s.expires_at>? AND i.expires_at>?
 AND i.status IN ('active','pending_review','rejected','approved')`).bind(hash,now(),now()).first();
}
function packageProposal(entry,raw,session){
 if(!raw||typeof raw!=="object"||Array.isArray(raw))throw error("INVALID_PACKAGE_CHOICES");
 const clean=normalisePackageEntry({
  base:entry.base,tier:entry.tier,alcohol:entry.alcohol,entryMode:"manual",
  selected:raw.selected||{},cocktails:raw.cocktails||[],mocktails:raw.mocktails||[],
  notes:entry.notes||"",tableAdditions:entry.tableAdditions||[]
 },session);
 return {selected:clean.selected,cocktails:clean.cocktails||[],mocktails:clean.mocktails||[]};
}
export async function openPackageInvitation(request,env){
 if(request.method!=="GET")return fail("METHOD_NOT_ALLOWED",405);
 const token=new URL(request.url).pathname.split("/")[2]||"";
 if(!/^[A-Za-z0-9_-]{40,90}$/.test(token))return fail("INVALID_INVITATION",404);
 const invite=await env.DB.prepare("SELECT id,event_id,status,expires_at FROM event_package_invitations WHERE token_hash=?").bind(await sha256Hex(token)).first();
 if(!invite||invite.expires_at<=now()||!["active","pending_review","rejected","approved"].includes(invite.status))return fail("INVITATION_UNAVAILABLE",410);
 const raw=randomToken(),csrf=randomToken(24);
 await env.DB.prepare("INSERT INTO event_package_client_sessions(session_hash,invitation_id,csrf_token,expires_at,created_at) VALUES(?,?,?,?,?)")
  .bind(await sha256Hex(raw),invite.id,csrf,Math.min(now()+8*3600,invite.expires_at),now()).run();
 return new Response(null,{status:303,headers:{
  "Location":"/client-drinks.html","Set-Cookie":invitationCookie(raw,Math.min(8*3600,invite.expires_at-now())),
  "Cache-Control":"no-store,private","Referrer-Policy":"no-referrer","X-Content-Type-Options":"nosniff",
  "Content-Security-Policy":"default-src 'none'; frame-ancestors 'none'"}});
}
export async function clientPackageRoute(request,env){
 const db=env.DB,invite=await invitationBySession(request,db);
 if(!invite)return fail("INVITATION_UNAVAILABLE",401);
 const linked=await findEvent(db,invite.event_id);
 if(!linked?.event)return fail("EVENT_NOT_FOUND",404);
 if(request.method==="GET")return json({ok:true,csrf:invite.csrf_token,inviteId:invite.id,
  event:{number:linked.event.no,date:linked.event.date,title:linked.event.title||""},
  packages:snapshot(linked.event),status:invite.status,proposalVersion:invite.proposal_version,
  proposed:invite.proposal_json?JSON.parse(invite.proposal_json):null});
 if(request.method!=="POST")return fail("METHOD_NOT_ALLOWED",405);
 if(!sameOrigin(request)||request.headers.get("X-Client-CSRF")!==invite.csrf_token)return fail("ORIGIN_OR_CSRF_FAILED",403);
 if(invite.status==="pending_review")return fail("AWAIT_PLANNER_REVIEW",409);
 if(invite.status==="approved")return fail("APPROVED_SELECTIONS_READ_ONLY",409);
 let input;try{const body=await request.text();if(body.length>18000)return fail("REQUEST_TOO_LARGE",413);input=JSON.parse(body);}
 catch{return fail("INVALID_REQUEST",422);}
 const packages=snapshot(linked.event),incoming=input?.packages;
 if(!incoming||typeof incoming!=="object"||Array.isArray(incoming)||!Object.keys(incoming).length||Object.keys(incoming).some(k=>!Object.hasOwn(packages,k)))
  return fail("INVALID_PACKAGE_SCOPE",422);
 const proposals={};
 try{
  for(const [session,choice] of Object.entries(incoming)){
   const original=linked.event.drinkPackages[session];
   proposals[session]=packageProposal(original,choice,session);
  }
 }catch(e){return fail(e.message||"INVALID_PACKAGE_CHOICES",422);}
 const stamp=now(),version=invite.proposal_version+1;
 const result=await db.prepare("UPDATE event_package_invitations SET proposal_json=?,proposal_version=?,proposal_at=?,status='pending_review' WHERE id=? AND proposal_version=? AND status IN ('active','rejected')")
  .bind(JSON.stringify(proposals),version,stamp,invite.id,invite.proposal_version).run();
 if(!result.meta?.changes)return fail("REVIEW_CONFLICT",409);
 await db.prepare("INSERT INTO event_package_invite_audit(id,invitation_id,event_id,action,actor,payload_json,created_at) VALUES(?,?,?,?,?,?,?)")
  .bind(crypto.randomUUID(),invite.id,invite.event_id,"client_submitted","client_link",JSON.stringify({version,packages:Object.keys(proposals)}),stamp).run();
 return json({ok:true,status:"pending_review",proposalVersion:version});
}
async function invitationList(db,eventId){
 return (await db.prepare("SELECT id,event_id,recipient_email,created_at,expires_at,status,sent_at,proposal_json,proposal_version,proposal_at,reviewed_by,reviewed_at FROM event_package_invitations WHERE event_id=? ORDER BY created_at DESC LIMIT 10")
  .bind(eventId).all()).results||[];
}
export async function plannerPackageInviteRoute(request,env,session,access,ownsEvent){
 const db=env.DB,method=request.method,recUrl=new URL(request.url);
 let payload={};if(method!=="GET"){try{const body=await request.text();if(body.length>18000)return fail("REQUEST_TOO_LARGE",413);payload=JSON.parse(body);}catch{return fail("INVALID_REQUEST",422);}}
 const eventId=method==="GET"?recUrl.searchParams.get("eventId"):payload.eventId;
 if(!/^[A-Za-z0-9-]{1,64}$/.test(eventId||""))return fail("INVALID_EVENT",422);
 if(access.role==="Planner"&&!ownsEvent(session,{...(await findEvent(db,eventId))?.event}))return fail("EVENT_NOT_FOUND",404);
 if(!["OPM","GM","Planner"].includes(access.role))return fail("ROLE_FORBIDDEN",403);
 const linked=await findEvent(db,eventId);
 if(!linked?.event)return fail("EVENT_NOT_FOUND",404);
 if(method==="GET")return json({ok:true,invitations:(await invitationList(db,eventId)).map(({proposal_json,...x})=>({...x,
   proposed:proposal_json?JSON.parse(proposal_json):null}))});
 if(method==="POST"){
  const recipient=String(payload.recipient||"").trim().toLowerCase();
  if(!EMAIL.test(recipient))return fail("INVALID_CLIENT_EMAIL",422);
  if(!Object.keys(snapshot(linked.event)).length)return fail("NO_DRINKS_PACKAGES_SELECTED",422);
  let expiresAt;try{expiresAt=packageInviteExpiry(linked.event);}catch(e){return fail(e.message,422);}
  const active=await db.prepare("SELECT id,status FROM event_package_invitations WHERE event_id=? AND status IN ('active','pending_review','rejected','approved') AND expires_at>? LIMIT 1")
   .bind(eventId,now()).first();
  if(active)return fail("ACTIVE_INVITATION_ALREADY_EXISTS_REUSE_OR_REVOKE",409);
  const token=randomToken(),id=crypto.randomUUID(),stamp=now();
  await db.prepare("INSERT INTO event_package_invitations(id,token_hash,event_id,recipient_email,created_by,created_at,expires_at,status) VALUES(?,?,?,?,?,?,?,'active')")
   .bind(id,await sha256Hex(token),eventId,recipient,session.id,stamp,expiresAt).run();
  const link=new URL("/e/"+token,request.url).href;
  let emailed=false,sendError="";
  if(payload.sendEmail===true){
   try{
    await sendConnectedGmail(env,{to:recipient,subject:"Ragasaan · drinks selection for event "+(linked.event.no||""),
     body:"You are invited to choose drinks for your event on "+linked.event.date+".\n\nOpen this private event link:\n"+link+
      "\n\nSubmit your choices for planner approval. The same link remains valid until the event ends.\n\nRagasaan Events"});
    emailed=true;
    await db.prepare("UPDATE event_package_invitations SET sent_at=? WHERE id=?").bind(now(),id).run();
   }catch(e){sendError=e.message||"MAIL_SEND_FAILED";}
  }
  await db.prepare("INSERT INTO event_package_invite_audit(id,invitation_id,event_id,action,actor,payload_json,created_at) VALUES(?,?,?,?,?,?,?)")
   .bind(crypto.randomUUID(),id,eventId,emailed?"invited_and_sent":"link_created",session.id,JSON.stringify({recipient,emailed}),stamp).run();
  return json({ok:true,id,link,emailed,...(sendError?{sendError}:{}),expiresAt},201);
 }
 if(method==="DELETE"){
  if(!/^[0-9a-f-]{36}$/i.test(payload.inviteId||""))return fail("INVALID_INVITATION",422);
  const changed=await db.prepare("UPDATE event_package_invitations SET status='revoked' WHERE id=? AND event_id=? AND status!='approved'")
   .bind(payload.inviteId,eventId).run();
  if(!changed.meta?.changes)return fail("INVITATION_NOT_REVOCABLE",409);
  await db.prepare("DELETE FROM event_package_client_sessions WHERE invitation_id=?").bind(payload.inviteId).run();
  return json({ok:true,status:"revoked"});
 }
 if(method!=="PATCH")return fail("METHOD_NOT_ALLOWED",405);
 const invite=(await invitationList(db,eventId)).find(x=>x.id===payload.inviteId);
 if(!invite||invite.status!=="pending_review"||invite.proposal_version!==payload.proposalVersion)return fail("REVIEW_CONFLICT",409);
 if(payload.revision!==linked.revision)return fail("PLANNING_REVISION_CONFLICT",409);
 if(!["approve","reject"].includes(payload.action))return fail("INVALID_DECISION",422);
 if(payload.action==="reject"){
  const res=await db.prepare("UPDATE event_package_invitations SET status='rejected',reviewed_by=?,reviewed_at=? WHERE id=? AND status='pending_review' AND proposal_version=?")
   .bind(session.id,now(),invite.id,invite.proposal_version).run();
  return res.meta?.changes?json({ok:true,status:"rejected"}):fail("REVIEW_CONFLICT",409);
 }
 const raw=invite.proposal_json?JSON.parse(invite.proposal_json):{},newEvent=structuredClone(linked.event);
 try{
  const master=await db.prepare("SELECT payload FROM po_master_snapshots WHERE dataset='ingredients'").first();
  const byId=indexIngredients(records(JSON.parse(master?.payload||"[]")));
  const products=Object.entries(byId).map(([id,x])=>({id,name:String(x.item||""),category:displayCategory(x)}));
  for(const [key,selected] of Object.entries(raw)){
   const old=newEvent.drinkPackages?.[key];
   if(!old)throw error("PACKAGE_CHANGED_REFRESH");
   const ids={};
   for(const [group,names] of Object.entries(selected.selected||{})){
    for(const name of names){
     const ref=old.selectedProductIds?.[group+"|"+name];
     if(ref&&byId[ref])ids[group+"|"+name]=ref;
     else{
      const match=packageProductSuggestions(name,group,products);
      if(match.status==="exact")ids[group+"|"+name]=match.productId;
     }
    }
   }
   const entry=normalisePackageEntry({...old,...selected,selectedProductIds:ids},key);
   entry.approval={status:"Approved",by:session.id,at:now(),inviteId:invite.id,proposalVersion:invite.proposal_version};
   newEvent.drinkPackages[key]=entry;
  }
 }catch(e){return fail(e.message||"PACKAGE_VALIDATION_FAILED",422);}
 linked.state.events=linked.state.events.map(e=>e.id===eventId?newEvent:e);
 const changed=await db.prepare("UPDATE weekly_planning_state SET revision=revision+1,payload=?,updated_by=?,updated_at=? WHERE singleton=1 AND revision=?")
  .bind(JSON.stringify(linked.state),session.id,now(),linked.revision).run();
 if(!changed.meta?.changes)return fail("PLANNING_REVISION_CONFLICT",409);
 await db.prepare("UPDATE event_package_invitations SET status='approved',reviewed_by=?,reviewed_at=? WHERE id=? AND proposal_version=?")
  .bind(session.id,now(),invite.id,invite.proposal_version).run();
 await db.prepare("INSERT INTO event_package_invite_audit(id,invitation_id,event_id,action,actor,payload_json,created_at) VALUES(?,?,?,?,?,?,?)")
  .bind(crypto.randomUUID(),invite.id,eventId,"planner_approved",session.id,JSON.stringify({sessions:Object.keys(raw),version:invite.proposal_version}),now()).run();
 return json({ok:true,status:"approved",revision:linked.revision+1});
}
