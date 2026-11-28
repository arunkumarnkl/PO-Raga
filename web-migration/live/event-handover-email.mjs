export const HANDOVER_DEPARTMENTS=["Operations","Kitchen","Staffing","Bar","Warehouse","Finance","Venue"];
export function cleanHandoverRecipients(raw){
 const departments=["Operations","Kitchen","Staffing","Bar","Warehouse","Finance","Venue"];
 if(!raw||typeof raw!=="object"||Array.isArray(raw)||Object.keys(raw).some(k=>!departments.includes(k)))throw Error("INVALID_HANDOVER_RECIPIENTS");
 return Object.fromEntries(departments.map(d=>{
  const value=raw[d]??"";
  if(typeof value!=="string"||/[\r\n]/.test(value)||value.length>2540)throw Error("INVALID_HANDOVER_RECIPIENTS");
  if(!value.trim())return [d,""];
  const list=value.split(/[,;]/).map(x=>x.trim().toLowerCase()).filter(Boolean);
  if(!list.length||list.length>10||list.some(x=>x.length>254||! /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@ragasaan\.com$/.test(x)))throw Error("INTERNAL_HANDOVER_RECIPIENT_REQUIRED");
  return [d,[...new Set(list)].join(", ")];
 }));
}
export function handoverDocumentPath(id,revision,department){
 if(typeof id!=="string"||!/^[a-z0-9][a-z0-9-]{0,63}$/i.test(id)||!Number.isSafeInteger(revision)||revision<1||!["Operations","Kitchen","Staffing","Bar","Warehouse","Finance","Venue"].includes(department))throw Error("INVALID_HANDOVER_DOCUMENT");
 return "/api/ops/handover-document/"+encodeURIComponent(id)+"/"+revision+"/"+encodeURIComponent(department);
}
export function scopedHandoverDrafts(progress,recipientMap,origin){
 if(!progress?.final||!progress.handoverNotice||progress.handoverNotice.revision!==progress.revision)return [];
 const amendment=progress.handoverNotice.kind==="amendment";
 const departments=HANDOVER_DEPARTMENTS.filter(d=>!amendment||progress.handoverNotice.affectedDepartments?.includes(d));
 return departments.flatMap(department=>{
  const sections=(progress.sections||[]).filter(s=>s.departments.includes(department));
  const count=sections.reduce((n,s)=>n+(s.units?.length?s.units.filter(u=>u.status==="Complete"&&u.value).length:s.status==="Complete"&&s.value?1:0),0);
  if(!recipientMap[department]||!count&&!amendment)return [];
  const reviewOnly=!count;
  const path=reviewOnly?null:handoverDocumentPath(progress.id,progress.revision,department);
  const subject="Ragasaan · "+(reviewOnly?"Action required — revised Event Sheet":amendment?"Revised Event Sheet handover":"Final Event Sheet handover")+" · "+department+" · "+(progress.no||progress.id)+" · revision "+progress.revision;
  const body=(amendment?"An approved amendment replaces revision "+progress.handoverNotice.baseRevision+". Review affected staffing and issued documents before reissue.\n\n":"")+
   (reviewOnly?"No current released departmental document is available. Do not rely on the superseded release; contact your event planner to review the affected requirements.":"The approved Event Sheet is available for "+department+".")+
   "\nEvent: "+(progress.no||progress.id)+"\nEvent date: "+(progress.date||"")+"\nRevision: "+progress.revision+
   (path?"\nSign in to Ragasaan and open the revision-specific document:\n"+origin+path:"")+
   "\nExisting issued orders are not reissued by this notice.";
  return [{department,to:recipientMap[department],subject,body,path,...(reviewOnly?{reviewOnly:true}:{})}];
 });
}
export function cleanAutomaticDepartments(raw,recipients){
 if(raw===undefined)return [];
 const departments=["Operations","Kitchen","Staffing","Bar","Warehouse","Finance","Venue"];
 if(!Array.isArray(raw)||raw.length>departments.length||new Set(raw).size!==raw.length||raw.some(d=>!departments.includes(d)||!recipients[d]))throw Error("INVALID_HANDOVER_AUTOMATIC_DEPARTMENTS");
 return departments.filter(d=>raw.includes(d));
}
export async function readHandoverSettings(db){
 const row=await db.prepare("SELECT revision,recipients,automatic_departments FROM ops_handover_email_settings WHERE singleton=1").first();
 const recipients=cleanHandoverRecipients(row?JSON.parse(row.recipients):{});
 return {revision:row?.revision||0,recipients,automaticDepartments:cleanAutomaticDepartments(row?JSON.parse(row.automatic_departments):[],recipients)};
}
export async function writeHandoverSettings(db,input,actor){
 if(!input||!Number.isSafeInteger(input.revision)||input.revision<0||Object.keys(input).some(k=>!["revision","recipients","automaticDepartments"].includes(k)))throw Error("INVALID_HANDOVER_SETTINGS");
 const recipients=cleanHandoverRecipients(input.recipients),automaticDepartments=cleanAutomaticDepartments(input.automaticDepartments,recipients),payload=JSON.stringify(recipients),id=crypto.randomUUID();
 const write=db.prepare("INSERT INTO ops_handover_email_settings(singleton,revision,recipients,automatic_departments,updated_by) SELECT 1,?,?,?,? WHERE ?=0 OR EXISTS(SELECT 1 FROM ops_handover_email_settings WHERE singleton=1 AND revision=?) ON CONFLICT(singleton) DO UPDATE SET revision=excluded.revision,recipients=excluded.recipients,automatic_departments=excluded.automatic_departments,updated_by=excluded.updated_by,updated_at=unixepoch() WHERE ops_handover_email_settings.revision=?").bind(input.revision+1,payload,JSON.stringify(automaticDepartments),actor,input.revision,input.revision,input.revision);
 const [result]=await db.batch([write,db.prepare("INSERT INTO ops_operations_audit(id,event_id,record_type,record_id,action,payload,actor_id) SELECT ?,?,?,?,?,?,? WHERE changes()=1").bind(id,"","handover-settings","recipients","updated",JSON.stringify({revision:input.revision+1,configured:HANDOVER_DEPARTMENTS.filter(d=>recipients[d]),automaticDepartments}),actor)]);
 return result.meta?.changes?{revision:input.revision+1,recipients,automaticDepartments}:null;
}
const esc=x=>String(x??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
function tree(value){
 if(value==null||value==="")return "Not recorded";
 if(typeof value!=="object")return esc(value);
 const pairs=Array.isArray(value)?value.map(v=>["",v]):Object.entries(value);
 return "<ul>"+pairs.map(([k,v])=>"<li>"+(k?"<strong>"+esc(k)+": </strong>":"")+tree(v)+"</li>").join("")+"</ul>";
}
export function handoverDocument(progress,department){
 const sections=(progress.sections||[]).filter(s=>s.departments.includes(department));
 const body=sections.flatMap(s=>(s.units?.length?s.units:[s]).filter(u=>u.status==="Complete"&&u.value).map(u=>"<section><h2>"+esc(s.label)+(u.key?" · "+esc(u.label):"")+"</h2>"+tree(u.value)+"</section>")).join("");
 if(!body)return null;
 return new Response("<!doctype html><html lang=\"en\"><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><title>Approved departmental handover</title><style>body{font:14px system-ui,sans-serif;max-width:900px;margin:30px auto;padding:0 18px;color:#17212a}h2{font-size:18px;border-bottom:1px solid #ccc}li{margin:4px 0}section{break-inside:avoid}</style><h1>"+esc(department)+" · "+(progress.handoverNotice?.kind==="amendment"?"Revised":"Final")+" Event Sheet handover</h1><p>"+esc(progress.no)+" · "+esc(progress.date)+" · Revision "+esc(progress.revision)+"</p><p>Only currently released information is shown. Verify ingredients and cross-contact before food service. Existing issued orders are unchanged.</p>"+body+"</html>",{headers:{"Content-Type":"text/html; charset=utf-8","Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer","Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'"}});
}
