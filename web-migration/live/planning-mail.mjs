import {readManualStatus,recordManualStatus,getManualTemplates} from "./manual-whatsapp-status.mjs";
import {normalizeWhatsApp,renderManualTemplate} from "./public/whatsapp-contact.mjs";
import {supplierRevision,supplierMailHistory,stageSupplierMailSnapshot} from "./supplier-mail-revisions.mjs";
import {financeStaffingProjection} from "./review22-staffing.mjs";
import {readOperationalExtras} from "./finance-extra-operational.mjs";
import {staffingRevision,readStaffingMailHistory,stageStaffingMailSnapshot} from "./staffing-mail-revisions.mjs";
// Resolve routes from saved event assignments. Review tokens bind a send to the exact draft.
import {sha256Hex} from "./auth.mjs";
import {MAIL_ROUTES,getLiveMailSettings,externalMailGroup,sendRoutedMail,vendorMailGroup,warehouseMailGroup} from "./email-routing.mjs";
import {DEFAULT_TEMPLATES,getMailTemplates,renderMail} from "./mail-templates.mjs";
import {defaultCCLGLogistics,isWarehouseBlueRoute} from "./public/cclg-engine.mjs";
import {staffingEmailHTML,staffingAttachment} from "./staffing-mail-format.mjs";

