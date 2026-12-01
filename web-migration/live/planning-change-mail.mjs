import {buildPlanningMail,staffingAgencyAllocations} from "./planning-mail.mjs";
import {financeStaffingProjection} from "./review22-staffing.mjs";
import {removedStaffingRows,removedManagerIds,cancellationText} from "./staffing-cancellation.mjs";
import {getLiveMailSettings,sendRoutedMail,externalMailGroup} from "./email-routing.mjs";
import {getMailTemplates} from "./mail-templates.mjs";
import {sha256Hex} from "./auth.mjs";

const kinds=["CCLG","Linen","Furniture","Ice"];
const fingerprint=(e,keys)=>JSON.stringify(keys.map(k=>e?.[k]??null));
const staffKeys=["staffing","waiterShifts","barShifts","specialShifts"];
export function changedPlanningMailKinds(old,next){
 if(!old||!next)return [];
 const changes=[];
 if(fingerprint(old,staffKeys)!==fingerprint(next,staffKeys))changes.push({kind:"staffing"});
 for(const orderType of kinds){
  const key=orderType.toLowerCase(),order=next[key];
  if(order?.finalised===true&&fingerprint(old,[key])!==fingerprint(next,[key]))changes.push({kind:"cclg",orderType});
 }
 return changes;
}
export function changedMailDrafts(previous,current){
 const prior=new Map(previous.map(d=>[d.id,d]));
 return current.filter(d=>{
  const old=prior.get(d.id);
  return !old||old.reviewKey!==d.reviewKey;
 });
}

async function notifyStaffingCancellations(env,session,before,after,next,venues,lookup,routes,previous,current,revision,report){
 const old=before.events.find(e=>e.id===next.id);
 if(!old)return true;
 const venue=venues.find(v=>v.id===next.venueId),oldVenue=venues.find(v=>v.id===old.venueId);
 const project=(e,data,v)=>staffingAgencyAllocations({...e,...financeStaffingProjection(e,null).operations},{...data,venues},v,lookup);
 const prior=project(old,before,oldVenue),latest=project(next,after,venue);
 // A failed or stale allocation calculation is not evidence that staffing was cancelled.
 if([...prior.warnings,...latest.warnings].some(w=>/needs review|no valid staffing agency|record missing/i.test(w))){
  report.warnings.push("Staffing cancellation requires review: one or more allocations could not be verified.");
  return true;
 }
 const eventLabel=[old.title,old.date,oldVenue?.name].filter(Boolean).join(" · ");
 const send=async(draft,rows,remaining)=>{
  const live=await env.DB.prepare("SELECT revision FROM weekly_planning_state WHERE singleton=1").first();
  if(live?.revision!==revision){report.warnings.push("Planning changed again; review the latest cancellation before sending.");return false;}
  const subject="Staffing cancellation / revision · "+eventLabel;
  const body=cancellationText(eventLabel,rows,remaining,{individual:draft.id.startsWith("manager:")});
  const dispatchKey="staffing-cancel:"+await sha256Hex(JSON.stringify([next.id,revision,draft.id,rows]));
  try{await sendRoutedMail(env,{kind:"staffing",dispatchKey,from:draft.from,to:draft.to,cc:draft.cc,replyTo:draft.replyTo,subject,body,actor:session.id});report.submitted++;}
  catch(e){report.warnings.push(draft.label+" · cancellation "+(e.message==="PO_ALREADY_SUBMITTED_OR_PENDING"?"already submitted or pending; check Sent Items.":e.message||"email status unknown; check Sent Items."));}
  return true;
 };
 for(const [id,section] of prior.sections){
  const remaining=latest.sections.get(id)?.rows||[],removed=removedStaffingRows(section.rows,remaining);
  if(!removed.length)continue;
  const draft=previous.drafts.find(d=>d.id===id);
  if(!draft){report.warnings.push("Removed staffing allocation · agency email missing; cancellation needs review.");continue;}
  if(!await send(draft,removed,remaining.length>0))return false;
 }
 // Independent managers were contacts rather than agency order rows; route directly
 // only when an existing, unambiguous individual email is present.
 const managers=[...(before.staffRecords||[]),...(before.teams||[]).flatMap(t=>(t.managerProfiles||[]).map(m=>({...m,agencyId:t.id})))];
 for(const id of removedManagerIds(old,next)){
  const records=managers.filter(m=>m.id===id);
  if(records.length!==1){report.warnings.push("Removed Event Manager · verify manager contact for cancellation.");continue;}
  const m=records[0],agency=m.agencyId||m.agency||(before.teams||[]).find(t=>t.managers?.includes(id));
  if(agency)continue; // agency allocation cancellation handled above
  const to=externalMailGroup(m.email,routes);
  if(!to||to.includes(",")){report.warnings.push(m.name+" · individual manager cancellation email unavailable; verify contact.");continue;}
  if(!await send({id:"manager:"+id,label:m.name,from:routes.gmailSender,to,cc:routes.staffingCc,replyTo:routes.staffingFrom},[{role:"Event Manager: "+m.name,count:1}],true))return false;
 }
 return true;
}

