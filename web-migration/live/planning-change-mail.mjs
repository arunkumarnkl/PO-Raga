import {buildPlanningMail} from "./planning-mail.mjs";
import {getLiveMailSettings,sendRoutedMail} from "./email-routing.mjs";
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
   for(const old of previous.drafts)if(!current.drafts.some(d=>d.id===old.id))report.warnings.push(old.label+" · previous allocation removed; review cancellation with recipient.");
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
