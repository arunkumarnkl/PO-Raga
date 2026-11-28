import {sha256Hex} from "./auth.mjs";
import {connectedGmailSender,sendConnectedGmail} from "./email-accounts.mjs";
import {constantVenueDigest,venueGrantCurrent,venueSharingEnabled} from "./venue-handover-grant.mjs";
import {cleanVenueRecipient} from "./venue-handover-recipient.mjs";
import {submissionState} from "./event-handover-mail-dispatch.mjs";
const hash=/^[a-f0-9]{64}$/;
const failure=(error,status=409)=>({ok:false,error,status});
export function venueMailKey(id,revision){return "venue-handover:"+JSON.stringify([id,revision]);}
export function validVenueMailInput(input){
 if(!input||typeof input!=="object"||Array.isArray(input)||typeof input.token!=="string"||!hash.test(input.token))return false;
 if(input.action==="preview")return Object.keys(input).length===2;
 return input.action==="send"&&Object.keys(input).length===4&&input.confirm===true&&typeof input.reviewKey==="string"&&hash.test(input.reviewKey);
}
export function venueMailDraft(context,token,sender){
 const {recipient,snapshot,origin,grant}=context,to=cleanVenueRecipient(recipient?.recipient_email);
 if(!to||!snapshot?.preview?.event||typeof token!=="string"||!hash.test(token)||!origin.startsWith("https://"))return null;
 const ref=String(snapshot.preview.event.no||"").replace(/[\r\n]/g," ");
 return {to,from:sender,subject:"Ragasaan · Approved venue handover · "+ref+" · revision "+grant.sheet_revision,
 body:"Dear Venue Team,\n\nThe approved venue handover for event "+ref+" is available using the secure link below.\n\n"+origin+"/venue-handover#"+token+"\n\nYour event planner will provide the separate access code through a separate verified channel. This link expires at "+new Date(grant.expires_at*1000).toISOString()+".\n\nPlease contact your event planner if the link is unavailable or the event details change.\n\nRagasaan Events Team"};
}
const releaseProof=rows=>JSON.stringify(rows.map(r=>({id:r.section_id,fingerprint:r.fingerprint,state:r.state})).sort((a,b)=>a.id.localeCompare(b.id)));
export async function venueMailReview(env,context,input,now=Math.floor(Date.now()/1000),senderLookup=connectedGmailSender){
 if(!venueSharingEnabled(env,context.origin))return failure("VENUE_SHARING_DISABLED",403);
 if(!validVenueMailInput(input)||!venueGrantCurrent(context.grant,context,now))return failure("VENUE_LINK_REVIEW_REQUIRED");
 const tokenHash=await sha256Hex(input.token);
 if(!constantVenueDigest(context.grant.token_hash,tokenHash))return failure("VENUE_LINK_REVIEW_REQUIRED");
 const sender=await senderLookup(env),draft=venueMailDraft(context,input.token,sender);
 if(!draft)return failure("VENUE_RECIPIENT_REVIEW_REQUIRED");
 const key=venueMailKey(context.eventId,context.grant.revision),proof=releaseProof(context.releaseRows);
 const row=await env.DB.prepare("SELECT state FROM po_mail_dispatch WHERE dispatch_key=?").bind(key).first();
 const reviewKey=await sha256Hex(JSON.stringify([key,tokenHash,draft.to,draft.from,draft.subject,context.snapshot.snapshotHash,context.planningRevision,proof,context.grant.expires_at,context.origin]));
 return {ok:true,...draft,reviewKey,state:submissionState(row)};
}
export async function submitVenueMail(env,context,input,send=sendConnectedGmail,review=venueMailReview){
 if(!venueSharingEnabled(env,context.origin))return failure("VENUE_SHARING_DISABLED",403);
 if(!validVenueMailInput(input)||input.action!=="send")return failure("INVALID_VENUE_MAIL",422);
 const draft=await review(env,context,input);
 if(!draft.ok)return draft;
 if(draft.reviewKey!==input.reviewKey)return failure("MAIL_RECIPIENTS_CHANGED_REFRESH");
 if(!draft.from)return failure("MAILBOX_CONNECTION_REQUIRED");
 if(draft.state!=="not-sent")return failure("HANDOVER_ALREADY_SUBMITTED_OR_PENDING");
 const {eventId,sheet,recipient,snapshot,grant,planningRevision,releaseRows,actor}=context;
 const key=venueMailKey(eventId,grant.revision),proof=releaseProof(releaseRows),db=env.DB;
 const claim=await db.prepare("INSERT OR IGNORE INTO po_mail_dispatch(dispatch_key,sender,recipients,actor,state) SELECT ?,?,?,?,'pending' WHERE EXISTS(SELECT 1 FROM ops_venue_handover_grant g JOIN ops_venue_handover_recipient r ON r.event_id=g.event_id JOIN ops_event_sheet s ON s.event_id=g.event_id JOIN weekly_planning_state w ON w.singleton=1 WHERE g.event_id=? AND g.revision=? AND g.token_hash=? AND g.expires_at=? AND g.expires_at>unixepoch() AND g.revoked_at IS NULL AND g.snapshot_hash=? AND r.revision=g.recipient_revision AND r.revision=? AND r.status='reviewed' AND r.recipient_email=? AND r.snapshot_hash=g.snapshot_hash AND r.sheet_revision=g.sheet_revision AND s.revision=g.sheet_revision AND s.revision=? AND s.status='Final' AND s.planner_approved_at IS NOT NULL AND s.client_approved_at IS NOT NULL AND s.payload=? AND w.revision=? AND (SELECT COUNT(*) FROM ops_event_section_release WHERE event_id=g.event_id)=json_array_length(?) AND NOT EXISTS(SELECT 1 FROM ops_event_section_release x WHERE x.event_id=g.event_id AND NOT EXISTS(SELECT 1 FROM json_each(?) j WHERE json_extract(j.value,'$.id')=x.section_id AND json_extract(j.value,'$.fingerprint')=x.fingerprint AND json_extract(j.value,'$.state')=x.state)))").bind(key,draft.from,draft.to,actor,eventId,grant.revision,grant.token_hash,grant.expires_at,snapshot.snapshotHash,recipient.revision,draft.to,sheet.revision,sheet.payload,planningRevision,proof,proof).run();
 if(!claim.meta?.changes)return failure("HANDOVER_ALREADY_SUBMITTED_OR_CHANGED");
 try{
  const sender=await send(env,{to:draft.to,cc:"",replyTo:"",subject:draft.subject,body:draft.body,expectedSender:draft.from});
  const saved=await db.prepare("UPDATE po_mail_dispatch SET state='submitted',sender=? WHERE dispatch_key=? AND state='pending'").bind(sender,key).run();
  return saved.meta?.changes?{ok:true,state:"submitted"}:failure("HANDOVER_STATUS_UNKNOWN_CHECK_SENT_ITEMS");
 }catch(e){
  if(["MAILBOX_CONNECTION_REQUIRED","GMAIL_RECONNECT_REQUIRED","INVALID_MAIL_ROUTE","MAIL_RECIPIENTS_CHANGED_REFRESH"].includes(e?.message)){
   await db.prepare("DELETE FROM po_mail_dispatch WHERE dispatch_key=? AND state='pending'").bind(key).run();
   return failure(e.message);
  }
  return failure("HANDOVER_STATUS_UNKNOWN_CHECK_SENT_ITEMS");
 }
}
