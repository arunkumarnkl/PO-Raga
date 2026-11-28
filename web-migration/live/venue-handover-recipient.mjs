import {sha256Hex} from "./auth.mjs";
import {venueExternalPreview} from "./venue-external-handover.mjs";
const digest=/^[a-f0-9]{64}$/;
const revision=v=>Number.isSafeInteger(v)&&v>=0&&v<2147483647;
export function cleanVenueRecipient(raw){
 if(typeof raw!=="string"||raw.length>254||/[\x00-\x20\x7f]/.test(raw))return null;
 const parts=raw.split("@");
 if(parts.length!==2||parts[0].length>64||! /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+$/i.test(parts[0])||parts[0].startsWith(".")||parts[0].endsWith(".")||parts[0].includes(".."))return null;
 const domain=parts[1].toLowerCase(),labels=domain.split(".");
 if(labels.length<2||!labels.every(s=>/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(s)))return null;
 return parts[0]+"@"+domain;
}
export function validVenueRecipientReview(input){
 return !!input&&typeof input==="object"&&!Array.isArray(input)&&Object.keys(input).length===5&&input.action==="review"&&revision(input.expectedRevision)&&input.confirm===true&&typeof input.snapshotHash==="string"&&digest.test(input.snapshotHash)&&!!cleanVenueRecipient(input.recipient);
}
export function validVenueRecipientRevocation(input){
 return !!input&&typeof input==="object"&&!Array.isArray(input)&&Object.keys(input).length===3&&input.action==="revoke"&&revision(input.expectedRevision)&&input.expectedRevision>0&&input.confirm===true;
}
export async function venueReviewSnapshot(eventId,progress){
 const preview=venueExternalPreview(progress);if(!preview||typeof eventId!=="string"||progress.id!==eventId)return null;
 return {preview,snapshotHash:await sha256Hex(JSON.stringify(["venue-review-v1",eventId,preview]))};
}
export function recipientStatus(row,snapshot,revision){
 if(!row)return "not-reviewed";
 if(row.status==="revoked")return "revoked";
 return row.status==="reviewed"&&snapshot&&row.sheet_revision===revision&&row.snapshot_hash===snapshot.snapshotHash?"reviewed":"review-required";
}
export async function readVenueRecipient(db,eventId){
 return db.prepare("SELECT revision,sheet_revision,snapshot_hash,recipient_email,status FROM ops_venue_handover_recipient WHERE event_id=?").bind(eventId).first();
}
export function venueRecipientView(row,snapshot,sheetRevision){
 return {revision:row?.revision||0,recipient:row?.recipient_email||"",status:recipientStatus(row,snapshot,sheetRevision),sheetRevision:row?.sheet_revision||null,snapshotHash:snapshot?.snapshotHash||null,sharingEnabled:false};
}
export async function saveVenueRecipient(db,{eventId,input,sheet,planningRevision,snapshot,releaseRows,actor}){
 if(!validVenueRecipientReview(input)||!snapshot||snapshot.snapshotHash!==input.snapshotHash||sheet?.status!=="Final"||!sheet.planner_approved_at||!sheet.client_approved_at)return {ok:false,error:"VENUE_RECIPIENT_REVIEW_REQUIRED",status:409};
 const rev=input.expectedRevision+1,recipient=cleanVenueRecipient(input.recipient);
 const proof=JSON.stringify(releaseRows.map(r=>({id:r.section_id,fingerprint:r.fingerprint,state:r.state})));
 const sql="INSERT INTO ops_venue_handover_recipient(event_id,revision,sheet_revision,snapshot_hash,recipient_email,status,updated_by) SELECT ?,?,?,?,?,'reviewed',? WHERE EXISTS(SELECT 1 FROM ops_event_sheet WHERE event_id=? AND revision=? AND status='Final' AND planner_approved_at IS NOT NULL AND client_approved_at IS NOT NULL AND payload=?) AND EXISTS(SELECT 1 FROM weekly_planning_state WHERE singleton=1 AND revision=?) AND (SELECT COUNT(*) FROM ops_event_section_release WHERE event_id=?)=json_array_length(?) AND NOT EXISTS(SELECT 1 FROM ops_event_section_release r WHERE r.event_id=? AND NOT EXISTS(SELECT 1 FROM json_each(?) j WHERE json_extract(j.value,'$.id')=r.section_id AND json_extract(j.value,'$.fingerprint')=r.fingerprint AND json_extract(j.value,'$.state')=r.state)) AND (?=0 OR EXISTS(SELECT 1 FROM ops_venue_handover_recipient WHERE event_id=? AND revision=?)) ON CONFLICT(event_id) DO UPDATE SET revision=excluded.revision,sheet_revision=excluded.sheet_revision,snapshot_hash=excluded.snapshot_hash,recipient_email=excluded.recipient_email,status='reviewed',updated_by=excluded.updated_by,updated_at=unixepoch() WHERE ops_venue_handover_recipient.revision=?";
 const write=db.prepare(sql).bind(eventId,rev,sheet.revision,snapshot.snapshotHash,recipient,actor,eventId,sheet.revision,sheet.payload,planningRevision,eventId,proof,eventId,proof,input.expectedRevision,eventId,input.expectedRevision,input.expectedRevision);
 const audit=db.prepare("INSERT INTO ops_operations_audit(id,event_id,record_type,record_id,action,payload,actor_id) SELECT ?,?,?,?,?,?,? WHERE changes()=1").bind(crypto.randomUUID(),eventId,"venue-handover-recipient",eventId,"reviewed",JSON.stringify({revision:rev,sheetRevision:sheet.revision}),actor);
 const [result]=await db.batch([write,audit]);
 return result.meta?.changes?{ok:true,revision:rev,status:"reviewed",sharingEnabled:false}:{ok:false,error:"REVISION_CONFLICT",status:409};
}
export async function revokeVenueRecipient(db,{eventId,input,actor}){
 if(!validVenueRecipientRevocation(input))return {ok:false,error:"INVALID_VENUE_RECIPIENT_REVOCATION",status:422};
 const rev=input.expectedRevision+1;
 const write=db.prepare("UPDATE ops_venue_handover_recipient SET revision=?,status='revoked',updated_by=?,updated_at=unixepoch() WHERE event_id=? AND revision=? AND status='reviewed'").bind(rev,actor,eventId,input.expectedRevision);
 const audit=db.prepare("INSERT INTO ops_operations_audit(id,event_id,record_type,record_id,action,payload,actor_id) SELECT ?,?,?,?,?,?,? WHERE changes()=1").bind(crypto.randomUUID(),eventId,"venue-handover-recipient",eventId,"revoked",JSON.stringify({revision:rev}),actor);
 const [result]=await db.batch([write,audit]);
 return result.meta?.changes?{ok:true,revision:rev,status:"revoked",sharingEnabled:false}:{ok:false,error:"REVISION_CONFLICT",status:409};
}
