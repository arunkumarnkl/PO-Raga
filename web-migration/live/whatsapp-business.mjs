// Manual-only WhatsApp policy. No provider configuration or outbound submission.
import {whatsappLink} from "./public/whatsapp-contact.mjs";
export function prepareManualWhatsApp({recipient,subject="",body=""}={}){
 const link=whatsappLink(recipient);
 if(!link)throw Error("WHATSAPP_NUMBER_REQUIRED");
 if(typeof subject!=="string"||typeof body!=="string"||!body.trim())throw Error("WHATSAPP_MESSAGE_REQUIRED");
 return {link,message:[subject.trim(),body.trim()].filter(Boolean).join("\n\n"),state:"prepared"};
}
// Fail closed for any legacy code attempting to use the former provider adapter.
export function whatsappConfigured(){return false;}
export function buildWhatsAppRequest(){throw Error("WHATSAPP_MANUAL_ONLY");}
export async function submitWhatsAppTemplate(){throw Error("WHATSAPP_MANUAL_ONLY");}
