import {getLiveMailSettings,normalizeEmailList,sendRoutedMail} from "./email-routing.mjs";
import {DEFAULT_TEMPLATES} from "./mail-templates.mjs";
import {loadLookupMasters} from "./po-api.mjs";

import {invitationText} from './portal-access.mjs';
import {PRODUCTION_ORIGIN} from './public/menu-staging-origin.mjs';
export const welcomeDefaults={
 enabled:false,manager:"",sender:"",
 subject:"Welcome to Ragasaan | Meet your Co-Ordinator, {{coordinator}}",
 body:"Dear {{client}},\n\nThank you for choosing Ragasaan for your event on {{date}}. I’m delighted to introduce {{coordinator}}, your dedicated Co-Ordinator.\n\n{{coordinator}} will help you plan your menu, confirm timings and bring together the details for your day. Please share any questions or updates at {{email}}.\n\nWe look forward to celebrating with you.\n\nWarm regards,\n{{manager}}\nGeneral Manager\nRagasaan"
};
const address=v=>typeof v==="string"&&v.trim()&&!/[,;\r\n]/.test(v)&&normalizeEmailList(v)===v.trim()?v.trim().toLowerCase():"";
export function validateWelcome(input){
 const v={enabled:false};
 for(const k of ["manager","sender","subject","body"]){
  const t=String(input[k]??"").trim();
  if(t.length>({manager:100,sender:254,subject:180,body:4000})[k]||k!=="body"&&/[\r\n]/.test(t))throw Error("Check "+k);
  v[k]=t;
 }
 if(!v.subject||!v.body.includes("{{coordinator}}")||!v.body.includes("{{manager}}"))throw Error("Include a subject, {{coordinator}} and {{manager}}.");
 if(/[{}]/.test((v.body+v.subject).replace(/\{\{(manager|coordinator|email|client|date|event)\}\}/g,"")))throw Error("Check the template placeholders.");
 if(v.sender&&(!v.manager||!address(v.sender)||!/@ragasaan\.com$/i.test(v.sender)))throw Error("Enter the General Manager’s name and Ragasaan email.");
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
 if(v.sender&&address(v.sender)!==address(gmailSender))return fault(409,"GM_MAILBOX_MISMATCH");
 await db.prepare("INSERT INTO po_email_templates(singleton,templates,updated_by,updated_at) VALUES(1,?,?,unixepoch()) ON CONFLICT(singleton) DO UPDATE SET templates=json_set(po_email_templates.templates,'$.welcome',json_extract(excluded.templates,'$.welcome')),updated_by=excluded.updated_by,updated_at=excluded.updated_at").bind(JSON.stringify({...DEFAULT_TEMPLATES,welcome:v}),session.id).run();
 return json({ok:true,welcome:v,gmailSender});
}
import {sha256Hex} from "./auth.mjs";
export async function welcomeRoute(env,session,x,rec,{json,fail},svc={routes:getLiveMailSettings,lookup:loadLookupMasters,send:sendRoutedMail}){
 const db=env.DB,manager=session.generalManager===true,director=session.policyRole==="GM"&&!manager;
 const {action,id}=x,actor=session.id;
 if(!((manager&&["list","draft","preview","send"].includes(action))||(director&&["list","amend","approve"].includes(action))))return fail("ROLE_FORBIDDEN",403);
 await db.prepare("CREATE TABLE IF NOT EXISTS introduction_reviews(event TEXT PRIMARY KEY,binding TEXT,version TEXT,author TEXT,approver TEXT,subject TEXT,message TEXT,preview TEXT,viewer TEXT,expiry INTEGER)").run();
 const events=rec.data.events.filter(e=>action==="list"?e.planId===x.plan:id===e.id);
 if(!events.length)return action==="list"?json({rows:[]}):fail("Event unavailable",404);
 const cfg=await read(db),{contacts,venues=[]}=await svc.lookup(db);
 const cases=(await db.prepare("SELECT event_id,json_extract(data,'$.planningIds') ids,json_extract(data,'$.client') client,json_extract(data,'$.email') email FROM sales_cases WHERE stage='Confirmed'").all()).results;
 const records=(await db.prepare("SELECT * FROM introduction_reviews").all()).results;
 const sent=new Map((await db.prepare("SELECT dispatch_key,state FROM po_mail_dispatch WHERE dispatch_key LIKE 'welcome:%'").all()).results.map(r=>[r.dispatch_key,r.state]));
 const rows=[];
 for(const e of events){
  const people=contacts.filter(c=>String(c.id)===String(e.plannerId)),p=people[0];
  const matches=cases.filter(c=>c.event_id===e.id||JSON.parse(c.ids||'[]')?.includes(e.id)),c=matches[0];
  const to=matches.length===1?address(c.email):"",from=address(cfg.sender),email=address(p?.email);
  const venue=venues.find(v=>v.id===e.venueId)?.name||e.venueId;
  const dispatchKey="welcome:"+JSON.stringify([e.id,e.plannerId]);
  const problem=sent.has(dispatchKey)?(sent.get(dispatchKey)==="submitted"?"Submitted":"Check Gmail Sent"):!e.plannerId?"Unassigned":people.length!==1||!email||!p.name?"Check team contact":!to||to===email||to===from?"Check confirmed client":!from||!cfg.manager?"Set GM mailbox":"";
  const values={manager:cfg.manager,coordinator:p?.name,email,client:matches.length===1?c.client||"Client":"",event:e.no,date:new Date(e.date+"T12:00Z").toLocaleDateString("en-GB",{dateStyle:"long"})};
  let linked=null;
  if(to&&env.AUTH_RATE_SECRET){
   const booking=await db.prepare("SELECT id,invitation,expires,data FROM sales_cases WHERE stage='Confirmed' AND (event_id=? OR EXISTS(SELECT 1 FROM json_each(data,'$.planningIds') WHERE value=?)) LIMIT 2").bind(e.id,e.id).all();
   const item=booking.results[0];
   if(booking.results.length===1&&item?.invitation?.startsWith('p5.')&&Date.parse(item.expires)>Date.now()&&address(JSON.parse(item.data).email)===to)linked=item;
  }
  const binding=await sha256Hex(JSON.stringify([dispatchKey,e.date,e.venueId,venue,to,values,cfg,...(linked?[linked.id,linked.invitation,linked.expires]:[])]));
  const prior=records.find(r=>r.event===e.id),r=prior?.binding===binding?prior:null;
  const render=s=>s.replace(/\{\{(\w+)\}\}/g,(_,k)=>String(values[k]).replace(/[\r\n]+/g," "));
  const row={id:e.id,venue,date:e.date,client:values.client,person:p?.name,to,from,manager:cfg.manager,binding,version:prior?.version||"",status:problem||(r?.approver?"Approved":r?"Director review":"Draft"),subject:r?.subject||render(cfg.subject),body:r?.message||render(cfg.body)};
  if(linked)row.includesPortal=true;
  if(action==="list"){rows.push(row);continue}
  if(problem||x.binding!==binding||x.version!==row.version)return fail(problem||"Details changed. Reload and review.",409);
  if(action==="draft"||action==="amend"||action==="approve"){
   if(!manager&&(!r||actor===r.author))return fail("A separate Director must review a saved draft.",403);
   const subject=manager?row.subject:x.subject?.trim(),message=manager?row.body:x.body?.trim();
   if(!subject||subject.length>240||/[\r\n]/.test(subject)||!message||message.length>6000)return fail("Check the subject and message.");
   const result=await db.prepare("INSERT INTO introduction_reviews(event,binding,version,author,approver,subject,message) VALUES(?,?,?,?,?,?,?) ON CONFLICT(event) DO UPDATE SET binding=excluded.binding,version=excluded.version,author=excluded.author,approver=excluded.approver,subject=excluded.subject,message=excluded.message,preview=NULL WHERE version=?").bind(id,binding,crypto.randomUUID(),manager?actor:r.author,action==="approve"?actor:null,subject,message,row.version).run();
   return result.meta.changes?json({ok:true}):fail("Review changed",409);
  }
  if(!r?.approver||actor===r.approver)return fail("Director approval required",403);
  if(env.MENU_STAGING_DB||env.MENU_PRODUCTION_ORIGIN!=="https://ragasaan-po-live.arunkumarnkl.workers.dev"||address((await svc.routes(env)).gmailSender)!==from)return fail("Connect the General Manager mailbox in production.",409);
  const access=linked?await invitationText(env,linked,PRODUCTION_ORIGIN):'';
  if(linked&&!access)return fail("Portal changed. Review the current booking.",409);
  if(access)row.body+='\n\n'+access;
  if(action==="preview"){
   const token=crypto.randomUUID();
   const result=await db.prepare("UPDATE introduction_reviews SET preview=?,viewer=?,expiry=unixepoch()+900 WHERE event=? AND version=?").bind(token,actor,id,row.version).run();
   return result.meta.changes?json({row,token}):fail("Review changed",409);
  }
  if(x.confirm!==true||!x.token)return fail("Preview and confirm first",409);
  const lock=await db.prepare("UPDATE introduction_reviews SET preview=NULL WHERE event=? AND version=? AND viewer=? AND preview=? AND expiry>unixepoch() AND EXISTS(SELECT 1 FROM weekly_planning_state WHERE singleton=1 AND revision=?)").bind(id,row.version,actor,x.token,rec.revision).run();
  if(!lock.meta.changes)return fail("Preview expired or event changed. Review again.",409);
  try{await svc.send(env,{kind:"welcome",actor,dispatchKey,from,to,replyTo:from,subject:r.subject,body:row.body});return json({ok:true})}
  catch{return fail("Delivery unconfirmed. Check Gmail Sent before retrying.",409)}
 }
 return json({rows});
}
