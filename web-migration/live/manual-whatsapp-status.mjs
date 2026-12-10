import {sha256Hex} from "./auth.mjs";
import {normalizeWhatsApp} from "./public/whatsapp-contact.mjs";
// User-reported communication only. Never call an external messaging provider.
export function manualStatus(row){
 if(!row)return {state:"Not sent"};
 return {state:row.acknowledged_at?"Acknowledged":"Sent",sentBy:row.sent_by,sentAt:row.sent_at,...(row.acknowledged_at?{acknowledgedBy:row.acknowledged_by,acknowledgedAt:row.acknowledged_at}:{})};
}
export async function readManualStatus(db,key){
 return manualStatus(await db.prepare("SELECT sent_by,sent_at,acknowledged_by,acknowledged_at FROM manual_whatsapp_status WHERE message_key=?").bind(key).first());
}
export async function recordManualStatus(db,route,actor,action,at=new Date().toISOString()){
 if(!actor||!route.whatsapp||!["manual-sent","manual-acknowledged"].includes(action)||!/^([a-f0-9]{64})$/.test(route.reviewKey))throw Error("INVALID_MANUAL_WHATSAPP_STATUS");
 if(action==="manual-sent"){
  await db.prepare("INSERT INTO manual_whatsapp_status(message_key,document_kind,recipient_id,event_ids,sent_by,sent_at) VALUES(?,?,?,?,?,?) ON CONFLICT(message_key) DO NOTHING").bind(route.reviewKey,route.kind,route.id,JSON.stringify(route.eventIds),actor,at).run();
 }else{
  await db.prepare("UPDATE manual_whatsapp_status SET acknowledged_by=?,acknowledged_at=? WHERE message_key=? AND acknowledged_at IS NULL").bind(actor,at,route.reviewKey).run();
 }
 const status=await readManualStatus(db,route.reviewKey);
 if(status.state==="Not sent")throw Error("MANUAL_WHATSAPP_NOT_SENT");
 return status;
}

export const DEFAULT_MANUAL_TEMPLATES=Object.freeze({po:"{{message}}",staffing:"{{message}}"});
export function validateManualTemplates(input){
 const out={};
 for(const key of ["po","staffing"]){
  const value=input?.[key];
  if(typeof value!=="string"||value.length>2000||value.split("{{message}}").length!==2||value.replace("{{message}}","").includes("{{")||value.replace("{{message}}","").includes("}}"))throw Error("INVALID_MANUAL_TEMPLATE");
  out[key]=value.trim();
 }
 return out;
}
export async function getManualTemplates(db){
 try{const row=await db.prepare("SELECT templates FROM manual_whatsapp_templates WHERE singleton=1").first();return row?validateManualTemplates(JSON.parse(row.templates)):DEFAULT_MANUAL_TEMPLATES;}
 catch(e){if(/no such table/i.test(e.message))return DEFAULT_MANUAL_TEMPLATES;throw e;}
}

/** For an explicitly selected document recipient. No provider calls or automatic attachments. */
export async function manualDocumentReview(db,{kind,eventId,revision,message,number,action,reviewKey},actor){
 const whatsapp=normalizeWhatsApp(number);
 if(!whatsapp)throw Error("WHATSAPP_NUMBER_REQUIRED");
 if(!["manual-review","manual-sent","manual-acknowledged"].includes(action))throw Error("MANUAL_REVIEW_REQUIRED");
 const key=await sha256Hex(JSON.stringify(["manual-whatsapp",kind,eventId,revision,whatsapp,message]));
 const route={kind,id:whatsapp,eventIds:[eventId],whatsapp,reviewKey:key};
 if(action==="manual-review")return {ok:true,body:message,whatsapp,reviewKey:key,manualStatus:await readManualStatus(db,key)};
 if(reviewKey!==key)throw Error("MANUAL_MESSAGE_CHANGED_REFRESH");
 return {ok:true,manualStatus:await recordManualStatus(db,route,actor,action)};
}
export function warehouseWhatsAppText(zone,event,rows){
 const lines=rows.flatMap(row=>{
  const allocation=row.events?.[event.id];if(!(Number(allocation?.qty)>0))return [];
  const source=zone==="YELLOW"&&row.source?" ("+row.source+")":"";
  const halls=(allocation.halls||[]).map(h=>typeof h==="string"?h:[h.hall||h.name,h.qty??h.quantity].filter(x=>x!==undefined&&x!=="").join(": ")).filter(Boolean).join(" · ");
  return [row.name+source+" — "+allocation.qty+" "+(row.unit||"each")+(halls?" · "+halls:"")];
 });
 if(!lines.length)throw Error("NO_DISPATCH_ITEMS");
 return ["Ragasaan · "+zone+" Zone packing requirements","Event: "+(event.no||event.id),"Date: "+event.date,"Venue: "+event.venue,"",...lines,"","Please confirm the current packing requirements. Review any previous version separately."].join("\n");
}
