export const EMAIL_ROUTING_DEFAULTS=Object.freeze({
 staffingTo:"Kumar@ragasaan.com",
 poTo:"eventsteam4@ragasaan.com"
});
export function normalizeEmailList(value){
 if(typeof value!=="string")return null;
 const list=value.split(/[;,]/).map(item=>item.trim()).filter(Boolean);
 if(!list.length||list.length>10||list.some(item=>item.length>254||!/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(item)))return null;
 return [...new Set(list)].join(", ");
}

export const PO_SENDERS=["Kumar@ragasaan.com","eventsteam4@ragasaan.com"];
export function mailConfigured(env){
 return Boolean(env.MS_GRAPH_TENANT_ID&&env.MS_GRAPH_CLIENT_ID&&env.MS_GRAPH_CLIENT_SECRET);
}
export async function sendSavedPO(env,{order,source,vendorId,sender,to,filename,bytes,actor}){
 if(!mailConfigured(env))throw Error("MAILBOX_CONNECTION_REQUIRED");
 if(!PO_SENDERS.includes(sender)||!normalizeEmailList(to))throw Error("INVALID_MAIL_ROUTE");
 const tokenResponse=await fetch("https://login.microsoftonline.com/"+encodeURIComponent(env.MS_GRAPH_TENANT_ID)+"/oauth2/v2.0/token",{method:"POST",body:new URLSearchParams({
  client_id:env.MS_GRAPH_CLIENT_ID,client_secret:env.MS_GRAPH_CLIENT_SECRET,grant_type:"client_credentials",scope:"https://graph.microsoft.com/.default"
 })});
 if(!tokenResponse.ok)throw Error("MAILBOX_AUTHORIZATION_FAILED");
 const token=(await tokenResponse.json()).access_token;
 if(!token)throw Error("MAILBOX_AUTHORIZATION_FAILED");
 const key=JSON.stringify([order.id,order.revision,source,vendorId]);
 const insert=await env.DB.prepare("INSERT OR IGNORE INTO po_mail_dispatch(dispatch_key,sender,recipients,actor,state) VALUES(?,?,?,?,'pending')").bind(key,sender,to,actor).run();
 if(!insert.meta?.changes)throw Error("PO_ALREADY_SUBMITTED_OR_PENDING");
 let binary="";
 for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
 const message={subject:"Purchase order "+order.po_number+" · "+order.venue,body:{contentType:"Text",content:"Please find the purchase order attached for "+order.venue+" on "+order.event_date+"."},
 toRecipients:to.split(",").map(address=>({emailAddress:{address:address.trim()}})),
 attachments:[{"@odata.type":"#microsoft.graph.fileAttachment",name:filename,contentType:"application/vnd.openxmlformats-officedocument.wordprocessingml.document",contentBytes:btoa(binary)}]};
 const response=await fetch("https://graph.microsoft.com/v1.0/users/"+encodeURIComponent(sender)+"/sendMail",{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({message,saveToSentItems:true})});
 if(response.status!==202){
  if(response.status>=400&&response.status<500)await env.DB.prepare("DELETE FROM po_mail_dispatch WHERE dispatch_key=? AND state='pending'").bind(key).run();
  throw Error("MAIL_SUBMISSION_FAILED_CHECK_SENT_ITEMS");
 }
 await env.DB.prepare("UPDATE po_mail_dispatch SET state='submitted' WHERE dispatch_key=?").bind(key).run();
}
