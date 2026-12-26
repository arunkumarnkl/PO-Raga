import {getLiveMailSettings,normalizeEmailList,sendRoutedMail} from "./email-routing.mjs";
import {DEFAULT_TEMPLATES} from "./mail-templates.mjs";
import {loadLookupMasters} from "./po-api.mjs";

export const welcomeDefaults={
 enabled:false,manager:"",sender:"",
 subject:"Welcome to Ragasaan | Meet your Co-Ordinator, {{coordinator}}",
 body:"Dear {{client}},\n\nThank you for choosing Ragasaan for your event on {{date}}. I’m delighted to introduce {{coordinator}}, your dedicated Co-Ordinator.\n\n{{coordinator}} will help you plan your menu, confirm timings and bring together the details for your day. Please share any questions or updates at {{email}}.\n\nWe look forward to celebrating with you.\n\nWarm regards,\n{{manager}}\nGeneral Manager\nRagasaan"
};
const address=v=>typeof v==="string"&&v.trim()&&!/[,;\r\n]/.test(v)&&normalizeEmailList(v)===v.trim()?v.trim().toLowerCase():"";
export function validateWelcome(input){
 const v={enabled:input.enabled===true};
 for(const k of ["manager","sender","subject","body"]){
  const t=String(input[k]??"").trim();
  if(t.length>({manager:100,sender:254,subject:180,body:4000})[k]||k!=="body"&&/[\r\n]/.test(t))throw Error("Check "+k);
  v[k]=t;
 }
 if(!v.subject||!v.body.includes("{{coordinator}}")||!v.body.includes("{{manager}}"))throw Error("Include a subject, {{coordinator}} and {{manager}}.");
 if(/[{}]/.test((v.body+v.subject).replace(/\{\{(manager|coordinator|email|client|date|event)\}\}/g,"")))throw Error("Check the template placeholders.");
 if(v.enabled&&(!v.manager||!address(v.sender)||!/@ragasaan\.com$/i.test(v.sender)))throw Error("Enter the General Manager’s name and Ragasaan email.");
 return v;
}
async function read(db){
 const r=await db.prepare("SELECT json_extract(templates,'$.welcome') AS config FROM po_email_templates WHERE singleton=1").first();
 return r?.config?validateWelcome(JSON.parse(r.config)):{...welcomeDefaults};
}
export async function welcomeSettings(request,env,session,{json,body,fault}){
 const db=env.DB,{gmailSender}=await getLiveMailSettings(env);
 if(request.method==="GET")return json({ok:true,welcome:await read(db),gmailSender});
 if(request.method!=="POST")return fault(405,"METHOD_NOT_ALLOWED");
 let v;
 try{v=validateWelcome(await body(request,12000))}catch(e){return fault(422,"INVALID_WELCOME_TEMPLATE")}
 if(v.enabled&&address(v.sender)!==address(gmailSender))return fault(409,"GM_MAILBOX_MISMATCH");
 await db.prepare("INSERT INTO po_email_templates(singleton,templates,updated_by,updated_at) VALUES(1,?,?,unixepoch()) ON CONFLICT(singleton) DO UPDATE SET templates=json_set(po_email_templates.templates,'$.welcome',json_extract(excluded.templates,'$.welcome')),updated_by=excluded.updated_by,updated_at=excluded.updated_at").bind(JSON.stringify({...DEFAULT_TEMPLATES,welcome:v}),session.id).run();
 return json({ok:true,welcome:v,gmailSender});
}
export async function introductions(env,actor,before,after,services={routes:getLiveMailSettings,lookup:loadLookupMasters,send:sendRoutedMail}){
 const results=[],old=new Map(before.map(e=>[e.id,e.plannerId]));
 const changed=after.filter(e=>e.plannerId&&old.get(e.id)!==e.plannerId);
 if(!changed.length||!env?.DB||env.MENU_PRODUCTION_ORIGIN!=="https://ragasaan-po-live.arunkumarnkl.workers.dev"||env.MENU_STAGING_DB)return results;
 const notice=(status,message)=>results.push({kind:"Co-Ordinator introduction",status,message});
 try{
  const db=env.DB,config=await read(db);
  if(!config.enabled)return results;
  const routes=await services.routes(env);
  if(address(routes.gmailSender)!==address(config.sender)){notice("Skipped","Check General Manager mailbox.");return results}
  const {contacts}=await services.lookup(db);
  for(const e of changed){
   const prefix="Event "+e.no+" · ";
   const people=contacts.filter(c=>String(c.id)===String(e.plannerId));
   const person=people[0];
   if(people.length!==1||!person.name||!address(person.email)){notice("Skipped",prefix+"Check the team contact name and email.");continue}
   const match=await db.prepare(`SELECT json_extract(s.data,'$.client') client,json_extract(s.data,'$.email') email
    FROM sales_cases s WHERE s.stage='Confirmed' AND (s.event_id=? OR EXISTS(SELECT 1 FROM json_each(s.data,'$.planningIds') WHERE value=?))
    AND EXISTS(SELECT 1 FROM weekly_planning_state w,json_each(w.payload,'$.events') a WHERE w.singleton=1 AND json_extract(a.value,'$.id')=? AND json_extract(a.value,'$.plannerId')=?) LIMIT 2`).bind(e.id,e.id,e.id,e.plannerId).all();
   const client=match.results?.[0],to=address(client?.email);
   if(match.results?.length!==1||!to||to===address(person.email)||to===address(config.sender)){notice("Skipped",prefix+"Check the confirmed booking and client email.");continue}
   const values={coordinator:person.name,manager:config.manager,client:client.client||"Client",email:person.email,event:e.no,date:new Date(e.date+"T12:00Z").toLocaleDateString("en-GB",{dateStyle:"long",timeZone:"Europe/London"})};
   const render=s=>s.replace(/\{\{(\w+)\}\}/g,(_,k)=>String(values[k]).replace(/[\r\n]+/g," "));
   try{
    await services.send(env,{kind:"welcome",actor,dispatchKey:"welcome:"+JSON.stringify([e.id,e.plannerId]),from:routes.gmailSender,to,replyTo:routes.gmailSender,subject:render(config.subject).slice(0,240),body:render(config.body)});
    notice("Submitted",prefix+"Welcome email submitted.");
   }catch(err){notice("Check",prefix+(err.message==="PO_ALREADY_SUBMITTED_OR_PENDING"?"Already submitted or pending.":"Check Gmail Sent before retrying."))}
  }
 }catch{notice("Check","Assignment saved. Verify the welcome email in Gmail Sent.")}
 return results;
}
