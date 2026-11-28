// Public reader remains disabled by the shared venueSharingEnabled gate.
import {sha256Hex} from "./auth.mjs";
import {constantVenueDigest,verifyVenueCredentials,venueSharingEnabled} from "./venue-handover-grant.mjs";
import {readVenueRecipient,venueReviewSnapshot} from "./venue-handover-recipient.mjs";
import {readSectionRows,progressForEvent} from "./event-section-progress.mjs";
import {attachHandoverNotices} from "./event-handover-notices.mjs";
const tokenPattern=/^[a-f0-9]{64}$/;
const codePattern=/^(?:[a-f0-9]{32}|(?:[a-f0-9]{4}-){7}[a-f0-9]{4})$/i;
const unavailable=()=>({ok:false,error:"VENUE_ACCESS_UNAVAILABLE"});
const headers={"Cache-Control":"private, no-store","Referrer-Policy":"no-referrer","X-Content-Type-Options":"nosniff","X-Frame-Options":"DENY","Content-Security-Policy":"default-src 'none'; frame-ancestors 'none'; base-uri 'none'"};
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{...headers,"Content-Type":"application/json; charset=utf-8"}});
export function validVenueAccessInput(token,body){
 return typeof token==="string"&&tokenPattern.test(token)&&!!body&&typeof body==="object"&&!Array.isArray(body)&&Object.keys(body).length===1&&typeof body.accessCode==="string"&&codePattern.test(body.accessCode);
}
export async function claimVenueAttempt(db,grant,now){
 // One atomic counter per event; rotation resets it. Twenty requests per five minutes.
 const cutoff=now-300;
 const result=await db.prepare("INSERT INTO ops_venue_handover_throttle(event_id,grant_revision,window_start,attempts) SELECT ?,?,?,1 WHERE EXISTS(SELECT 1 FROM ops_venue_handover_grant WHERE event_id=? AND revision=? AND revoked_at IS NULL AND expires_at>?) ON CONFLICT(event_id) DO UPDATE SET grant_revision=excluded.grant_revision,window_start=CASE WHEN ops_venue_handover_throttle.grant_revision<>excluded.grant_revision OR ops_venue_handover_throttle.window_start<=? THEN excluded.window_start ELSE ops_venue_handover_throttle.window_start END,attempts=CASE WHEN ops_venue_handover_throttle.grant_revision<>excluded.grant_revision OR ops_venue_handover_throttle.window_start<=? THEN 1 ELSE ops_venue_handover_throttle.attempts+1 END WHERE ops_venue_handover_throttle.grant_revision<>excluded.grant_revision OR ops_venue_handover_throttle.window_start<=? OR ops_venue_handover_throttle.attempts<20").bind(grant.event_id,grant.revision,now,grant.event_id,grant.revision,now,cutoff,cutoff,cutoff).run();
 return result.meta?.changes===1;
}
export async function readVenueAccess(db,token,body,now=Math.floor(Date.now()/1000)){
 if(!validVenueAccessInput(token,body))return unavailable();
 const tokenHash=await sha256Hex(token);
 const grant=await db.prepare("SELECT event_id,revision,recipient_revision,sheet_revision,snapshot_hash,token_hash,code_hash,expires_at,revoked_at FROM ops_venue_handover_grant WHERE token_hash=? AND revoked_at IS NULL AND expires_at>?").bind(tokenHash,now).first();
 if(!grant||!await claimVenueAttempt(db,grant,now))return unavailable();
 const code=body.accessCode.toLowerCase().replaceAll("-","");
 const expected=await sha256Hex("po-raga-venue-access-v1:"+tokenHash+":"+code);
 if(!constantVenueDigest(grant.code_hash,expected))return unavailable();
 const plan=await db.prepare("SELECT payload,revision FROM weekly_planning_state WHERE singleton=1").first();
 const events=JSON.parse(plan?.payload||"{}").events;
 const event=Array.isArray(events)?events.find(e=>e.id===grant.event_id):null;
 if(!event)return unavailable();
 const maps=await readSectionRows(db,[event.id]),sheet=maps.sheets.get(event.id);
 const recipient=await readVenueRecipient(db,event.id);
 const p=await progressForEvent(event,sheet,maps.drafts.get(event.id),maps.releases,["Venue"],false);
 const [current]=await attachHandoverNotices(db,[p]),snapshot=await venueReviewSnapshot(event.id,current);
 if(!await verifyVenueCredentials(grant,token,body.accessCode,{eventId:event.id,eventDate:event.date,sheet,recipient,snapshot},now))return unavailable();
 // Recheck all material reads in one SQL statement before returning the reviewed projection.
 const proof=JSON.stringify(maps.releases.map(r=>({id:r.section_id,fingerprint:r.fingerprint,state:r.state})));
 const guard=await db.prepare("SELECT 1 AS ok FROM ops_venue_handover_grant g JOIN ops_venue_handover_recipient r ON r.event_id=g.event_id JOIN ops_event_sheet s ON s.event_id=g.event_id JOIN weekly_planning_state w ON w.singleton=1 WHERE g.event_id=? AND g.revision=? AND g.token_hash=? AND g.revoked_at IS NULL AND g.expires_at>? AND g.expires_at>unixepoch() AND g.snapshot_hash=? AND r.revision=g.recipient_revision AND r.status='reviewed' AND r.snapshot_hash=g.snapshot_hash AND r.sheet_revision=g.sheet_revision AND s.revision=g.sheet_revision AND s.status='Final' AND s.planner_approved_at IS NOT NULL AND s.client_approved_at IS NOT NULL AND s.payload=? AND w.revision=? AND (SELECT COUNT(*) FROM ops_event_section_release WHERE event_id=g.event_id)=json_array_length(?) AND NOT EXISTS(SELECT 1 FROM ops_event_section_release x WHERE x.event_id=g.event_id AND NOT EXISTS(SELECT 1 FROM json_each(?) j WHERE json_extract(j.value,'$.id')=x.section_id AND json_extract(j.value,'$.fingerprint')=x.fingerprint AND json_extract(j.value,'$.state')=x.state))").bind(event.id,grant.revision,tokenHash,now,snapshot.snapshotHash,sheet.payload,plan.revision,proof,proof).first();
 if(!guard?.ok)return unavailable();
 const {previewOnly,...document}=snapshot.preview;
 return {ok:true,document,expiresAt:grant.expires_at};
}
export async function venueAccessApi(request,env){
 const u=new URL(request.url);
 if(!venueSharingEnabled(env,u.origin)||!env.DB)return json(unavailable(),404);
 if(request.method!=="POST"||request.headers.get("Origin")!==u.origin||!/^application\/json(?:;|$)/i.test(request.headers.get("Content-Type")||""))return json(unavailable(),404);
 const token=(request.headers.get("Authorization")||"").replace(/^Bearer /,"");
 if(!tokenPattern.test(token))return json(unavailable(),404);
 try{
  // Read at most 1 KiB, including requests without Content-Length.
  const reader=request.body?.getReader();if(!reader)return json(unavailable(),404);
  const chunks=[];let size=0;
  while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>1024){await reader.cancel();return json(unavailable(),404);}chunks.push(value);}
  const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
  const data=await readVenueAccess(env.DB,token,JSON.parse(new TextDecoder().decode(bytes)));
  return json(data,data.ok?200:404);
 }catch{return json(unavailable(),404);}
}

