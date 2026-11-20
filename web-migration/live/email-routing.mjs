export const MAIL_ROUTES=Object.freeze({
 staffingFrom:"eventsteam@ragasaan.com",
 staffingCc:"staffing@ragasaan.com",
 poFrom:"kumar@ragasaan.com"
});
export function normalizeStaffingSender(value){
 if(typeof value!=="string"||/[\r\n]/.test(value))return null;
 const email=value.trim().toLowerCase();
 return email.length<=254&&/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@ragasaan\.com$/.test(email)?email:null;
}
export async function readMailRoutes(db){
 const row=await db.prepare("SELECT staffing_from FROM po_live_mail_settings WHERE singleton=1").first();
 return {...MAIL_ROUTES,staffingFrom:normalizeStaffingSender(row?.staffing_from)||MAIL_ROUTES.staffingFrom};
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
 const internal=new Set([...Object.values(MAIL_ROUTES),...Object.values(routes)]);
 return normalizeEmailList(value)?.split(", ").filter(x=>!internal.has(x.toLowerCase())).join(", ")||"";
}
export function vendorMailGroup(vendor){
 return externalMailGroup(vendor?.mail_group);
}
export function warehouseMailGroup(vendors){
 const unit=vendors.filter(v=>String(v.vendor_name||"").trim().toLowerCase()==="ragasaan-unit");
 return unit.length===1?normalizeEmailList(unit[0]?.mail_group)||"":"";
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
const addresses=route=>route.split(",").map(address=>({emailAddress:{address:address.trim()}}));
function attachmentBase64(bytes){
 let binary="";
 for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
 return btoa(binary);
}
export async function sendRoutedMail(env,{kind,dispatchKey,to,subject,body,attachment,actor},routes=MAIL_ROUTES){
 if(!mailConfigured(env))throw Error("MAILBOX_CONNECTION_REQUIRED");
 if(!["staffing","drinks","cclg"].includes(kind)||!normalizeEmailList(to))throw Error("INVALID_MAIL_ROUTE");
 const sender=kind==="staffing"?routes.staffingFrom:MAIL_ROUTES.poFrom;
 const cc=kind==="staffing"?MAIL_ROUTES.staffingCc:"";
 const message={subject,body:{contentType:"Text",content:body},toRecipients:addresses(to)};
 if(cc)message.ccRecipients=addresses(cc);
 if(attachment)message.attachments=[{"@odata.type":"#microsoft.graph.fileAttachment",name:attachment.filename,
  contentType:attachment.contentType,contentBytes:attachmentBase64(attachment.bytes)}];
 const token=await graphAccessToken(env);
 const insert=await env.DB.prepare("INSERT OR IGNORE INTO po_mail_dispatch(dispatch_key,sender,recipients,actor,state) VALUES(?,?,?,?,'pending')").bind(dispatchKey,sender,to,actor).run();
 if(!insert.meta?.changes)throw Error("PO_ALREADY_SUBMITTED_OR_PENDING");
 const response=await postGraphMail(token,sender,message);
 if(response.status!==202){
  if(response.status>=400&&response.status<500)await env.DB.prepare("DELETE FROM po_mail_dispatch WHERE dispatch_key=? AND state='pending'").bind(dispatchKey).run();
  throw Error("MAIL_SUBMISSION_FAILED_CHECK_SENT_ITEMS");
 }
 await env.DB.prepare("UPDATE po_mail_dispatch SET state='submitted' WHERE dispatch_key=?").bind(dispatchKey).run();
}
export async function sendSavedPO(env,{order,source,vendorId,sender,to,filename,bytes,actor}){
 if(sender&&String(sender).toLowerCase()!==MAIL_ROUTES.poFrom)throw Error("INVALID_MAIL_ROUTE");
 return sendRoutedMail(env,{kind:"drinks",dispatchKey:JSON.stringify([order.id,order.revision,source,vendorId]),to,
  subject:"Purchase order "+order.po_number+" · "+order.venue,
  body:"Please find the purchase order attached for "+order.venue+" on "+order.event_date+".",
  attachment:{filename,bytes,contentType:DOCX_MIME},actor});
}
