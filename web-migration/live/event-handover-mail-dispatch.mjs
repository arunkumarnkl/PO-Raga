import {sha256Hex} from "./auth.mjs";
import {connectedGmailSender,sendConnectedGmail} from "./email-accounts.mjs";
import {scopedHandoverDrafts} from "./event-handover-email.mjs";
export function handoverDispatchKey(eventId,revision,department){return "handover:"+JSON.stringify([eventId,revision,department]);}
export function submissionState(row){return row?.state==="submitted"?"submitted":row?"pending-review":"not-sent"}
export function validHandoverSend(input){
 return !!input&&typeof input==="object"&&!Array.isArray(input)&&Object.keys(input).length===3&&input.confirm===true&&typeof input.department==="string"&&["Operations","Kitchen","Staffing","Bar","Warehouse","Finance","Venue"].includes(input.department)&&typeof input.reviewKey==="string"&&/^[a-f0-9]{64}$/.test(input.reviewKey);
}
const releaseProof=rows=>JSON.stringify(rows.map(r=>({id:r.section_id,fingerprint:r.fingerprint,state:r.state})).sort((a,b)=>a.id.localeCompare(b.id)));
export async function reviewedHandoverEmails(env,{progress,settings,origin,planningRevision,releaseRows}){
 const sender=await connectedGmailSender(env),proof=releaseProof(releaseRows),drafts=[];
 for(const draft of scopedHandoverDrafts(progress,settings.recipients,origin)){
  const key=handoverDispatchKey(progress.id,progress.revision,draft.department);
  const row=await env.DB.prepare("SELECT state FROM po_mail_dispatch WHERE dispatch_key=?").bind(key).first();
  const reviewKey=await sha256Hex(JSON.stringify([key,sender,settings.revision,planningRevision,proof,draft]));
  drafts.push({...draft,from:sender,reviewKey,state:submissionState(row)});
 }
 return drafts;
}
export async function submitHandoverEmail(env,{input,eventId,sheet,planningRevision,settings,releaseRows,drafts,actor,origin},send=sendConnectedGmail){
 if(!validHandoverSend(input))return {ok:false,error:"INVALID_HANDOVER_SEND",status:422};
 const draft=drafts.find(d=>d.department===input.department&&d.reviewKey===input.reviewKey);
 if(!draft)return {ok:false,error:"MAIL_RECIPIENTS_CHANGED_REFRESH",status:409};
 if(!draft.from)return {ok:false,error:"MAILBOX_CONNECTION_REQUIRED",status:409};
 if(!origin.startsWith("https://"))return {ok:false,error:"SECURE_HANDOVER_LINK_REQUIRED",status:409};
 if(draft.state!=="not-sent")return {ok:false,error:"HANDOVER_ALREADY_SUBMITTED_OR_PENDING",status:409};
 const key=handoverDispatchKey(eventId,sheet.revision,draft.department),proof=releaseProof(releaseRows),db=env.DB;
 // Atomically claim only the reviewed release, Planning and recipient revisions.
 // A changed section fingerprint or state also invalidates the reviewed email.
 const claim=await db.prepare("INSERT OR IGNORE INTO po_mail_dispatch(dispatch_key,sender,recipients,actor,state) SELECT ?,?,?,?,'pending' WHERE EXISTS(SELECT 1 FROM ops_event_sheet WHERE event_id=? AND revision=? AND status='Final' AND planner_approved_at IS NOT NULL AND client_approved_at IS NOT NULL AND payload=?) AND EXISTS(SELECT 1 FROM weekly_planning_state WHERE singleton=1 AND revision=?) AND EXISTS(SELECT 1 FROM ops_handover_email_settings WHERE singleton=1 AND revision=?) AND (SELECT COUNT(*) FROM ops_event_section_release WHERE event_id=?)=json_array_length(?) AND NOT EXISTS(SELECT 1 FROM ops_event_section_release r WHERE r.event_id=? AND NOT EXISTS(SELECT 1 FROM json_each(?) j WHERE json_extract(j.value,'$.id')=r.section_id AND json_extract(j.value,'$.fingerprint')=r.fingerprint AND json_extract(j.value,'$.state')=r.state))").bind(key,draft.from,draft.to,actor,eventId,sheet.revision,sheet.payload,planningRevision,settings.revision,eventId,proof,eventId,proof).run();
 if(!claim.meta?.changes)return {ok:false,error:"HANDOVER_ALREADY_SUBMITTED_OR_CHANGED",status:409};
 try{
  const sender=await send(env,{to:draft.to,cc:"",replyTo:"",subject:draft.subject,body:draft.body,expectedSender:draft.from});
  const saved=await db.prepare("UPDATE po_mail_dispatch SET state='submitted',sender=? WHERE dispatch_key=? AND state='pending'").bind(sender,key).run();
  if(!saved.meta?.changes)return {ok:false,error:"HANDOVER_STATUS_UNKNOWN_CHECK_SENT_ITEMS",status:409};
  return {ok:true,state:"submitted",department:draft.department};
 }catch(e){
  // Only errors known to occur before submission can safely release the claim.
  if(["MAILBOX_CONNECTION_REQUIRED","GMAIL_RECONNECT_REQUIRED","INVALID_MAIL_ROUTE","MAIL_RECIPIENTS_CHANGED_REFRESH"].includes(e.message)){
   await db.prepare("DELETE FROM po_mail_dispatch WHERE dispatch_key=? AND state='pending'").bind(key).run();
   return {ok:false,error:e.message,status:409};
  }
  return {ok:false,error:"HANDOVER_STATUS_UNKNOWN_CHECK_SENT_ITEMS",status:409};
 }
}

