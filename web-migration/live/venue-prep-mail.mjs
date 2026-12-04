import {sha256Hex} from "./auth.mjs";
import {connectedGmailSender,sendConnectedGmail} from "./email-accounts.mjs";
import {cleanVenueRecipient} from "./venue-handover-recipient.mjs";
import {venuePrepDocx} from "./venue-prep-document.mjs";
import {submissionState} from "./event-handover-mail-dispatch.mjs";
const fail=(error,status=409)=>({ok:false,error,status});
const keyFor=c=>"venue-prep:"+JSON.stringify([c.eventId,c.prev.revision]);
const base64=bytes=>{let result="";for(let i=0;i<bytes.length;i+=8192)result+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(result);};
export async function reviewVenuePrepMail(env,c,senderLookup=connectedGmailSender){
 if(!c.canIssue||!c.origin.startsWith("https://"))return fail("VENUE_PREP_REVIEW_REQUIRED");
 const to=cleanVenueRecipient(c.prev.recipient_email);if(!to)return fail("VENUE_RECIPIENT_REVIEW_REQUIRED");
 const from=await senderLookup(env),revision=c.prev.revision,key=keyFor(c);
 const attachment="Ragasaan-Venue-Prep-r"+revision+".docx";
 const subject="Ragasaan · Venue Mis-en-place · "+String(c.event.title||"Event").replace(/[\r\n]/g," ")+" · Revision "+revision;
 const body="Dear Venue Team,\n\nPlease find attached the reviewed venue equipment preparation requirements for "+[c.event.title,c.event.date,c.event.venue].filter(Boolean).join(" · ")+".\n\nPlease confirm availability and advise the event planner of any shortages or changes. This is a venue preparation sheet, not a purchase order.\n\nRagasaan Events Team";
 const row=await env.DB.prepare("SELECT state FROM po_mail_dispatch WHERE dispatch_key=?").bind(key).first();
 const reviewKey=await sha256Hex(JSON.stringify([key,to,from,subject,body,c.prev.payload,c.eventSheet.revision,c.eventSheet.payload,c.planningRevision,c.origin]));
 return {ok:true,to,from,subject,body,attachment,revision,reviewKey,state:submissionState(row)};
}
export async function submitVenuePrepMail(env,c,input,send=sendConnectedGmail,review=reviewVenuePrepMail){
 if(input?.confirm!==true||typeof input.reviewKey!=="string"||!c.canIssue||input.expectedRevision!==c.prev.revision)return fail("VENUE_PREP_REVIEW_REQUIRED");
 const d=await review(env,c);if(!d.ok)return d;
 if(d.reviewKey!==input.reviewKey)return fail("MAIL_RECIPIENTS_CHANGED_REFRESH");
 if(!d.from)return fail("MAILBOX_CONNECTION_REQUIRED");
 if(d.state!=="not-sent")return fail("HANDOVER_ALREADY_SUBMITTED_OR_PENDING");
 const db=env.DB,key=keyFor(c);
 const bytes=venuePrepDocx(c.event,c.prev.revision,c.payload.lines,{issued:true});
 const contentBytes=base64(bytes);if(contentBytes.length>2000000)return fail("VENUE_PREP_ATTACHMENT_TOO_LARGE",422);
 const claim=await db.prepare("INSERT OR IGNORE INTO po_mail_dispatch(dispatch_key,sender,recipients,actor,state) SELECT ?,?,?,?,'pending' WHERE EXISTS(SELECT 1 FROM ops_venue_miseenplace WHERE event_id=? AND revision=? AND status='Reviewed' AND recipient_email=? AND payload=?) AND EXISTS(SELECT 1 FROM ops_event_sheet WHERE event_id=? AND revision=? AND status='Final' AND planner_approved_at IS NOT NULL AND client_approved_at IS NOT NULL AND payload=?) AND EXISTS(SELECT 1 FROM weekly_planning_state WHERE singleton=1 AND revision=?)").bind(key,d.from,d.to,c.actor,c.eventId,c.prev.revision,c.prev.recipient_email,c.prev.payload,c.eventId,c.eventSheet.revision,c.eventSheet.payload,c.planningRevision).run();
 if(!claim.meta?.changes)return fail("HANDOVER_ALREADY_SUBMITTED_OR_CHANGED");
 try{
  const sender=await send(env,{to:d.to,cc:"",replyTo:"",subject:d.subject,body:d.body,htmlBody:"<p>"+d.body.replace(/[&<>]/g,x=>({"&":"&amp;","<":"&lt;",">":"&gt;"}[x])).replace(/\n/g,"<br>")+"</p>",attachments:[{name:d.attachment,contentType:"application/vnd.openxmlformats-officedocument.wordprocessingml.document",contentBytes}],expectedSender:d.from});
  const saved=await db.prepare("UPDATE po_mail_dispatch SET state='submitted',sender=? WHERE dispatch_key=? AND state='pending'").bind(sender,key).run();
  return saved.meta?.changes?{ok:true,state:"submitted"}:fail("HANDOVER_STATUS_UNKNOWN_CHECK_SENT_ITEMS");
 }catch(e){
  if(["MAILBOX_CONNECTION_REQUIRED","GMAIL_RECONNECT_REQUIRED","INVALID_MAIL_ROUTE","MAIL_RECIPIENTS_CHANGED_REFRESH"].includes(e?.message)){
   await db.prepare("DELETE FROM po_mail_dispatch WHERE dispatch_key=? AND state='pending'").bind(key).run();return fail(e.message);
  }
  return fail("HANDOVER_STATUS_UNKNOWN_CHECK_SENT_ITEMS");
 }
}
