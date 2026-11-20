// Resolve routes from saved event assignments. Review tokens bind a send to the exact draft.
import {sha256Hex} from "./auth.mjs";
import {DOCX_MIME,MAIL_ROUTES,mailConfigured,externalMailGroup,readMailRoutes,sendRoutedMail,vendorMailGroup} from "./email-routing.mjs";

const MAX_EVENTS=100, MAX_ATTACHMENT=1500000;
const invalid=(message)=>{throw Error(message);};
const knownId=x=>typeof x==="string"&&/^[a-z0-9][a-z0-9-]{0,63}$/i.test(x);
const replies=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store, private"}});
const dateLabel=date=>date.split("-").reverse().join("/");
const shortEvent=(ev,venue)=>[dateLabel(ev.date),ev.no?"Event "+ev.no:"",venue?.name,ev.title].filter(Boolean).join(" · ");
const digest=async route=>sha256Hex(JSON.stringify(route));
function staffEventText(ev,data,venue){
 const E=globalThis.WeeklyPlanning,M=globalThis.WeeklyMethod;
 const suggested=M.staffingSuggestions(data,ev);
 const roles=E.staffRoles(ev.staffing).flatMap(role=>{
  const kind=Object.keys(M.staffingRoles).find(key=>M.staffingRoles[key]===role);
  if(kind&&M.staffingReviewState(ev.staffing,suggested[kind],kind)==="stale")return [role+" needs review"];
  const count=E.staffCount(ev.staffing,role);
  return count?[role+" "+count]:[];
 });
 const sessions=ev.sessions.map(s=>s.name+" "+s.pax+" guests").join(", ");
 const manager=data.staffRecords?.find(r=>r.id===ev.staffing?.managerId)?.name;
 const shifts=[["Floor staff",ev.waiterShifts||[]],["Bar staff",ev.barShifts||[]]].flatMap(([role,rows])=>{
  const kind=role==="Bar staff"?"bar":"floor";
  if(M.staffingReviewState(ev.staffing,suggested[kind],kind)==="stale")return [];
  return rows.map(s=>role+" "+s.count+" · "+s.start+"–"+s.end+" · "+M.actualShift(s).breakMinutes+" min break");
 });
 return [shortEvent(ev,venue),sessions,roles.join(", ")||"Staff numbers not entered",...shifts,manager?"Manager: "+manager:""].filter(Boolean).join("\n");
}
export async function buildPlanningMail(input,data,venues,masters,routes=MAIL_ROUTES){
 const ids=input.eventIds;
 if(!Array.isArray(ids)||!ids.length||ids.length>MAX_EVENTS||ids.some(x=>!knownId(x)))invalid("Choose 1–100 saved events. Narrow the planning date or filters to email a smaller group.");
 const events=[...new Set(ids)].map(id=>data.events.find(e=>e.id===id));
 if(events.some(e=>!e))invalid("One or more events changed. Refresh the Planning Sheet.");
 const venue=ev=>venues.find(v=>v.id===ev.venueId);
 const drafts=[],warnings=[],staffingState={...data,venues};
 if(input.kind==="staffing"){
  const groups=new Map();
  for(const ev of events){
   const agency=data.teams.find(a=>a.id===ev.staffing?.teamId);
   if(!agency){warnings.push(shortEvent(ev,venue(ev))+" has no assigned staffing agency.");continue;}
   if(!groups.has(agency.id))groups.set(agency.id,{agency,events:[]});
   groups.get(agency.id).events.push(ev);
  }
  for(const {agency,events} of groups.values()){
   const sorted=[...events].sort((a,b)=>(a.date+"|"+a.id).localeCompare(b.date+"|"+b.id));
   const to=externalMailGroup(agency.mailGroup,routes),cc=routes.staffingCc;
   if(!to){warnings.push(agency.name+" has no valid recipient group in Staffing Agencies.");continue;}
   const range=dateLabel(sorted[0].date)+(sorted.at(-1).date!==sorted[0].date?" to "+dateLabel(sorted.at(-1).date):"");
   drafts.push({kind:"staffing",id:agency.id,label:agency.name,from:routes.staffingFrom,to,cc,
    eventIds:sorted.map(e=>e.id),subject:"Ragasaan staffing plan · "+agency.name+" · "+range,
    body:"Hi,\n\nPlease review and confirm staffing for these events.\n\n"+
    sorted.map(ev=>staffEventText(ev,staffingState,venue(ev))).join("\n\n")+"\n\nRegards,\nRagasaan Events Team"});
  }
 }else if(input.kind==="cclg"){
  if(events.length!==1)invalid("Choose one CCLG event.");
  const e=events[0],saved=e.bookings?.CCG?.supplier;
  if(!saved||e.bookings.CCG.status==="Not required")invalid("Save a CCLG supplier on this event before emailing its purchase order.");
  const norm=globalThis.WeeklyMethod.norm;
  const matches=masters.vendors.filter(v=>norm(v.vendor_name)===norm(saved));
  if(matches.length!==1)invalid("Match the saved CCLG supplier to one vendor in Admin Settings.");
  const vendor=matches[0],to=vendorMailGroup(vendor);
  if(!to)invalid("Set this supplier’s PO mail group in Admin Settings → Vendors.");
  drafts.push({kind:"cclg",id:String(vendor.id),label:vendor.vendor_name,from:MAIL_ROUTES.poFrom,to,cc:"",
   eventIds:[e.id],subject:"Ragasaan CCLG purchase order · "+shortEvent(e,venue(e)),
   body:"Hi,\n\nPlease find the CCLG purchase order attached for "+shortEvent(e,venue(e))+".\n\nRegards,\nRagasaan Events Team"});
 }else invalid("Choose staffing or CCLG email.");
 return {drafts:await Promise.all(drafts.map(async d=>({...d,reviewKey:await digest(d)}))),warnings};
}
function readAttachment(value){
 const {filename,base64}=value||{};
 if(typeof filename!=="string"||filename.length>120||/[\\/\u0000-\u001f]/.test(filename)||!/\.(pdf|docx)$/i.test(filename)
  ||typeof base64!=="string"||base64.length>4*Math.ceil(MAX_ATTACHMENT/3)||!/^[A-Za-z0-9+/]+={0,2}$/.test(base64))invalid("Attach a CCLG PDF or Word .docx up to 1.5 MB.");
 let bytes;try{bytes=Uint8Array.from(atob(base64),c=>c.charCodeAt(0));}catch{invalid("The attachment could not be read.");}
 const pdf=/\.pdf$/i.test(filename),magic=pdf?[37,80,68,70,45]:[80,75,3,4];
 if(bytes.length>MAX_ATTACHMENT||!magic.every((n,i)=>n===bytes[i]))invalid("The attachment does not match a PDF or Word .docx file.");
 return {filename,bytes,contentType:pdf?"application/pdf":DOCX_MIME,base64};
}
export async function planningMailRoute(request,env,session,data,venues,masters){
 let input;
 try{
  if(Number(request.headers.get("Content-Length"))>2040000)return replies({ok:false,error:"MAIL_REQUEST_TOO_LARGE"},413);
  const body=await request.text();
  if(body.length>2040000)return replies({ok:false,error:"MAIL_REQUEST_TOO_LARGE"},413);
  input=JSON.parse(body);
  if(!input||!["review","send"].includes(input.action))invalid("Choose Review or Send.");
  const routes=input.kind==="staffing"?await readMailRoutes(env.DB):MAIL_ROUTES;
  const reviewed=await buildPlanningMail(input,data,venues,masters,routes);
  if(input.action==="review")return replies({ok:true,...reviewed,directMail:mailConfigured(env)});
  const route=reviewed.drafts.find(d=>d.id===input.recipientId&&d.reviewKey===input.reviewKey);
  if(!route)return replies({ok:false,error:"MAIL_RECIPIENTS_CHANGED_REFRESH",message:"The sender, recipient group or event changed. Review the email again."},409);
  const attachment=route.kind==="cclg"?readAttachment(input.attachment):null;
  // Changing the sender must require a fresh review, but must not allow a duplicate send.
  const {reviewKey,...draft}=route;
  const dispatchKey=route.kind==="cclg"?"cclg:"+await digest([route.eventIds,route.id,await sha256Hex(attachment.base64)])
   :"staffing:"+await digest({...draft,from:MAIL_ROUTES.staffingFrom});
  try{await sendRoutedMail(env,{...route,to:route.to,dispatchKey,attachment,actor:session.id},routes);}
  catch(e){return replies({ok:false,error:/^[A-Z_]+$/.test(e.message)?e.message:"MAIL_STATUS_UNKNOWN_CHECK_SENT_ITEMS"},409);}
  return replies({ok:true,submitted:true});
 }catch(e){return replies({ok:false,error:"INVALID_PLANNING_MAIL",message:e instanceof SyntaxError?"Invalid email request.":e.message},422);}
}
