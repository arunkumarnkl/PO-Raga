// Credential lifecycle only; not wired to a public route.
import {sha256Hex} from "./auth.mjs";
import {recipientStatus} from "./venue-handover-recipient.mjs";
const hashPattern=/^[a-f0-9]{64}$/;
const codePattern=/^[a-f0-9]{32}$/;
const int=n=>Number.isSafeInteger(n)&&n>=0&&n<2147483647;
const randomHex=n=>Array.from(crypto.getRandomValues(new Uint8Array(n)),b=>b.toString(16).padStart(2,"0")).join("");
const normalizeCode=v=>typeof v==="string"&&v.length<=39?v.toLowerCase().replaceAll("-",""):"";
const codeDigest=(tokenHash,code)=>sha256Hex("po-raga-venue-access-v1:"+tokenHash+":"+code);
export function venueGrantOriginAllowed(configured,origin){
 if(typeof configured!=="string"||typeof origin!=="string"||configured!==origin)return false;
 try{const u=new URL(configured);return u.protocol==="https:"&&u.origin===configured;}catch{return false;}
}
export function venueGrantExpiry(eventDate,now=Math.floor(Date.now()/1000)){
 if(!int(now)||typeof eventDate!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(eventDate))return null;
 const midnight=Date.parse(eventDate+"T00:00:00Z");
 if(!Number.isFinite(midnight)||new Date(midnight).toISOString().slice(0,10)!==eventDate)return null;
 // Conservative UK cutoff: 23:00 UTC on event date (no later than local midnight).
 const end=Math.floor(midnight/1000)+23*3600;
 const expiry=Math.min(end,now+7*86400);
 return int(expiry)&&expiry>now?expiry:null;
}
export function validVenueGrantRequest(input){
 return !!input&&typeof input==="object"&&!Array.isArray(input)&&Object.keys(input).length===4&&input.confirm===true&&int(input.expectedGrantRevision)&&int(input.recipientRevision)&&input.recipientRevision>0&&typeof input.snapshotHash==="string"&&hashPattern.test(input.snapshotHash);
}
export function venueGrantCurrent(row,{eventId,sheet,recipient,snapshot,eventDate},now=Math.floor(Date.now()/1000)){
 if(!row||row.event_id!==eventId||!sheet||sheet.status!=="Final"||!sheet.planner_approved_at||!sheet.client_approved_at||!recipient||!snapshot||!int(now)||!int(row.expires_at)||row.revoked_at!=null||row.expires_at<=now||!venueGrantExpiry(eventDate,now))return false;
 return recipientStatus(recipient,snapshot,sheet.revision)==="reviewed"&&row.recipient_revision===recipient.revision&&row.sheet_revision===sheet.revision&&row.snapshot_hash===snapshot.snapshotHash;
}
export function constantVenueDigest(a,b){
 if(typeof a!=="string"||typeof b!=="string"||!hashPattern.test(a)||!hashPattern.test(b))return false;
 let diff=0;for(let i=0;i<64;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);
 return diff===0;
}
export async function verifyVenueCredentials(row,token,accessCode,context,now){
 if(!venueGrantCurrent(row,context,now)||typeof token!=="string"||!hashPattern.test(token))return false;
 const code=normalizeCode(accessCode);if(!codePattern.test(code))return false;
 const tokenHash=await sha256Hex(token);
 const expected=await codeDigest(tokenHash,code);
 const tokenOk=constantVenueDigest(row.token_hash,tokenHash),codeOk=constantVenueDigest(row.code_hash,expected);
 return tokenOk&&codeOk;
}
export async function createVenueCredentials(){
 const token=randomHex(32),code=randomHex(16),tokenHash=await sha256Hex(token),codeHash=await codeDigest(tokenHash,code);
 return {token,accessCode:code.match(/.{4}/g).join("-"),tokenHash,codeHash};
}
export async function issueVenueGrant(env,{eventId,input,sheet,recipient,snapshot,planningRevision,releaseRows,eventDate,actor,origin},now=Math.floor(Date.now()/1000)){
 if(!venueGrantOriginAllowed(env.VENUE_HANDOVER_ORIGIN,origin))return {ok:false,error:"VENUE_SHARING_DISABLED",status:403};
 const expires=venueGrantExpiry(eventDate,now);
 if(!validVenueGrantRequest(input)||!expires||sheet?.status!=="Final"||!sheet.planner_approved_at||!sheet.client_approved_at||!recipient||!snapshot||recipient.revision!==input.recipientRevision||snapshot.snapshotHash!==input.snapshotHash||recipientStatus(recipient,snapshot,sheet.revision)!=="reviewed")return {ok:false,error:"VENUE_RECIPIENT_REVIEW_REQUIRED",status:409};
 const revision=input.expectedGrantRevision+1,credentials=await createVenueCredentials(),db=env.DB;
 const proof=JSON.stringify(releaseRows.map(r=>({id:r.section_id,fingerprint:r.fingerprint,state:r.state})));
 const sql="INSERT INTO ops_venue_handover_grant(event_id,revision,recipient_revision,sheet_revision,snapshot_hash,token_hash,code_hash,expires_at,created_by) SELECT ?,?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM ops_venue_handover_recipient WHERE event_id=? AND revision=? AND sheet_revision=? AND snapshot_hash=? AND status='reviewed') AND EXISTS(SELECT 1 FROM ops_event_sheet WHERE event_id=? AND revision=? AND status='Final' AND planner_approved_at IS NOT NULL AND client_approved_at IS NOT NULL AND payload=?) AND EXISTS(SELECT 1 FROM weekly_planning_state WHERE singleton=1 AND revision=?) AND (SELECT COUNT(*) FROM ops_event_section_release WHERE event_id=?)=json_array_length(?) AND NOT EXISTS(SELECT 1 FROM ops_event_section_release r WHERE r.event_id=? AND NOT EXISTS(SELECT 1 FROM json_each(?) j WHERE json_extract(j.value,'$.id')=r.section_id AND json_extract(j.value,'$.fingerprint')=r.fingerprint AND json_extract(j.value,'$.state')=r.state)) AND (?=0 OR EXISTS(SELECT 1 FROM ops_venue_handover_grant WHERE event_id=? AND revision=?)) ON CONFLICT(event_id) DO UPDATE SET revision=excluded.revision,recipient_revision=excluded.recipient_revision,sheet_revision=excluded.sheet_revision,snapshot_hash=excluded.snapshot_hash,token_hash=excluded.token_hash,code_hash=excluded.code_hash,expires_at=excluded.expires_at,revoked_at=NULL,created_by=excluded.created_by,created_at=unixepoch() WHERE ops_venue_handover_grant.revision=?";
 const write=db.prepare(sql).bind(eventId,revision,recipient.revision,sheet.revision,snapshot.snapshotHash,credentials.tokenHash,credentials.codeHash,expires,actor,eventId,recipient.revision,sheet.revision,snapshot.snapshotHash,eventId,sheet.revision,sheet.payload,planningRevision,eventId,proof,eventId,proof,input.expectedGrantRevision,eventId,input.expectedGrantRevision,input.expectedGrantRevision);
 const audit=db.prepare("INSERT INTO ops_operations_audit(id,event_id,record_type,record_id,action,payload,actor_id) SELECT ?,?,?,?,?,?,? WHERE changes()=1").bind(crypto.randomUUID(),eventId,"venue-handover-grant",eventId,"issued",JSON.stringify({revision,sheetRevision:sheet.revision,recipientRevision:recipient.revision,expiresAt:expires}),actor);
 const [result]=await db.batch([write,audit]);
 if(!result.meta?.changes)return {ok:false,error:"REVISION_CONFLICT",status:409};
 // Plain credentials are returned only once, never placed in audit or storage.
 return {ok:true,revision,expiresAt:expires,token:credentials.token,accessCode:credentials.accessCode};
}
export async function revokeVenueGrant(db,{eventId,expectedGrantRevision,actor}){
 if(!int(expectedGrantRevision)||expectedGrantRevision<1)return {ok:false,error:"INVALID_VENUE_GRANT_REVISION",status:422};
 const revision=expectedGrantRevision+1;
 const write=db.prepare("UPDATE ops_venue_handover_grant SET revision=?,revoked_at=unixepoch() WHERE event_id=? AND revision=? AND revoked_at IS NULL").bind(revision,eventId,expectedGrantRevision);
 const audit=db.prepare("INSERT INTO ops_operations_audit(id,event_id,record_type,record_id,action,payload,actor_id) SELECT ?,?,?,?,?,?,? WHERE changes()=1").bind(crypto.randomUUID(),eventId,"venue-handover-grant",eventId,"revoked",JSON.stringify({revision}),actor);
 const [result]=await db.batch([write,audit]);
 return result.meta?.changes?{ok:true,revision,revoked:true}:{ok:false,error:"REVISION_CONFLICT",status:409};
}

 // Keep issuance closed until the public reader is integrated and reviewed.