// Never turn a database save into a reported failure because email failed.
// Use the same dispatch key as manual issue to prevent duplicate sends.
export async function notifyPlanningChanges(env,session,before,after,venues,masters,revision,{staff=true,orders=true}={}){
 const report={submitted:0,warnings:[]};
 try{
  const work=after.events.flatMap(next=>changedPlanningMailKinds(before.events.find(e=>e.id===next.id),next).filter(x=>x.kind==="staffing"?staff:orders).map(input=>({next,input})));
  if(!work.length)return report;
  const [routes,templates]=await Promise.all([getLiveMailSettings(env),getMailTemplates(env)]);
  if(!routes.directMail){report.warnings.push("Changes saved. Automatic email not sent: connect the configured Gmail mailbox.");return report;}
  for(const {next,input} of work){
   const options={...input,eventIds:[next.id]},lookup={...masters,vendors:masters.vendors||masters.vendorRows||[]};
   let current,previous={drafts:[],warnings:[]};
   try{current=await buildPlanningMail(options,after,venues,lookup,routes,templates);}
   catch(e){report.warnings.push("Email review required for "+(next.title||next.id)+": "+e.message);continue;}
   try{previous=await buildPlanningMail(options,before,venues,lookup,routes,templates);}catch{}
   report.warnings.push(...current.warnings);
   if(input.kind==="staffing"){if(!await notifyStaffingCancellations(env,session,before,after,next,venues,lookup,routes,previous,current,revision,report))return report;}
   else for(const old of previous.drafts)if(!current.drafts.some(d=>d.id===old.id))report.warnings.push(old.label+" · previous allocation removed; review cancellation with recipient.");
   for(const draft of changedMailDrafts(previous.drafts,current.drafts)){
    if(draft.kind==="staffing"&&(/timing to confirm/i.test(draft.body)||/Reporting\s*·|Finish\s*(?:\n|$)/i.test(draft.body))){report.warnings.push(draft.label+" · confirm all shift timings before emailing.");continue;}
    const latest=await env.DB.prepare("SELECT revision FROM weekly_planning_state WHERE singleton=1").first();
    if(latest?.revision!==revision){report.warnings.push("Planning changed again; review latest email instead.");return report;}
    const dispatchKey=draft.kind==="cclg"?"cclg:"+await sha256Hex(JSON.stringify([draft.eventIds,draft.id,draft.orderKey])):"staffing:"+draft.reviewKey;
    try{await sendRoutedMail(env,{...draft,dispatchKey,actor:session.id});report.submitted++;}
    catch(e){if(e.message!=="PO_ALREADY_SUBMITTED_OR_PENDING")report.warnings.push(draft.label+" · "+(e.message||"Email status unknown; check Sent Items"));}
   }
  }
 }catch(e){report.warnings.push("Changes saved; automatic email needs review ("+(e.message||"mail unavailable")+").");}
 return report;
}
