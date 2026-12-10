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

/** Plain text for a saved supplier order; retain per-hall quantities and units. */
export function manualPOText(data,details={}){
 const fields=[["PO",data.poNumber],["Event",data.eventName],["Event reference",details.eventNumber],["Venue",data.venue],["Event date",details.eventDate],["Supplier",details.supplier],["Delivery date",details.deliveryDate],["Delivery time",details.deliveryTime],["Delivery address",details.deliveryAddress],["Contact",details.deliveryContact]];
 const lines=["SUPPLIER PURCHASE ORDER",...fields.filter(([,v])=>String(v??"").trim()).map(([k,v])=>k+": "+v),""];
 for(const item of data.items||[]){
  const locations=data.locations||[];
  const quantities=locations.length?locations.map((label,i)=>[label,item.locationQuantities?.[i]]).filter(([,q])=>Number(q)>0).map(([label,q])=>label+": "+q+(item.unit?" "+item.unit:"")).join(" · "):String(item.quantity??0)+(item.unit?" "+item.unit:"");
  if(quantities)lines.push(item.item+" — "+quantities);
 }
 return [...lines,"","Please confirm receipt and availability."].join("\n");
}
/** Manual copy/open only; never submit or mark sent. */
export function manualWhatsAppControls(doc,{subject="",body,number=""}){
 const panel=doc.createElement("div");panel.className="po-live-actions";
 const text=doc.createElement("textarea");text.readOnly=true;text.rows=5;text.value=[subject,body].filter(Boolean).join("\n\n");text.setAttribute("aria-label","WhatsApp message");text.style.width="100%";
 const copy=doc.createElement("button");copy.type="button";copy.className="secondary";copy.textContent="Copy WhatsApp message";
 const note=doc.createElement("p");note.setAttribute("role","status");note.textContent="Review recipient and message, then paste and send manually. Copying does not mark the message as sent.";
 copy.onclick=async()=>{try{await doc.defaultView.navigator.clipboard.writeText(text.value);note.textContent="Copied. Paste into the correct WhatsApp conversation and send manually.";}catch{ text.focus();text.select();note.textContent="Clipboard unavailable. Press Ctrl+C (or Command+C) to copy the selected text."; }};
 const open=doc.createElement("a");open.href=whatsappLink(number)||"https://web.whatsapp.com/";open.target="_blank";open.rel="noopener noreferrer";open.className="whatsapp-contact-link";open.textContent=whatsappLink(number)?"Open recipient WhatsApp":"Open WhatsApp · choose recipient";
 panel.append(text,copy,open,note);return panel;
}

export function renderManualTemplate(template,message){
 return (typeof template==="string"&&template.includes("{{message}}")?template:"{{message}}").replace("{{message}}",()=>String(message));
}

/** Only explicit user confirmation changes a user-reported status. */
export function manualStatusControls(doc,{review,onMark}){
 const root=doc.createElement("div"),statusLine=doc.createElement("p"),sent=doc.createElement("button"),ack=doc.createElement("button");
 let status=review.manualStatus;statusLine.setAttribute("role","status");
 sent.type=ack.type="button";sent.textContent="Mark as sent";ack.textContent="Mark acknowledged";
 const paint=()=>{statusLine.textContent=status.state+(status.sentAt?" · Sent "+new Date(status.sentAt).toLocaleString():"")+(status.acknowledgedAt?" · Acknowledged "+new Date(status.acknowledgedAt).toLocaleString():"");sent.disabled=status.state!=="Not sent";ack.disabled=status.state!=="Sent";};
 const mark=async(action,prompt)=>{if(!doc.defaultView.confirm(prompt))return;sent.disabled=ack.disabled=true;try{status=(await onMark(action)).manualStatus;paint();}catch(e){paint();statusLine.textContent+=" · "+e.message;}};
 sent.onclick=()=>mark("manual-sent","Confirm you manually sent this exact message to "+review.whatsapp+"?");
 ack.onclick=()=>mark("manual-acknowledged","Confirm the recipient acknowledged the message?");
 root.append(statusLine,sent,ack);paint();return root;
}

/** Select the actual recipient explicitly before preparing a document notice. */
export function manualRecipientReviewControls(doc,{onReview,onMark,active=()=>true}){
 const root=doc.createElement("div"),label=doc.createElement("label"),number=doc.createElement("input"),prepare=doc.createElement("button"),result=doc.createElement("div");
 label.textContent="Verified recipient WhatsApp number ";number.type="tel";number.maxLength=45;number.placeholder="+44…";label.append(number);
 prepare.type="button";prepare.textContent="Prepare WhatsApp message";
 const hint=doc.createElement("p");hint.textContent="Use the saved contact number. Check the recipient is authorised for this document. Attach the correct saved PDF manually if needed.";
 let generation=0;number.oninput=()=>{generation++;result.replaceChildren();prepare.disabled=false;};
 prepare.onclick=async()=>{
  if(!active())return;const phone=normalizeWhatsApp(number.value);if(!phone){result.textContent="Enter a valid UK or international WhatsApp number.";return;}
  if(!doc.defaultView.confirm("Confirm "+phone+" is the correct authorised recipient?"))return;
  const token=++generation;prepare.disabled=true;result.textContent="Preparing saved message…";
  try{const review=await onReview(phone);if(!active()||token!==generation||!root.isConnected)return;
   result.replaceChildren(manualWhatsAppControls(doc,{body:review.body,number:review.whatsapp}),manualStatusControls(doc,{review,onMark:action=>{if(!active()||token!==generation)throw Error("Review the current document again.");return onMark(phone,review,action);}}));
  }catch(e){if(active()&&token===generation)result.textContent=e.message;}finally{if(active()&&token===generation)prepare.disabled=false;}
 };
 root.append(hint,label,prepare,result);return root;
}