export function venueAccessPage(request,env){
 const u=new URL(request.url);
 if(request.method!=="GET"||!venueSharingEnabled(env,u.origin)||!env.DB)return json(unavailable(),404);
 const nonce=Array.from(crypto.getRandomValues(new Uint8Array(24)),b=>b.toString(16).padStart(2,"0")).join("");
 const html='<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Ragasaan venue handover</title><style nonce="'+nonce+'">body{font:14px system-ui,sans-serif;margin:24px auto;padding:0 18px;max-width:1000px;color:#181818}h1{font-size:24px}h2{font-size:18px}label,input,button{display:block;margin:8px 0}input{width:min(100%,360px);padding:8px;box-sizing:border-box}button{padding:8px 14px}table{width:100%;border-collapse:collapse}td,th{padding:6px;text-align:left;border-bottom:1px solid #bbb;overflow-wrap:anywhere}section{overflow-x:auto}@media print{form,#status{display:none}}</style><h1>Ragasaan · Venue handover</h1><p>Enter the separate access code provided by your event planner.</p><form id="access" autocomplete="off"><label for="code">Access code</label><input id="code" type="password" required maxlength="39" autocomplete="off" spellcheck="false"><button type="submit">Open approved document</button></form><p id="status" role="status"></p><main id="document" hidden></main><script nonce="'+nonce+'">'+venuePageScript+'</script></html>';
 return new Response(html,{headers:{...headers,"Content-Type":"text/html; charset=utf-8","Content-Security-Policy":"default-src 'none'; script-src 'nonce-"+nonce+"'; style-src 'nonce-"+nonce+"'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"}});
}
const venuePageScript=`
"use strict";
const token=location.hash.slice(1);history.replaceState(null,"",location.pathname);
const form=document.getElementById("access"),code=document.getElementById("code"),status=document.getElementById("status"),output=document.getElementById("document"),submit=form.querySelector("button");
function node(tag,value){const n=document.createElement(tag);if(value!==undefined)n.textContent=String(value??"");return n;}
function table(title,rows,columns){
 if(!Array.isArray(rows)||!rows.length)return;
 const section=node("section"),t=node("table"),head=node("thead"),hr=node("tr"),body=node("tbody");section.append(node("h2",title),t);t.append(head,body);head.append(hr);
 for(const [,label] of columns)hr.append(node("th",label));
 for(const r of rows){const tr=node("tr");for(const [key] of columns)tr.append(node("td",key==="endDay"?(r[key]===1?"Next day":""):r[key]));body.append(tr);}
 output.append(section);
}
function show(p,expires){
 output.replaceChildren(node("h2","Approved Event Sheet · Revision "+p.revision),node("p",[p.event.no,p.event.date,p.event.venue].join(" · ")),node("p",[p.event.type,"Arrival: "+(p.event.arrival||"Not recorded")].join(" · ")),node("p","Only approved venue information is shown. This is not the Venue Mis-en-place Sheet."));
 table("Meal sessions",p.sessions,[["name","Meal"],["pax","Guests"],["hall","Hall"],["style","Service"]]);
 table("Itinerary",p.itinerary,[["session","Meal"],["hall","Hall"],["activity","Activity"],["start","Start"],["end","Finish"],["endDay","Day"]]);
 table("Hall setup",p.setup,[["session","Meal"],["hall","Hall"],["activity","Activity"],["tables","Tables"],["layout","Layout"]]);
 output.hidden=false;status.textContent="Document opened. Access expires "+new Date(expires*1000).toLocaleString()+". Reopen for the latest approved revision.";
}
if(!/^[a-f0-9]{64}$/.test(token)){submit.disabled=true;status.textContent="This venue link is unavailable. Contact your event planner.";}
form.addEventListener("submit",async e=>{
 e.preventDefault();if(submit.disabled)return;
 output.hidden=true;output.replaceChildren();submit.disabled=true;status.textContent="Checking access…";
 const accessCode=code.value;code.value="";
 try{
  const r=await fetch("/api/venue-handover",{method:"POST",credentials:"omit",cache:"no-store",headers:{"Content-Type":"application/json","Authorization":"Bearer "+token},body:JSON.stringify({accessCode})});
  const data=await r.json();if(!r.ok||!data.ok)throw Error("unavailable");show(data.document,data.expiresAt);
 }catch{status.textContent="Venue access unavailable. Check the link and code or contact your event planner.";}finally{submit.disabled=false;}
});
window.addEventListener("pagehide",()=>{output.hidden=true;output.replaceChildren();code.value="";});
`;
