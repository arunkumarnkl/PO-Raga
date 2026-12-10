// Server-only provider adapter. Call only after authorised document preview
// and explicit dispatch confirmation. Do not retry ambiguous provider outcomes.
import {normalizeWhatsApp} from "./public/whatsapp-contact.mjs";
import {communicationChannels,contactCommunication} from "./public/communication-preferences.mjs";
const allowedKinds=["drinks","cclg","linen","furniture","staffing","event-handover","amendment"];
export function whatsappConfigured(env){
 return !!(env.WHATSAPP_ACCESS_TOKEN&&/^\d{5,32}$/.test(env.WHATSAPP_PHONE_NUMBER_ID||"")&&/^v\d{1,3}\.\d{1,2}$/.test(env.WHATSAPP_GRAPH_VERSION||"")&&env.WHATSAPP_TEMPLATE_MAP);
}
export function buildWhatsAppRequest(env,{kind,recipient,parameters=[]}){
 if(!allowedKinds.includes(kind))throw Error("INVALID_WHATSAPP_DOCUMENT_KIND");
 const prefs=contactCommunication(recipient?.mode,recipient?.whatsappOptIn);
 if(!communicationChannels(prefs.mode).includes("whatsapp")||!prefs.whatsappOptIn)throw Error("WHATSAPP_PERMISSION_REQUIRED");
 const to=normalizeWhatsApp(recipient?.whatsapp);if(!to)throw Error("WHATSAPP_NUMBER_REQUIRED");
 if(!whatsappConfigured(env))throw Error("WHATSAPP_CONNECTION_REQUIRED");
 let templates;try{templates=JSON.parse(env.WHATSAPP_TEMPLATE_MAP);}catch{throw Error("WHATSAPP_TEMPLATE_CONFIGURATION_INVALID");}
 const template=templates?.[kind];
 if(!template||!/^\w{1,120}$/.test(template.name||"")||!/^[a-z]{2}(?:_[A-Z]{2})?$/.test(template.language||"")||!Number.isSafeInteger(template.bodyParameters)||template.bodyParameters<0||template.bodyParameters>10||!Array.isArray(parameters)||parameters.length!==template.bodyParameters||parameters.some(v=>typeof v!=="string"||!v.trim()||v.length>512||/[\x00-\x1f]/.test(v)))throw Error("WHATSAPP_TEMPLATE_REVIEW_REQUIRED");
 return {messaging_product:"whatsapp",recipient_type:"individual",to:to.slice(1),type:"template",template:{name:template.name,language:{code:template.language},...(parameters.length?{components:[{type:"body",parameters:parameters.map(text=>({type:"text",text}))}]}:{})}};
}
export async function submitWhatsAppTemplate(env,input,fetcher=fetch){
 const payload=buildWhatsAppRequest(env,input);
 const url="https://graph.facebook.com/"+env.WHATSAPP_GRAPH_VERSION+"/"+env.WHATSAPP_PHONE_NUMBER_ID+"/messages";
 let response;try{response=await fetcher(url,{method:"POST",headers:{Authorization:"Bearer "+env.WHATSAPP_ACCESS_TOKEN,"Content-Type":"application/json"},body:JSON.stringify(payload),redirect:"error"});}catch{throw Error("WHATSAPP_SUBMISSION_UNCERTAIN");}
 if(!response.ok)throw Error(response.status>=500?"WHATSAPP_SUBMISSION_UNCERTAIN":"WHATSAPP_PROVIDER_REJECTED");
 let result;try{result=await response.json();}catch{throw Error("WHATSAPP_SUBMISSION_UNCERTAIN");}
 const messageId=result?.messages?.[0]?.id;
 if(typeof messageId!=="string"||!messageId||messageId.length>512)throw Error("WHATSAPP_SUBMISSION_UNCERTAIN");
 return {state:"submitted",messageId}; // Delivered/read require authenticated provider webhooks.
}
