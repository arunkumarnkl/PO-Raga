import {connectedGmailSender,sendConnectedGmail} from "./email-accounts.mjs";
export const MAIL_ROUTES=Object.freeze({
 staffingFrom:"eventsteam4@ragasaan.com",
 staffingCc:"staffing@ragasaan.com",
 poFrom:"kumar@ragasaan.com"
});
export async function getMailRoutes(env){
 let row;
 try{row=await env.DB?.prepare("SELECT staffing_from,staffing_cc,po_from FROM po_email_sender_settings WHERE singleton=1").first();}
 catch(e){if(!/no such table: po_email_sender_settings/i.test(e.message))throw e;}
 return {staffingFrom:row?.staffing_from||MAIL_ROUTES.staffingFrom,staffingCc:row?.staffing_cc||MAIL_ROUTES.staffingCc,poFrom:row?.po_from||MAIL_ROUTES.poFrom};
}
export const DOCX_MIME="application/vnd.openxmlformats-officedocument.wordprocessingml.document";
export function normalizeEmailList(value){
 if(typeof value!=="string"||/[\r\n]/.test(value))return null;
 const list=value.split(/[;,]/).map(item=>item.trim()).filter(Boolean);
 if(!list.length||list.length>10||list.some(item=>item.length>254||!/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9.-]+\.[a-z0-9-]+$/i.test(item)))return null;
 const seen=new Set();
 return list.filter(x=>{const k=x.toLowerCase();if(seen.has(k))return false;seen.add(k);return true;}).join(", ");
}
export function externalMailGroup(value,routes=MAIL_ROUTES){
 const blocked=new Set([...Object.values(MAIL_ROUTES),routes.staffingFrom,routes.staffingCc,routes.poFrom,routes.gmailSender].filter(Boolean).map(x=>x.toLowerCase()));
 return normalizeEmailList(value)?.split(", ").filter(x=>!blocked.has(x.toLowerCase())).join(", ")||"";
}
export function vendorMailGroup(vendor,routes){
 return externalMailGroup(vendor?.mail_group,routes);
}
export function warehouseMailGroup(vendors,routes){
 const unit=vendors.filter(v=>String(v.vendor_name||"").trim().toLowerCase()==="ragasaan-unit");
 return unit.length===1?normalizeEmailList(unit[0]?.mail_group)?.split(", ").filter(x=>x.toLowerCase()!==routes?.gmailSender?.toLowerCase()).join(", ")||"":"";
}
export function mailConfigured(env){
 return Boolean(env.MS_GRAPH_TENANT_ID&&env.MS_GRAPH_CLIENT_ID&&env.MS_GRAPH_CLIENT_SECRET);
}
export async function graphAccessToken(env){
 if(!mailConfigured(env))throw Error("MAILBOX_CONNECTION_REQUIRED");
 const response=await fetch("https://login.microsoftonline.com/"+encodeURIComponent(env.MS_GRAPH_TENANT_ID)+"/oauth2/v2.0/token",{method:"POST",body:new URLSearchParams({
  client_id:env.MS_GRAPH_CLIENT_ID,client_secret:env.MS_GRAPH_CLIENT_SECRET,grant_type:"client_credentials",scope:"https://graph.microsoft.com/.default"
 }),redirect:"error"});
 if(!response.ok)throw Error("MAILBOX_AUTHORIZATION_FAILED");
 const token=(await response.json()).access_token;
 if(!token)throw Error("MAILBOX_AUTHORIZATION_FAILED");
 return token;
}
export function postGraphMail(token,sender,message){
 return fetch("https://graph.microsoft.com/v1.0/users/"+encodeURIComponent(sender)+"/sendMail",{method:"POST",
  headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({message,saveToSentItems:true}),redirect:"error"});
}
export async function getLiveMailSettings(env){
 const [routes,gmailSender]=await Promise.all([getMailRoutes(env),connectedGmailSender(env)]);
 return {...routes,gmailSender,directMail:!!gmailSender};
}
export async function sendRoutedMail(env,{kind,dispatchKey,to,cc="",replyTo="",subject,body,from,actor}){
 if(!["staffing","drinks","cclg"].includes(kind)||!normalizeEmailList(to))throw Error("INVALID_MAIL_ROUTE");
 if(!from)throw Error("MAILBOX_CONNECTION_REQUIRED");
 const dispatch=await env.DB.prepare("INSERT OR IGNORE INTO po_mail_dispatch(dispatch_key,sender,recipients,actor,state) VALUES(?,?,?,?,'pending')")
  .bind(dispatchKey,from,to,actor).run();
 if(!dispatch.meta?.changes)throw Error("PO_ALREADY_SUBMITTED_OR_PENDING");
 try{
  const sender=await sendConnectedGmail(env,{to,cc,replyTo,subject,body,expectedSender:from});
  await env.DB.prepare("UPDATE po_mail_dispatch SET state='submitted',sender=? WHERE dispatch_key=?").bind(sender,dispatchKey).run();
 }catch(e){
  // Preserve pending state if the provider may already have accepted the email.
  if(["MAILBOX_CONNECTION_REQUIRED","GMAIL_RECONNECT_REQUIRED","INVALID_MAIL_ROUTE","MAIL_RECIPIENTS_CHANGED_REFRESH"].includes(e.message))
   await env.DB.prepare("DELETE FROM po_mail_dispatch WHERE dispatch_key=? AND state='pending'").bind(dispatchKey).run();
  throw e;
 }
}
export async function sendSavedPO(env,{order,source,vendorId,actor,...draft}){
 return sendRoutedMail(env,{...draft,kind:"drinks",dispatchKey:JSON.stringify([order.id,order.revision,source,vendorId]),actor});
}
