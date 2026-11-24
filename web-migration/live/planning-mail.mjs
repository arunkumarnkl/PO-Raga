// Resolve routes from saved event assignments. Review tokens bind a send to the exact draft.
import {sha256Hex} from "./auth.mjs";
import {MAIL_ROUTES,getLiveMailSettings,externalMailGroup,sendRoutedMail,vendorMailGroup,warehouseMailGroup} from "./email-routing.mjs";
import {DEFAULT_TEMPLATES,getMailTemplates,renderMail} from "./mail-templates.mjs";
import {defaultCCLGLogistics,isWarehouseBlueRoute} from "./public/cclg-engine.mjs";

const MAX_EVENTS=100;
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
export async function buildPlanningMail(input,data,venues,masters,routes=MAIL_ROUTES,templates=DEFAULT_TEMPLATES){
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
   const details=sorted.map(ev=>staffEventText(ev,staffingState,venue(ev))).join("\n\n");
   drafts.push({kind:"staffing",id:agency.id,label:agency.name,from:routes.gmailSender||"",replyTo:routes.staffingFrom,to,cc,
    eventIds:sorted.map(e=>e.id),...renderMail(templates,"staffing",{recipient:agency.name,date:range,details})});
  }
 }else if(input.kind==="cclg"){
  if(events.length!==1)invalid("Choose one CCLG event.");
  const e=events[0],kind=["Linen","Furniture","Ice"].includes(e.kind)?e.kind:["Linen","Furniture","Ice"].includes(input.orderType)?input.orderType:"CCLG";
  const order=e.kind?e.cclg:kind==="CCLG"?e.cclg:kind==="Linen"?e.linen:kind==="Furniture"?e.furniture:e.ice;
  const deliveries=order?.deliveries||[],updates=order?.routingUpdates||[],eventVenue=venue(e)?.name||"";
  const logistics=defaultCCLGLogistics(e,venue(e)||{},order?.logistics);
  const deliveryDate=logistics.deliveryDate?dateLabel(logistics.deliveryDate):"To confirm";
  const pickupDate=logistics.pickupDate?dateLabel(logistics.pickupDate):"To confirm";
  if(!deliveries.length&&!updates.length)invalid("Open the CCLG builder and use Preview & save PO before emailing.");
  const norm=globalThis.WeeklyMethod.norm;
  const sources=updates.length?updates.flatMap(d=>[...d.from,...d.to]):deliveries.map(d=>d.source);
  // Warehouse routes are handled by the Blue Zone, not by a second Warehouse PO email.
  for(const source of new Set(sources.filter(s=>s!=="Venue provided"&&s!=="Unassigned"&&!(kind==="CCLG"&&isWarehouseBlueRoute(s))))){
   const warehouse=["Warehouse / Unit","Warehouse","Warehouse-ALC"].includes(source),matches=masters.vendors.filter(v=>norm(v.vendor_name)===norm(source));
   const vendor=matches.length===1?matches[0]:null;
   const to=warehouse?warehouseMailGroup(masters.vendors,routes):vendorMailGroup(vendor,routes);
   if(!to){warnings.push(source+" needs a valid PO mail group in Vendors.");continue;}
   const lines=deliveries.filter(d=>norm(d.source)===norm(source)).map(d=>d.name+(d.variety?" ("+d.variety+")":"")+
    " · "+d.hall+" · "+(d.pack>1?d.order+" crate(s) × "+d.pack+" ("+d.qty+" required)":d.order+" units"));
   const removed=updates.filter(d=>d.from.some(x=>norm(x)===norm(source))&&!d.to.some(x=>norm(x)===norm(source))).map(d=>d.name);
   if(updates.length)lines.unshift(...removed.map(name=>"Please remove from the previous order: "+name));
   const type=updates.length?"revised "+kind:kind,label=warehouse?source:vendor.vendor_name,reference=e.no||e.id;
   const details=[
    type+" purchase order "+reference,
    "Event: "+shortEvent(e,venue(e)),
    "Venue: "+(eventVenue||e.venue||"To confirm"),
    "Delivery address: "+(logistics.deliveryAddress||"To confirm"),
    "Contact on the day: "+([logistics.contactName,logistics.contactPhone].filter(Boolean).join(" · ")||"To confirm"),
    "Delivery date: "+deliveryDate,"Delivery time: "+(logistics.deliveryTime||"To confirm"),
    "Pickup date: "+pickupDate,"Pickup time (closing / carriages): "+(logistics.pickupTime||"To confirm"),
    "Supplier: "+label,
    ...(logistics.instructions?["Delivery / pickup instructions: "+logistics.instructions]:[]),
    "", "Item · Variety · Hall · Order quantity",...lines].join("\n");
   drafts.push({kind:"cclg",id:warehouse?(source==="Warehouse-ALC"?"warehouse-alc":"warehouse"):String(vendor.id),label,from:routes.gmailSender||"",replyTo:routes.poFrom,to,cc:"",
    eventIds:[e.id],orderKey:await digest([reference,e.date,eventVenue,logistics,lines]),
    ...renderMail(templates,"po",{type,reference,venue:eventVenue,date:dateLabel(e.date),recipient:label,details})});
  }
 }else invalid("Choose staffing or CCLG email.");
 return {drafts:await Promise.all(drafts.map(async d=>({...d,reviewKey:await digest(d)}))),warnings};
}
export async function planningMailRoute(request,env,session,data,venues,masters,scope={}){
 let input;
 try{
  if(Number(request.headers.get("Content-Length"))>32768)return replies({ok:false,error:"MAIL_REQUEST_TOO_LARGE"},413);
  const body=await request.text();
  if(body.length>32768)return replies({ok:false,error:"MAIL_REQUEST_TOO_LARGE"},413);
  input=JSON.parse(body);
  if(!input||!["review","send"].includes(input.action))invalid("Choose Review or Send.");
  if(scope.onlyKind&&scope.onlyKind!==input.kind)return replies({ok:false,error:"ROLE_FORBIDDEN"},403);
  const [routes,templates]=await Promise.all([getLiveMailSettings(env),getMailTemplates(env)]);
  const reviewed=await buildPlanningMail(input,data,venues,masters,routes,templates);
  if(input.action==="review")return replies({ok:true,...reviewed,directMail:routes.directMail});
  const route=reviewed.drafts.find(d=>d.id===input.recipientId&&d.reviewKey===input.reviewKey);
  if(!route)return replies({ok:false,error:"MAIL_RECIPIENTS_CHANGED_REFRESH",message:"The recipient group, template or order changed. Review the email again."},409);
  const dispatchKey=route.kind==="cclg"?"cclg:"+await digest([route.eventIds,route.id,route.orderKey]):"staffing:"+route.reviewKey;
  try{await sendRoutedMail(env,{...route,dispatchKey,actor:session.id});}
  catch(e){return replies({ok:false,error:/^[A-Z_]+$/.test(e.message)?e.message:"MAIL_STATUS_UNKNOWN_CHECK_SENT_ITEMS"},409);}
  return replies({ok:true,submitted:true});
 }catch(e){return replies({ok:false,error:"INVALID_PLANNING_MAIL",message:e instanceof SyntaxError?"Invalid email request.":e.message},422);}
}