const MAX_EVENTS=100;
const invalid=(message)=>{throw Error(message);};
const knownId=x=>typeof x==="string"&&/^[a-z0-9][a-z0-9-]{0,63}$/i.test(x);
const replies=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store, private"}});
const dateLabel=date=>date.split("-").reverse().join("/");
const shortEvent=(ev,venue)=>[dateLabel(ev.date),ev.no?"Event "+ev.no:"",venue?.name,ev.title].filter(Boolean).join(" · ");
const digest=async route=>sha256Hex(JSON.stringify(route));
// Route each saved staffing allocation to its own agency. Never include another
// agency's staffing counts or shifts in the recipient's draft.
export function staffingAgencyAllocations(ev,data,venue,masters={}){
 const E=globalThis.WeeklyPlanning,M=globalThis.WeeklyMethod;
 const staff=ev.staffing||{},suggested=M.staffingSuggestions(data,ev),groups=new Map(),warnings=[];
 const managerDirectory=[...(data.staffRecords||[]),...(data.teams||[]).flatMap(t=>(t.managerProfiles||[]).map(m=>({...m,agencyId:t.id,agency:t.name})))];
 const people=masters.people||masters.contacts||data.people||[];
 const onDay=staff.plannerPay&&!staff.plannerPay.useAssigned?staff.plannerPay.plannerId:ev.plannerId;
 const planner=people.find(p=>String(p.id)===String(onDay));
 const contactLabel=p=>[p?.name||p?.contact_name||p?.contactName,p?.phone||p?.contact_phone||p?.contactPhone].filter(Boolean).join(" · ");
 const plannerName=contactLabel(planner)||"Not assigned";
 const managerEntries=[...(staff.managerId?[{managerId:staff.managerId,managerShift:staff.managerShift||"Single"}]:[]),...(staff.managerAssignments||[])];
 const managerNames=managerEntries.map(x=>contactLabel(managerDirectory.find(m=>m.id===x.managerId))).filter(Boolean);
 const assignedAgency=record=>record?.agencyId||(record?.agency?(data.teams||[]).find(t=>M.norm(t.name)===M.norm(record.agency))?.id:"");
 const add=(agencyId,line,row)=>{
  if(!(data.teams||[]).some(t=>t.id===agencyId)){warnings.push(shortEvent(ev,venue)+" · "+line+" has no valid staffing agency; not emailed.");return;}
  if(!groups.has(agencyId))groups.set(agencyId,[]);
  groups.get(agencyId).push({line,...row});
 };
 const shiftLine=(role,s)=>{
  M.actualShift(s);
  return {line:role+" "+s.count+" · Reporting "+s.start+" · Finish "+s.end,role,count:s.count,start:s.start,end:s.end};
 };
 const addShift=(agencyId,role,shift)=>{const row=shiftLine(role,shift);add(agencyId,row.line,row);};
 const addUntimed=(agencyId,role,count)=>add(agencyId,role+" "+count+" · timing to confirm",{role:role+" (timing to confirm)",count});
 const roleAgency=role=>{
  const canonical=E.canonicalStaffRole(role);
  if(Object.hasOwn(staff.roleAgencies||{},canonical))return staff.roleAgencies[canonical]||staff.teamId;
  const id=E.staffAssignment(staff,canonical),record=(data.staffRecords||[]).find(r=>r.id===id);
  return (canonical==="Bar staff"?staff.roleAgencies?.Bartender:"")||assignedAgency(record)||(data.teams||[]).find(t=>t.id===id)?.id||staff.teamId;
 };
 const floorBar=[["Floor waiter","floor",ev.waiterShifts||[],"Floor staff"],["Bar staff","bar",ev.barShifts||[],"Bar staff"]];
 for(const [role,kind,rows,label] of floorBar){
  if(M.staffingReviewState(staff,suggested[kind],kind)==="stale"){warnings.push(shortEvent(ev,venue)+" · "+label+" needs review; not emailed.");continue;}
  for(const r of kind==="bar"?["Bar staff","Mixologist"]:[role]){
   const shifts=rows.filter(row=>E.canonicalStaffRole(row.role||role)===r&&Number(row.count)>0);
   if(shifts.length)for(const row of shifts)addShift(row.agencyId||roleAgency(r),r==="Floor waiter"?"Floor staff":r,row);
   else{const count=E.staffCount(staff,r);if(count)addUntimed(roleAgency(r),r==="Floor waiter"?"Floor staff":r,count);}
  }
 }
 for(const row of ev.financeStaffShifts||[]){if(row.cancelled)continue;const extra=ev.mailFinanceDemand?.find(x=>x.extraId===row.financeExtraId&&x.target==="Staffing"&&x.status==="Confirmed"&&x.revision===row.financeExtraRevision&&x.quantity===row.count&&x.key==="staff:"+row.role);if(!extra||!row.start||!row.end||!row.agencyId){warnings.push(shortEvent(ev,venue)+" · Finance staff allocation requires current approval, agency and timings.");continue;}addShift(row.agencyId,(row.role==="Floor waiter"?"Floor staff":row.role)+" · extra",row);}
 const counted=new Set(["Floor waiter","Bar staff","Bartender","Mixologist","Event Manager","Chef"]);
 const special=ev.specialShifts||[];
 for(const row of special){if(Number(row.count)>0){
  const record=(data.staffRecords||[]).find(r=>r.id===E.staffAssignment(staff,row.role));
  addShift(row.agencyId||roleAgency(row.role),row.role,row);counted.add(row.role);
 }}
 for(const role of E.staffRoles(staff)){
  if(counted.has(role))continue;
  const count=E.staffCount(staff,role);
  if(count){const record=(data.staffRecords||[]).find(r=>r.id===E.staffAssignment(staff,role));addUntimed(roleAgency(role),role,count);}
 }
 for(const chef of staff.chefAssignments||[])if(chef.count)add(chef.agencyId||roleAgency("Chef"),"Chef "+chef.count+" · "+chef.shift+" shift"+(chef.name?" · "+chef.name:""),{role:"Chef ("+chef.shift+" shift)",count:chef.count});
 for(const entry of managerEntries){
  const manager=managerDirectory.find(m=>m.id===entry.managerId);
  if(!manager){warnings.push(shortEvent(ev,venue)+" · Event Manager record missing; not emailed.");continue;}
  const agency=assignedAgency(manager)||(data.teams||[]).find(t=>t.managers?.includes(manager.id))?.id;
  // Independent managers are listed as event contacts, not ordered from an agency.
  if(agency)add(agency,"Event Manager: "+manager.name+" · "+(entry.managerShift||"Single")+" shift",{role:"Event Manager: "+manager.name+" ("+(entry.managerShift||"Single")+" shift)",count:1});
 }
 if(!groups.size&&!warnings.length)warnings.push(shortEvent(ev,venue)+" has no assigned staffing to email.");
 const sessions=ev.sessions.map(s=>s.name+" "+s.pax+" guests"+(s.hall||ev.hall?" · Hall "+(s.hall||ev.hall):"")).join(", ");
 const times=[["arrivalTime","Arrival"],["breakfastStart","Breakfast"],["lunchStart","Lunch"],["receptionStart","Reception"],["canapeStart","Canapés"],["dinnerStart","Dinner"],["dinnerFinish","Dinner finish"],["dessertEnd","Dessert end"],["barClose","Bar close"],["eventFinish","Event finish"]].flatMap(([key,label])=>{
  const v=key==="arrivalTime"?ev.arrivalTime:ev.calc?.[key];return v?[label+" "+v]:[];
 }).join(" · ");
 const header=[sessions,"Planner: "+plannerName,"Event Manager(s): "+(managerNames.join(", ")||"Not assigned")].filter(Boolean);
 const sections=new Map([...groups].map(([id,rows])=>[id,{title:shortEvent(ev,venue),details:header,rows}]));
 return {groups:new Map([...sections].map(([id,section])=>[id,[section.title,...section.details,...section.rows.map(r=>r.line)].join("\n")])),sections,warnings};
}
// Kitchen agency booking contains confirmed Porter rows only. Named Chefs are
// independent staff; never route them, their rates or legacy Kitchen rows to an agency.
export function kitchenMailEvent(ev,plan){
 if(!plan||!["confirmed","finance_finalised"].includes(plan.status))return null;
 return {...ev,staffing:{status:"Confirmed",plannerPay:ev.staffing?.plannerPay,counts:{},managerId:ev.staffing?.managerId,managerAssignments:ev.staffing?.managerAssignments},
  waiterShifts:[],barShifts:[],specialShifts:(plan.rows||[]).filter(r=>r.role==="Kitchen Porter"&&r.agencyId&&r.start&&r.finish).map(r=>({role:"Kitchen Porter",count:r.quantity,agencyId:r.agencyId,start:r.start,end:r.finish,breakMinutes:r.breakMinutes}))};
}
export function kitchenMailSections(ev,plan,staffingState,venue,masters){
 const sections=new Map(),warnings=[];
 if(!["confirmed","finance_finalised"].includes(plan?.status))return {sections,warnings:["Confirm Kitchen staffing before notifying recipients."]};
 const title=shortEvent(ev,venue),people=masters.contacts||masters.people||[],planner=people.find(p=>String(p.id)===String(ev.plannerId));
 const details=["Planner: "+(planner?.name||"Not assigned")];
 for(const r of plan.rows||[]){
  if(r.cancelled)continue;
  if(r.financeExtraId&&!ev.mailFinanceDemand?.some(x=>x.extraId===r.financeExtraId&&x.status==="Confirmed"&&x.revision===r.financeExtraRevision&&x.key==="staff:"+r.role)){warnings.push("Kitchen Finance extra requires review.");continue;}
  let id,row;
  if(r.role==="Chef"){
   const profiles=(staffingState.staffRecords||[]).filter(p=>p.id===r.chefId&&p.role==="Chef"&&!p.agency&&!p.agencyId);
   if(profiles.length!==1||!["Single","Double"].includes(r.shift)){warnings.push("Named Chef or shift requires review.");continue;}
   id="chef:"+r.chefId;row={role:"Chef · "+profiles[0].name+" ("+r.shift+" shift)",count:1,line:"Chef · "+profiles[0].name+" · "+r.shift+" shift"};
  }else if(r.role==="Kitchen Porter"&&r.agencyId){
   if((r.payBasis==="shift"?!["Single","Double"].includes(r.shift):!r.start||!r.finish)||!staffingState.teams.some(t=>t.id===r.agencyId&&t.roles?.includes("Kitchen Porter"))){warnings.push("Porter agency or timings require review.");continue;}
   id=r.agencyId;row=r.payBasis==="shift"?{role:"Kitchen Porter · "+r.shift+" shift",count:r.quantity,line:"Kitchen Porter "+r.quantity+" · "+r.shift+" shift"}:{role:"Kitchen Porter",count:r.quantity,start:r.start,end:r.finish,line:"Kitchen Porter "+r.quantity+" · Reporting "+r.start+" · Finish "+r.finish};
  }else continue;
  const section=sections.get(id)||{title,details,rows:[]};section.rows.push(row);sections.set(id,section);
 }
 return {sections,warnings};
}
export async function buildPlanningMail(input,data,venues,masters,routes=MAIL_ROUTES,templates=DEFAULT_TEMPLATES){
 const manual=input.channel==="manual-whatsapp";
 const ids=input.eventIds;
 if(!Array.isArray(ids)||!ids.length||ids.length>MAX_EVENTS||ids.some(x=>!knownId(x)))invalid("Choose 1–100 saved events. Narrow the planning date or filters to email a smaller group.");
 const events=[...new Set(ids)].map(id=>data.events.find(e=>e.id===id));
 if(events.some(e=>!e))invalid("One or more events changed. Refresh the Planning Sheet.");
 const venue=ev=>venues.find(v=>v.id===ev.venueId);
 const drafts=[],warnings=[],staffingState={...data,venues};
 if(input.kind==="staffing"){
  const groups=new Map();
  const department=input.department==="kitchen"?"kitchen":"operations";
  const revisionMail=data.staffMailHistory;
  if(revisionMail){for(const ev of events){
   const projection=financeStaffingProjection(ev,null),source={...ev,...projection.operations};
   const result=department==="kitchen"?kitchenMailSections(ev,data.kitchenPlan,staffingState,venue(ev),masters):staffingAgencyAllocations(source,staffingState,venue(ev),masters);
   const blocked=result.warnings.filter(w=>!w.endsWith(" has no assigned staffing to email."));
   warnings.push(...blocked);if(blocked.length)continue;
   const priorIds=[...revisionMail.history.keys()].filter(k=>k.startsWith(ev.id+"|")).map(k=>k.slice(ev.id.length+1));
   const ids=new Set([...result.sections.keys(),...priorIds]);
   for(const id of ids){
    const key=ev.id+"|"+id,previous=revisionMail.history.get(key),current=result.sections.get(id)||null;
    if(revisionMail.pending.has(key)){warnings.push(shortEvent(ev,venue(ev))+" · Previous email submission is unresolved. Check Gmail Sent.");continue;}
    const diff=staffingRevision(current,previous);if(!diff)continue;
    const chef=department==="kitchen"&&id.startsWith("chef:");
    const agency=chef?(data.staffRecords||[]).find(p=>p.id===id.slice(5)&&p.role==="Chef"&&!p.agency&&!p.agencyId):data.teams.find(a=>a.id===id),to=agency&&externalMailGroup(chef?agency.email:agency.mailGroup,routes);
    if(manual?!normalizeWhatsApp(agency?.whatsapp):(!to||chef&&to.includes(",")||previous&&previous.to!==to)){warnings.push(shortEvent(ev,venue(ev))+" · "+(agency?.name||id)+" · Recipient changed or unavailable; review previous recipient manually.");continue;}
    const section=diff.section,range=dateLabel(ev.date),details=[section.title,...section.details,...section.rows.map(r=>r.line)].join("\n");
    const template=renderMail(templates,"staffing",{recipient:agency.name,date:range,details:"{{details}}"}).body;
    const mail=renderMail(templates,"staffing",{recipient:agency.name,date:range,details});
    drafts.push({kind:"staffing",department,id,label:diff.type+" · "+agency.name,from:routes.gmailSender||"",replyTo:routes.staffingFrom,to,cc:routes.staffingCc,eventIds:[ev.id],...mail,subject:(diff.type==="New"?"":diff.type.toUpperCase()+" · ")+mail.subject,htmlBody:staffingEmailHTML(template,[section]),attachments:chef?[]:[staffingAttachment(agency.name,[section])],staffingSnapshot:{next:diff.next,previousKey:previous?.dispatchKey||""}});
   }
  }}else{
  for(const ev of events){
   const projection=financeStaffingProjection(ev,null);
   const source=department==="kitchen"?kitchenMailEvent(ev,data.kitchenPlan):{...ev,...projection.operations};
   if(!source){warnings.push(shortEvent(ev,venue(ev))+" · Confirm Kitchen staffing before reviewing emails.");continue;}
   // Kitchen emails list managers as contacts, not agency orders.
   const result=staffingAgencyAllocations(source,staffingState,venue(ev),masters);
   if(department==="kitchen")for(const [id,section] of result.sections){
    section.rows=section.rows.filter(r=>r.role==="Kitchen Porter");
    if(!section.rows.length)result.sections.delete(id);
   }
   warnings.push(...result.warnings);
   for(const [id,details] of result.sections){
    const agency=data.teams.find(a=>a.id===id);
    if(!groups.has(id))groups.set(id,{agency,events:[],details:new Map()});
    groups.get(id).events.push(ev);groups.get(id).details.set(ev.id,details);
   }
  }
  for(const {agency,events,details:byEvent} of groups.values()){
   const sorted=[...events].sort((a,b)=>(a.date+"|"+a.id).localeCompare(b.date+"|"+b.id));
   const to=externalMailGroup(agency.mailGroup,routes),cc=routes.staffingCc;
   if(!to){warnings.push(agency.name+" has no valid recipient group in Staffing Agencies.");continue;}
   const range=dateLabel(sorted[0].date)+(sorted.at(-1).date!==sorted[0].date?" to "+dateLabel(sorted.at(-1).date):"");
   const sections=sorted.map(ev=>byEvent.get(ev.id));
   const details=sections.map(section=>[section.title,...section.details,...section.rows.map(r=>r.line)].join("\n")).join("\n\n");
   const template=renderMail(templates,"staffing",{recipient:agency.name,date:range,details:"{{details}}"}).body;
   drafts.push({kind:"staffing",department,id:agency.id,label:(department==="kitchen"?"Kitchen":"Operations")+" · "+agency.name,from:routes.gmailSender||"",replyTo:routes.staffingFrom,to,cc,
    eventIds:sorted.map(e=>e.id),...renderMail(templates,"staffing",{recipient:agency.name,date:range,details}),
    htmlBody:staffingEmailHTML(template,sections),attachments:[staffingAttachment(agency.name,sections)]});
  }
  if(department==="kitchen"&&["confirmed","finance_finalised"].includes(data.kitchenPlan?.status)){
   // An optional direct assignment email, never a Chef agency booking.
   for(const ev of events)for(const row of data.kitchenPlan.rows||[]){
    if(row.role!=="Chef"||row.agencyId||row.quantity!==1||!["Single","Double"].includes(row.shift))continue;
    const matches=(data.staffRecords||[]).filter(p=>p.id===row.chefId&&p.role==="Chef"&&!p.agency&&!p.agencyId);
    if(matches.length!==1){warnings.push("Optional Chef email skipped: named profile needs review.");continue;}
    const person=matches[0],to=externalMailGroup(person.email,routes);
    if(!to||to.includes(",")){warnings.push(person.name+" · optional Chef email unavailable: no valid individual email address.");continue;}
    const details=[shortEvent(ev,venue(ev)),"Chef: "+person.name,"Assignment: "+row.shift+" shift"].join("\n");
    drafts.push({kind:"staffing",department:"kitchen",id:"chef:"+person.id,label:"Kitchen · Chef · "+person.name,from:routes.gmailSender||"",replyTo:routes.staffingFrom,to,cc:routes.staffingCc,eventIds:[ev.id],
     ...renderMail(templates,"staffing",{recipient:person.name,date:dateLabel(ev.date),details}),attachments:[]});
   }
  }
  }
 }else if(input.kind==="cclg"){
  if(events.length!==1)invalid("Choose one CCLG event.");
  const e=events[0],kind=["Linen","Furniture","Ice"].includes(e.kind)?e.kind:["Linen","Furniture","Ice"].includes(input.orderType)?input.orderType:"CCLG";
  const order=e.kind?e.cclg:kind==="CCLG"?e.cclg:kind==="Linen"?e.linen:kind==="Furniture"?e.furniture:e.ice;
  const deliveries=order?.deliveries||[],updates=order?.routingUpdates||[],eventVenue=venue(e)?.name||"";
  const logistics=defaultCCLGLogistics(e,venue(e)||{},order?.logistics);
  const deliveryDate=logistics.deliveryDate?dateLabel(logistics.deliveryDate):"To confirm";
  const pickupDate=logistics.pickupDate?dateLabel(logistics.pickupDate):"To confirm";
  if(!deliveries.length&&!updates.length&&!data.supplierHistory?.history.size)invalid("Open the CCLG builder and use Preview & save PO before emailing.");
  const norm=globalThis.WeeklyMethod.norm;
  const sources=updates.length?updates.flatMap(d=>[...d.from,...d.to]):deliveries.map(d=>d.source);
  if(data.supplierHistory){
   const history=data.supplierHistory,reference=e.no||e.id,groups=new Map();
   for(const d of deliveries){
    const source=d.source;
    if(!source||["Venue provided","Unassigned","Warehouse / Unit","Warehouse","Warehouse-ALC"].includes(source)||isWarehouseBlueRoute(source))continue;
    const matches=masters.vendors.filter(v=>norm(v.vendor_name)===norm(source));
    if(matches.length!==1){warnings.push(source+" needs an exact supplier master match.");continue;}
    const vendor=matches[0],id=String(vendor.id),entry=groups.get(id)||{vendor,lines:[]};
    entry.lines.push(d.name+(d.variety?" ("+d.variety+")":"")+" · "+d.hall+" · "+(d.pack>1?d.order+" crate(s) × "+d.pack+" ("+d.qty+" required)":d.order+" "+(d.unit||"units")));groups.set(id,entry);
   }
   // Unresolved routing must not look like a cancellation.
   if(!warnings.length)for(const id of new Set([...groups.keys(),...history.history.keys()])){
    const entry=groups.get(id),prior=history.history.get(id);
    if(history.pending.has(id)){warnings.push("Supplier "+id+" · previous submission unresolved; check Gmail Sent.");continue;}
    const vendor=entry?.vendor||masters.vendors.find(v=>String(v.id)===id),to=vendorMailGroup(vendor,routes);
    if(manual?!normalizeWhatsApp(vendor?.whatsapp):(!to||prior&&prior.to!==to)){warnings.push("Supplier "+id+" · recipient changed or unavailable; review manually.");continue;}
    const label=vendor.vendor_name;
    const current=entry?{reference,date:e.date,venue:eventVenue,event:shortEvent(e,venue(e)),logistics,lines:[...entry.lines].sort()}:null;
    const diff=supplierRevision(current,prior);if(!diff)continue;
    const base=current||prior.snapshot;
    const details=[diff.type.toUpperCase()+" · "+kind+" purchase order "+base.reference,"Event: "+base.event,"Venue: "+base.venue,"Supplier: "+label,
     ...(current?["Delivery: "+[deliveryDate,logistics.deliveryTime].filter(Boolean).join(" "),"Delivery address: "+(logistics.deliveryAddress||"To confirm"),"Contact: "+([logistics.contactName,logistics.contactPhone].filter(Boolean).join(" · ")||"To confirm"),"Pickup: "+[pickupDate,logistics.pickupTime].filter(Boolean).join(" "),logistics.instructions||"",diff.type==="New"?"Current order:":"Replace the previous order with this full current order:",...current.lines]:["Cancel the entire previously submitted supplier order."]),
     ...(diff.removed.length?["","Remove / supersede previous lines:",...diff.removed]:[])].filter(Boolean).join("\n");
    const mail=renderMail(templates,"po",{type:diff.type+" "+kind,reference:base.reference,venue:base.venue,date:dateLabel(base.date),recipient:label,details});
    drafts.push({kind:"cclg",id,label:diff.type+" · "+label,from:routes.gmailSender||"",replyTo:routes.poFrom,to,cc:"",eventIds:[e.id],orderKey:await digest([kind,id,prior?.dispatchKey||"",diff.next]),...mail,subject:(diff.type==="New"?"":diff.type.toUpperCase()+" · ")+mail.subject,supplierSnapshot:{orderId:e.id,kind,key:id,to,next:diff.next}});
   }
  }else{
  // Warehouse routes are handled by the Blue Zone, not by a second Warehouse PO email.
  for(const source of new Set(sources.filter(s=>s!=="Venue provided"&&s!=="Unassigned"&&!(kind==="CCLG"&&isWarehouseBlueRoute(s))))){
   const warehouse=["Warehouse / Unit","Warehouse","Warehouse-ALC"].includes(source),matches=masters.vendors.filter(v=>norm(v.vendor_name)===norm(source));
   const vendor=matches.length===1?matches[0]:null;
   const to=warehouse?warehouseMailGroup(masters.vendors,routes):vendorMailGroup(vendor,routes);
   if(!to){warnings.push(source+" needs a valid PO mail group in Vendors.");continue;}
   const lines=deliveries.filter(d=>norm(d.source)===norm(source)).map(d=>d.name+(d.variety?" ("+d.variety+")":"")+
    " · "+d.hall+" · "+(d.pack>1?d.order+" crate(s) × "+d.pack+" ("+d.qty+" required)":d.order+" "+(d.unit||"units")));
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
  }
 }else invalid("Choose staffing or CCLG email.");
 return {drafts:await Promise.all(drafts.map(async d=>{
  const recipient=d.kind==="staffing"?(d.id.startsWith("chef:")?(data.staffRecords||[]).find(p=>p.id===d.id.slice(5)):data.teams.find(a=>a.id===d.id)):masters.vendors.find(v=>String(v.id)===d.id);
  const whatsapp=normalizeWhatsApp(recipient?.whatsapp);
  const messageBody=manual?renderManualTemplate(data.manualTemplates?.[d.kind==="staffing"?"staffing":"po"],d.body):d.body;
  return {...d,body:messageBody,reviewKey:await digest(manual?["manual-whatsapp",d.kind,d.id,d.eventIds,d.subject,messageBody,whatsapp]:d),...(whatsapp?{whatsapp}:{})};
 })),warnings};
}
export async function planningMailRoute(request,env,session,data,venues,masters,scope={}){
 let input;
 try{
  if(Number(request.headers.get("Content-Length"))>32768)return replies({ok:false,error:"MAIL_REQUEST_TOO_LARGE"},413);
  const body=await request.text();
  if(body.length>32768)return replies({ok:false,error:"MAIL_REQUEST_TOO_LARGE"},413);
  input=JSON.parse(body);
  if(!input||!["review","send","manual-review","manual-sent","manual-acknowledged"].includes(input.action))invalid("Choose Review or Send.");
  const manual=input.action.startsWith("manual-");
  input.channel=manual?"manual-whatsapp":"email";
  if(scope.onlyKind&&scope.onlyKind!==input.kind)return replies({ok:false,error:"ROLE_FORBIDDEN"},403);
  if(input.kind==="staffing"){
   const dept=scope.department||"operations";
   if(input.department!==undefined&&input.department!==dept)return replies({ok:false,error:"ROLE_FORBIDDEN"},403);
   input.department=dept;
  }
  const [routes,templates]=await Promise.all([getLiveMailSettings(env),getMailTemplates(env)]);
  if(input.kind==="staffing"&&Array.isArray(input.eventIds)&&input.eventIds.length<=MAX_EVENTS&&input.eventIds.every(knownId)){
   const ids=[...new Set(input.eventIds)];
   data={...data,staffMailHistory:manual?{history:new Map(),pending:new Set()}:await readStaffingMailHistory(env.DB,ids,input.department),events:await Promise.all(data.events.map(async e=>ids.includes(e.id)?{...e,mailFinanceDemand:await readOperationalExtras(env.DB,e.id)}:e))};
  }
  if(input.kind==="cclg"&&Array.isArray(input.eventIds)&&input.eventIds.length===1&&knownId(input.eventIds[0])){const e=data.events.find(e=>e.id===input.eventIds[0]);if(e){const kind=["Linen","Furniture","Ice"].includes(e.kind)?e.kind:["Linen","Furniture","Ice"].includes(input.orderType)?input.orderType:"CCLG";data={...data,supplierHistory:manual?{history:new Map(),pending:new Set()}:await supplierMailHistory(env.DB,e.id,kind)};}}
  if(manual)data={...data,manualTemplates:await getManualTemplates(env.DB)};
  const reviewed=await buildPlanningMail(input,data,venues,masters,routes,manual?DEFAULT_TEMPLATES:templates);
  if(manual){
   // Review the complete current saved allocation, independent of email dispatch history.
   const drafts=reviewed.drafts.filter(d=>d.whatsapp);
   if(input.action==="manual-review")return replies({ok:true,drafts:await Promise.all(drafts.map(async d=>({kind:d.kind,id:d.id,label:d.label,eventIds:d.eventIds,subject:d.subject,body:d.body,whatsapp:d.whatsapp,reviewKey:d.reviewKey,manualStatus:await readManualStatus(env.DB,d.reviewKey)}))),warnings:reviewed.warnings});
   const route=drafts.find(d=>d.id===input.recipientId&&d.reviewKey===input.reviewKey);
   if(!route)return replies({ok:false,error:"MANUAL_MESSAGE_CHANGED_REFRESH"},409);
   return replies({ok:true,manualStatus:await recordManualStatus(env.DB,route,session.id,input.action)});
  }
  if(input.action==="review")return replies({ok:true,...reviewed,directMail:routes.directMail});
  const route=reviewed.drafts.find(d=>d.id===input.recipientId&&d.reviewKey===input.reviewKey);
  if(!route)return replies({ok:false,error:"MAIL_RECIPIENTS_CHANGED_REFRESH",message:"The recipient group, template or order changed. Review the email again."},409);
  if(route.kind==="staffing"&&!routes.directMail)return replies({ok:false,error:"MAILBOX_CONNECTION_REQUIRED"},409);
  const dispatchKey=route.kind==="cclg"?"cclg:"+await digest([route.eventIds,route.id,route.orderKey]):"staffing:"+route.reviewKey;
  try{await stageStaffingMailSnapshot(env.DB,dispatchKey,route);await stageSupplierMailSnapshot(env.DB,dispatchKey,route.supplierSnapshot);await sendRoutedMail(env,{...route,dispatchKey,actor:session.id});}
  catch(e){return replies({ok:false,error:/^[A-Z_]+$/.test(e.message)?e.message:"MAIL_STATUS_UNKNOWN_CHECK_SENT_ITEMS"},409);}
  return replies({ok:true,submitted:true});
 }catch(e){return replies({ok:false,error:"INVALID_PLANNING_MAIL",message:e instanceof SyntaxError?"Invalid email request.":e.message},422);}
}

 // Automatic notifications are amendments to previously submitted bookings only.
 // First issue remains a deliberate review/send action.
export function changedPlanningMailKinds(before,after,rights){
  if(!before||!after)return [];
  const different=keys=>keys.some(k=>JSON.stringify(before[k]??null)!==JSON.stringify(after[k]??null));
  const changes=[];
  if(rights.staff&&different(["date","venueId","hall","sessions","plannerId","staffing","waiterShifts","barShifts","specialShifts","financeStaffShifts"]))changes.push("staffing");
  if(rights.orders)for(const [key,kind] of [["cclg","CCLG"],["linen","Linen"],["furniture","Furniture"],["ice","Ice"]])if(different([key,"date","venueId","hall"]))changes.push(kind);
  return changes;
 }
export async function notifyPlanningAmendments(env,session,before,after,data,venues,masters,rights,stillCurrent){
  const outcomes=[];
  for(const kind of changedPlanningMailKinds(before,after,rights)){
   try{
    const staffing=kind==="staffing",id=after.id;
    if(!await stillCurrent())throw Error("PLANNING_REVISION_CONFLICT");
    const history=staffing?await readStaffingMailHistory(env.DB,[id]):await supplierMailHistory(env.DB,id,kind);
    if(!history.history.size&&!history.pending.size)continue;
    const source=staffing?{...after,mailFinanceDemand:await readOperationalExtras(env.DB,id)}:after;
    const view={...data,events:[source],...(staffing?{staffMailHistory:history}:{supplierHistory:history})};
    const [routes,templates]=await Promise.all([getLiveMailSettings(env),getMailTemplates(env)]);
    const result=await buildPlanningMail({kind:staffing?"staffing":"cclg",department:"operations",eventIds:[id],orderType:kind},view,venues,masters,routes,templates);
    for(const message of result.warnings)outcomes.push({eventId:id,kind,status:"Review required",message});
    if(!routes.directMail&&result.drafts.length){outcomes.push({eventId:id,kind,status:"Not sent",message:"Connect Gmail before sending amendments."});continue;}
    for(const route of result.drafts){
     if(!await stillCurrent())throw Error("PLANNING_REVISION_CONFLICT");
     const dispatchKey=staffing?"staffing:"+route.reviewKey:"cclg:"+await digest([route.eventIds,route.id,route.orderKey]);
     try{
      await stageStaffingMailSnapshot(env.DB,dispatchKey,route);
      await stageSupplierMailSnapshot(env.DB,dispatchKey,route.supplierSnapshot);
      await sendRoutedMail(env,{...route,dispatchKey,actor:session.id});
      outcomes.push({eventId:id,kind,status:"Submitted",message:route.label});
     }catch(e){outcomes.push({eventId:id,kind,status:"Check email",message:e.message||"MAIL_STATUS_UNKNOWN_CHECK_SENT_ITEMS"});}
    }
   }catch(e){outcomes.push({eventId:after.id,kind,status:"Not sent",message:e.message||"MAIL_REVIEW_REQUIRED"});}
  }
  return outcomes;
 }

export async function notifyKitchenAmendments(env,session,event,plan,data,venues,masters,stillCurrent){
 const outcomes=[];
 try{
  if(plan.status!=="confirmed")return outcomes;
  const history=await readStaffingMailHistory(env.DB,[event.id],"kitchen");
  if(!history.history.size&&!history.pending.size)return outcomes;
  const [routes,templates,demand]=await Promise.all([getLiveMailSettings(env),getMailTemplates(env),readOperationalExtras(env.DB,event.id)]);
  const result=await buildPlanningMail({kind:"staffing",department:"kitchen",eventIds:[event.id]},{...data,events:[{...event,mailFinanceDemand:demand}],kitchenPlan:plan,staffMailHistory:history},venues,masters,routes,templates);
  for(const message of result.warnings)outcomes.push({status:"Review required",message});
  for(const route of result.drafts){
   if(!routes.directMail||!await stillCurrent()){outcomes.push({status:"Not sent",message:"Gmail unavailable or Kitchen revision changed."});break;}
   const dispatchKey="staffing:"+route.reviewKey;
   try{await stageStaffingMailSnapshot(env.DB,dispatchKey,route);await sendRoutedMail(env,{...route,dispatchKey,actor:session.id});outcomes.push({status:"Submitted",message:route.label});}
   catch(e){outcomes.push({status:"Check email",message:e.message});}
  }
 }catch(e){outcomes.push({status:"Not sent",message:e.message||"MAIL_REVIEW_REQUIRED"});}
 return outcomes;
}
