import {normalizeEmailList} from "./email-routing.mjs";
import {connectedGmailSender,sendConnectedGmail} from "./email-accounts.mjs";
import {PRODUCTION_ORIGIN} from "./public/menu-staging-origin.mjs";
import {sameSummaryScope,combineTaskAlerts} from "./public/task-overview-summary.mjs";
const validId=v=>typeof v==="string"&&v.length>0&&v.length<=128&&!/[\x00-\x1f\x7f]/.test(v);
const validView=v=>["planner","finance"].includes(v);
export function cleanReminderInput(v){
 if(!v||typeof v!=="object"||Array.isArray(v)||Object.keys(v).length!==10||!["userId","view","revision","enabled","recipient","localHour","weekdaysOnly","includeOverdue","includeToday","confirm"].every(k=>Object.hasOwn(v,k)))return null;
 if(!validId(v.userId)||!validView(v.view)||!Number.isSafeInteger(v.revision)||v.revision<0||v.revision>=2147483647||!Number.isInteger(v.localHour)||v.localHour<0||v.localHour>23||![v.enabled,v.weekdaysOnly,v.includeOverdue,v.includeToday,v.confirm].every(x=>typeof x==="boolean")||typeof v.recipient!=="string")return null;
 const recipient=v.recipient.trim()?normalizeEmailList(v.recipient):"";
 if(recipient===null||recipient.includes(",")||/[;,]/.test(v.recipient)||v.enabled&&(!recipient||!v.confirm||!v.includeOverdue&&!v.includeToday))return null;
 return {...v,recipient};
}
export function reminderMailEnabled(env){
 return env?.TASK_REMINDER_MAIL_ENABLED==="yes"&&env?.TASK_REMINDER_MAIL_ORIGIN===PRODUCTION_ORIGIN&&!env?.MENU_STAGING_DB&&typeof env?.TASK_REMINDER_MAIL_DOMAIN==="string"&&/^[a-z0-9.-]+\.[a-z0-9-]+$/i.test(env.TASK_REMINDER_MAIL_DOMAIN);
}
export function reminderRecipientAllowed(env,recipient){
 return reminderMailEnabled(env)&&typeof recipient==="string"&&recipient.toLowerCase().endsWith("@"+env.TASK_REMINDER_MAIL_DOMAIN.toLowerCase())&&normalizeEmailList(recipient)===recipient&&!/[;,]/.test(recipient);
}
export function reminderClock(now){
 const parts=Object.fromEntries(new Intl.DateTimeFormat("en-GB",{timeZone:"Europe/London",year:"numeric",month:"2-digit",day:"2-digit",weekday:"short",hour:"2-digit",hourCycle:"h23"}).formatToParts(now).map(x=>[x.type,x.value]));
 return {date:parts.year+"-"+parts.month+"-"+parts.day,hour:Number(parts.hour),weekend:["Sat","Sun"].includes(parts.weekday)};
}
const dispatchKey=(userId,view,date)=>"task-reminder:"+JSON.stringify([userId,view,date]);
export async function readReminder(db,userId,view,binding){
 if(!validId(userId)||!validView(view))throw Error("INVALID_REMINDER_TARGET");
 const row=await db.prepare("SELECT revision,enabled,recipient,local_hour,weekdays_only,include_overdue,include_today,scope_binding FROM ops_task_email_reminder WHERE user_id=? AND view_name=?").bind(userId,view).first();
 const last=await db.prepare("SELECT local_date,state,reason FROM ops_task_email_reminder_run WHERE user_id=? AND view_name=? ORDER BY local_date DESC LIMIT 1").bind(userId,view).first();
 return {userId,view,revision:row?.revision||0,enabled:row?.enabled===1,recipient:row?.recipient||"",localHour:row?.local_hour??9,weekdaysOnly:row?row.weekdays_only===1:true,includeOverdue:row?row.include_overdue===1:true,includeToday:row?row.include_today===1:true,scopeChanged:!!row&&row.scope_binding!==binding,last:last||null};
}
export async function saveReminder(db,input,binding,actor){
 const v=cleanReminderInput(input);if(!v||typeof binding!=="string"||! /^[a-f0-9]{64}$/.test(binding))return {ok:false,error:"INVALID_REMINDER_SETTINGS",status:422};
 const next=v.revision+1;
 const write=db.prepare("INSERT INTO ops_task_email_reminder(user_id,view_name,revision,enabled,recipient,local_hour,weekdays_only,include_overdue,include_today,scope_binding,updated_by) SELECT ?,?,?,?,?,?,?,?,?,?,? WHERE (?=0 OR EXISTS(SELECT 1 FROM ops_task_email_reminder WHERE user_id=? AND view_name=? AND revision=?)) AND EXISTS(SELECT 1 FROM auth_users u WHERE u.id=? AND u.must_reset=0 AND NOT EXISTS(SELECT 1 FROM auth_user_deletions d WHERE d.user_id=u.id)) ON CONFLICT(user_id,view_name) DO UPDATE SET revision=excluded.revision,enabled=excluded.enabled,recipient=excluded.recipient,local_hour=excluded.local_hour,weekdays_only=excluded.weekdays_only,include_overdue=excluded.include_overdue,include_today=excluded.include_today,scope_binding=excluded.scope_binding,updated_by=excluded.updated_by,updated_at=unixepoch() WHERE ops_task_email_reminder.revision=?").bind(v.userId,v.view,next,Number(v.enabled),v.recipient,v.localHour,Number(v.weekdaysOnly),Number(v.includeOverdue),Number(v.includeToday),binding,actor,v.revision,v.userId,v.view,v.revision,v.userId,v.revision);
 const audit=db.prepare("INSERT INTO ops_operations_audit(id,event_id,record_type,record_id,action,payload,actor_id) SELECT ?,?,?,?,?,?,? WHERE changes()=1").bind(crypto.randomUUID(),"","task-reminder",JSON.stringify([v.userId,v.view]),"updated",JSON.stringify({revision:next,enabled:v.enabled,localHour:v.localHour}),actor);
 const [result]=await db.batch([write,audit]);return result.meta?.changes?{ok:true,revision:next}:{ok:false,error:"REMINDER_REVISION_OR_ACCOUNT_CHANGED",status:409};
}
export async function reminderDigest(account,view,getPage){
 const pages=[];let first=null,last=null;
 for(let page=0;page<5;page++){
  const r=await getPage(account,view,page,first?.range);
  if(!r?.ok||!r.alerts||first&&!sameSummaryScope(first,r,page))throw Error("REMINDER_SCOPE_CHANGED");
  first??=r;last=r;pages.push(r.alerts);if(!r.hasMore)break;
 }
 if(!last||last.hasMore)throw Error("REMINDER_RANGE_INCOMPLETE");
 const digest=combineTaskAlerts(pages);
 // Only counts are included in an email, never event references, task text or notes.
 return {today:first.today,range:first.range,overdue:digest.overdue,dueToday:digest.dueToday};
}
export function reminderMessage(row,digest,origin=PRODUCTION_ORIGIN){
 const overdue=row.include_overdue===1?digest.overdue:0,today=row.include_today===1?digest.dueToday:0;
 if(!overdue&&!today)return null;
 return {to:row.recipient,subject:"Ragasaan task reminder · "+(row.view_name==="finance"?"Finance":"Planning")+" · "+digest.today,body:["Your current Ragasaan task reminders:",...(row.include_overdue===1?["Overdue: "+overdue]:[]),...(row.include_today===1?["Due today: "+today]:[]),"Event date range: "+digest.range.from+" to "+digest.range.to,"Sign in to review the current tasks: "+origin,"Counts reflect saved records at the time of checking."].join("\n")};
}
export async function runTaskEmailReminders(env,{resolveAccount,getPage,now=new Date(),send=sendConnectedGmail,senderFor=connectedGmailSender}){
 if(!reminderMailEnabled(env))return {enabled:false,processed:0};
 const clock=reminderClock(now),db=env.DB;
 const rows=(await db.prepare("SELECT r.* FROM ops_task_email_reminder r WHERE enabled=1 AND local_hour=? AND (weekdays_only=0 OR ?=0) AND NOT EXISTS(SELECT 1 FROM ops_task_email_reminder_run x WHERE x.user_id=r.user_id AND x.view_name=r.view_name AND x.local_date=?) ORDER BY r.user_id,r.view_name LIMIT 3").bind(clock.hour,Number(clock.weekend),clock.date).all()).results||[];
 let processed=0;
 for(const row of rows){
  const claim=await db.prepare("INSERT OR IGNORE INTO ops_task_email_reminder_run(user_id,view_name,local_date,settings_revision,state) SELECT ?,?,?,?,'checking' WHERE EXISTS(SELECT 1 FROM ops_task_email_reminder WHERE user_id=? AND view_name=? AND revision=? AND enabled=1)").bind(row.user_id,row.view_name,clock.date,row.revision,row.user_id,row.view_name,row.revision).run();
  if(!claim.meta?.changes)continue;processed++;
  const finish=(state,reason="")=>db.prepare("UPDATE ops_task_email_reminder_run SET state=?,reason=?,updated_at=unixepoch() WHERE user_id=? AND view_name=? AND local_date=? AND state='checking'").bind(state,reason,row.user_id,row.view_name,clock.date).run();
  try{
   if(!reminderRecipientAllowed(env,row.recipient)){await finish("review","RECIPIENT_DOMAIN_NOT_ALLOWED");continue;}
   const account=await resolveAccount(row.user_id,row.view_name);
   if(!account||account.binding!==row.scope_binding){await finish("review","ACCOUNT_SCOPE_CHANGED");continue;}
   const digest=await reminderDigest(account,row.view_name,getPage);
   if(digest.today!==clock.date){await finish("review","REMINDER_DATE_CHANGED");continue;}
   const message=reminderMessage(row,digest);
   if(!message){await finish("empty");continue;}
   const sender=await senderFor(env);
   if(!sender){await finish("review","MAILBOX_CONNECTION_REQUIRED");continue;}
   const current=await resolveAccount(row.user_id,row.view_name);
   if(!current||current.binding!==row.scope_binding){await finish("review","ACCOUNT_SCOPE_CHANGED");continue;}
   const key=dispatchKey(row.user_id,row.view_name,clock.date);
   const mailClaim=await db.prepare("INSERT OR IGNORE INTO po_mail_dispatch(dispatch_key,sender,recipients,actor,state) SELECT ?,?,?,?,'pending' WHERE EXISTS(SELECT 1 FROM ops_task_email_reminder WHERE user_id=? AND view_name=? AND revision=? AND enabled=1 AND recipient=? AND scope_binding=?)").bind(key,sender,row.recipient,row.updated_by,row.user_id,row.view_name,row.revision,row.recipient,row.scope_binding).run();
   if(!mailClaim.meta?.changes){await finish("review","REMINDER_ALREADY_CLAIMED_OR_CHANGED");continue;}
   try{
    const from=await send(env,{...message,cc:"",replyTo:"",expectedSender:sender});
    const saved=await db.prepare("UPDATE po_mail_dispatch SET state='submitted',sender=? WHERE dispatch_key=? AND state='pending'").bind(from,key).run();
    await finish(saved.meta?.changes?"submitted":"review",saved.meta?.changes?"":"SUBMISSION_STATUS_UNKNOWN");
   }catch{await finish("review","SUBMISSION_STATUS_UNKNOWN");}
  }catch{await finish("review","REMINDER_CHECK_FAILED");}
 }
 return {enabled:true,processed};
}