export function automaticHandoverAllowed(configuredOrigin,requestOrigin){
 if(typeof configuredOrigin!=="string"||typeof requestOrigin!=="string"||!configuredOrigin.startsWith("https://"))return false;
 return configuredOrigin===requestOrigin;
}
export async function automaticHandoverEmails(env,{eventId,sheet,planningRevision,settings,releaseRows,progress,actor,origin},submit=submitHandoverEmail,review=reviewedHandoverEmails){
 const amendment=progress?.handoverNotice?.kind==="amendment";
 const enabled=(settings.automaticDepartments||[]).filter(d=>!amendment||progress.handoverNotice.affectedDepartments?.includes(d));
 if(!enabled.length)return {enabled:0,submitted:0,review:0};
 if(!automaticHandoverAllowed(env.HANDOVER_AUTOMATIC_MAIL_ORIGIN,origin))return {enabled:enabled.length,submitted:0,review:enabled.length,reason:"AUTOMATIC_HANDOVER_ORIGIN_NOT_ENABLED"};
 // Separate deployment opt-in; existing automatic final-mail settings alone do not enable amendment mail.
 if(amendment&&!automaticHandoverAllowed(env.HANDOVER_AUTOMATIC_AMENDMENT_ORIGIN,origin))return {enabled:enabled.length,submitted:0,review:enabled.length,reason:"AUTOMATIC_AMENDMENT_ORIGIN_NOT_ENABLED"};
 let drafts;
 try{drafts=await review(env,{progress,settings,origin,planningRevision,releaseRows});}
 catch{return {enabled:enabled.length,submitted:0,review:enabled.length,reason:"HANDOVER_EMAIL_REVIEW_REQUIRED"};}
 let submitted=0,needsReview=0;
 // Every enabled department must be accounted for, even when no document is released.
 for(const department of enabled){
  const matches=drafts.filter(d=>d.department===department);
  if(matches.length!==1){needsReview++;continue;}
  const draft=matches[0];
  if(draft.state==="submitted"){submitted++;continue;}
  if(draft.state!=="not-sent"||!draft.from){needsReview++;continue;}
  try{
   const result=await submit(env,{input:{department:draft.department,reviewKey:draft.reviewKey,confirm:true},eventId,sheet,planningRevision,settings,releaseRows,drafts,actor,origin});
   if(result.ok)submitted++;else needsReview++;
  }catch{needsReview++;}
 }
 return {enabled:enabled.length,submitted,review:needsReview};
}