export const VENUE_PUBLIC_READER_READY=false;
export function venueSharingEnabled(env,origin){
 return VENUE_PUBLIC_READER_READY&&venueGrantOriginAllowed(env.VENUE_HANDOVER_ORIGIN,origin);
}
export async function readVenueGrant(db,eventId){
 return db.prepare("SELECT event_id,revision,recipient_revision,sheet_revision,snapshot_hash,expires_at,revoked_at FROM ops_venue_handover_grant WHERE event_id=?").bind(eventId).first();
}
export function venueGrantManagementView(row,context,enabled,now=Math.floor(Date.now()/1000)){
 const current=venueGrantCurrent(row,context,now);
 const status=!row?"not-issued":row.revoked_at!=null?"revoked":row.expires_at<=now?"expired":current?"current":"review-required";
 const eligible=!!context.snapshot&&context.sheet?.status==="Final"&&!!context.sheet.planner_approved_at&&!!context.sheet.client_approved_at&&recipientStatus(context.recipient,context.snapshot,context.sheet.revision)==="reviewed"&&!!venueGrantExpiry(context.eventDate,now);
 return {revision:row?.revision||0,status,expiresAt:row?.expires_at||null,sharingEnabled:enabled===true,canIssue:enabled===true&&eligible,canRevoke:!!row&&row.revoked_at==null,recipientRevision:context.recipient?.revision||0,snapshotHash:context.snapshot?.snapshotHash||null};
}
export function validVenueGrantRevocation(input){
 return !!input&&typeof input==="object"&&!Array.isArray(input)&&Object.keys(input).length===3&&input.action==="revoke"&&input.confirm===true&&int(input.expectedGrantRevision)&&input.expectedGrantRevision>0;
}
