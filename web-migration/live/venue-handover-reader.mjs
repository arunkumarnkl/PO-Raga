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
