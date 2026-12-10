// Only construct links for phone numbers, never trust arbitrary URLs or extensions.
export function normalizeWhatsApp(value){
 if(value===undefined||value===null||String(value).trim()==="")return "";
 if(typeof value!=="string"&&typeof value!=="number")return null;
 const raw=String(value).trim().replace(/\.0+$/,"");
 if(raw.length>45||!/^\+?[0-9 ()-]+$/.test(raw))return null;
 let digits=raw.replace(/[ ()-]/g,"");
 if(/^07\d{9}$/.test(digits))digits="+44"+digits.slice(1);
 else if(/^7\d{9}$/.test(digits))digits="+44"+digits;
 else if(digits.startsWith("00"))digits="+"+digits.slice(2);
 else if(/^447\d{9}$/.test(digits))digits="+"+digits;
 return /^\+[1-9]\d{7,14}$/.test(digits)?digits:null;
}
export function whatsappContact(explicit,fallback){
 if(String(explicit??"").trim())return normalizeWhatsApp(explicit)||"";
 const candidate=normalizeWhatsApp(fallback);
 // Never infer that an ordinary landline or foreign phone accepts WhatsApp.
 return /^\+447\d{9}$/.test(candidate||"")?candidate:"";
}
export function whatsappLink(number){
 const canonical=normalizeWhatsApp(number);
 return canonical?"https://wa.me/"+canonical.slice(1):"";
}
export function whatsappAnchor(doc,number,name){
 const href=whatsappLink(number);
 if(!href)return null;
 const a=doc.createElement("a");a.href=href;a.target="_blank";a.rel="noopener noreferrer";a.className="whatsapp-contact-link";a.textContent="WhatsApp";a.title=number;a.setAttribute("aria-label","Open WhatsApp chat with "+name+" ("+number+")");return a;
}
