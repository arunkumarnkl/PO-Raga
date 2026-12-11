import {lockedSummary,DRAFT_KIND} from "./menu-approval-lock.mjs";
import {normalizeSavedDraft} from "./public/menu-saved-draft.mjs";
import {eventMenuSummary} from "./public/menu-event-summary.mjs";
const list=v=>Array.isArray(v)?v:[];
const obj=v=>v&&typeof v==="object"&&!Array.isArray(v)?v:{};
const pick=(o,keys)=>Object.fromEntries(keys.filter(k=>Object.hasOwn(o||{},k)).map(k=>[k,o[k]]));
export const SECTIONS=[
 ["information","Event information",["eventType","brideName","groomName","welcomeNote","welcomeRich","signageNote","signageRich","plannerArrangeNote","plannerArrangeRich","plannerArrangeHidden","logoUrl","printWording"],["Operations","Kitchen","Staffing","Bar","Warehouse","Finance","Venue"]],
 ["sessions","Meal sessions & guest counts",["mealSetup"],["Operations","Kitchen","Staffing","Bar","Warehouse","Venue"]],
 ["itinerary","Itinerary / run sheet",["itinerary","runSheet","runSheetRich"],["Operations","Kitchen","Staffing","Venue"]],
 ["setup","Hall setup & venue instructions",["hallSetup","venueNotes","venueNotesRich","seatingNotes","seatingNotesRich"],["Operations","Warehouse","Venue"]],
 ["food","Food menu & allergens",["menus","courses","clientMenu","tasting"],["Kitchen","Operations"]],
 ["drinks","Drinks packages",["packageNotes","packageNotesRich","barChoices"],["Bar","Operations"]],
 ["staffing","Staffing & briefing",["staffingBriefing","staffingNotes"],["Staffing","Operations","Finance"]],
 ["suppliers","Suppliers & deliveries",["supplierPlan","supplierNotes","supplierNotesRich"],["Operations","Warehouse"]],
 ["instructions","Special instructions",["specialRequests","specialRequestsRich","mealInstructions"],["Operations","Kitchen","Staffing","Bar","Warehouse","Venue"]]
].map(([id,label,fields,departments])=>({id,label,fields,departments}));
export const SESSION_SECTIONS=["sessions","itinerary","setup","food","drinks"];
export function mergeSection(previous,submitted,id,session,event={}){
 if(session!==undefined){
  const before=obj(previous),input=obj(submitted),names=new Set([...list(before.eventInfo?.sessions),...list(event.sessions),...list(input.eventInfo?.sessions)].map(s=>s.name));
  if(!SESSION_SECTIONS.includes(id)||!(session===null&&["itinerary","setup"].includes(id))&&(typeof session!=="string"||!names.has(session)))throw Error("UNKNOWN_SESSION");
  const next={...before};
  if(id==="sessions"){
   const base=obj(before.eventInfo),newInfo=obj(input.eventInfo),old=list(base.sessions).length?list(base.sessions):list(event.sessions).map(s=>({name:s.name,pax:Number(s.pax||0),hall:s.hall||event.hall||"",pack:["Full","Table drinks","Reception","No drinks"].includes(s.pack)?s.pack:"No drinks"}));
   const row=list(newInfo.sessions).find(s=>s.name===session);if(!row)throw Error("SESSION_SAVE_ROW_REQUIRED");
   next.eventInfo={...(Object.keys(base).length?base:newInfo),sessions:[...old.filter(s=>s.name!==session),row].sort((a,b)=>[...names].indexOf(a.name)-[...names].indexOf(b.name))};
  }else if(id==="itinerary"||id==="setup"){
   const key=id==="itinerary"?"itinerary":"hallSetup";
   const match=r=>session===null?!r.session:r.session===session;
   next[key]=[...list(before[key]).filter(r=>!match(r)),...list(input[key]).filter(match)];
   if(session===null)Object.assign(next,pick(input,id==="itinerary"?["runSheet","runSheetRich"]:["venueNotes","venueNotesRich","seatingNotes","seatingNotesRich"]));
  }else if(id==="food"){
   // Menu Studio owns the linked menu; this only edits the legacy source rows.
   next.menus=[...list(before.menus).filter(r=>r.session!==session),...list(input.menus).filter(r=>r.session===session)];
  }else throw Error("USE_DRINKS_PACKAGE_PLANNER");
  delete next.approvedDrinksPackages;return next;
 }
 const section=SECTIONS.find(s=>s.id===id);if(!section)throw Error("UNKNOWN_SECTION");
 const before=obj(previous),input=obj(submitted),next={...before,...pick(input,section.fields)};
 if(id==="information"||id==="sessions"){
  const a=obj(before.eventInfo),b=obj(input.eventInfo);
  if(!Object.keys(b).length)throw Error("EVENT_INFORMATION_REQUIRED");
  next.eventInfo=id==="information"?{...b,...(Object.hasOwn(a,"sessions")?{sessions:a.sessions}:{})}:{...(Object.keys(a).length?a:b),sessions:b.sessions};
 }
 delete next.approvedDrinksPackages;
 return next;
}
const canonical=v=>Array.isArray(v)?v.map(canonical):v&&typeof v==="object"?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
async function digest(v){const data=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify(canonical(v))));return Array.from(new Uint8Array(data),b=>b.toString(16).padStart(2,"0")).join("");}
const validStr=x=>typeof x==="string"&&x.trim().length>0;
function menuView(raw,sheet,draft){
 try{
  let review=lockedSummary(raw,sheet);
  if(!review&&draft&&draft.status==="draft"&&draft.planning_event_id===sheet.event_id){
   const p=JSON.parse(draft.event_json);if(p.kind===DRAFT_KIND){const saved=normalizeSavedDraft(p.draft);review={ok:true,revision:draft.revision,sourceRevision:sheet.revision,saved,stale:saved.sourceRevision!==sheet.revision};}
  }
  const summary=eventMenuSummary(review,sheet.revision);
  return summary.state==="draft"?summary.meals.map(m=>({name:m.name,time:m.time,service:m.service,dishes:m.dishes,declared:m.declared,may:m.may,unrecordedDeclared:m.unrecordedDeclared,unrecordedMay:m.unrecordedMay})):null;
 }catch{return null;}
}
function views(event,raw,sheet,draft){
 const info=obj(raw.eventInfo),sessions=(Array.isArray(info.sessions)?info.sessions:list(event.sessions)).map(s=>({name:s.name,pax:Number(s.pax||0),hall:s.hall||info.hall||event.hall||"",pack:s.pack||"",style:s.style||""}));
 const planSessions=list(event.sessions).map(s=>pick(s,["name","pax","hall","pack","style"]));
 const identity={date:info.date||event.date||"",no:info.eventNo||event.no||"",title:info.title||event.title||"",venue:info.venueName||info.venueId||event.venueId||"",type:raw.eventType||event.eventType||"",arrival:info.arrivalTime||event.arrivalTime||""};
 const menu=sheet?menuView(raw,sheet,draft):null;
 const packages=event.approvedDrinksPackages;
 const drinks=list(packages?.scopes).map(s=>({name:s.name,sessions:s.sessions,tableWine:s.tableWine,...(s.mixersRequired!==undefined?{mixersRequired:s.mixersRequired}:{}),items:list(packages.items).filter(i=>i.packageId===s.packageId&&list(i.sessions).some(n=>list(s.sessions).includes(n))).map(i=>({group:i.group,label:i.label}))}));
 const values={
  information:{...identity,brideName:raw.brideName||"",groomName:raw.groomName||"",contact:info.dayName||event.dayName||"",phone:info.dayPhone||event.dayPhone||""},
  sessions:{sessions},itinerary:{rows:list(raw.itinerary),notes:raw.runSheet||""},setup:{rows:list(raw.hallSetup),venueNotes:raw.venueNotes||"",seatingNotes:raw.seatingNotes||""},
  food:{meals:menu,legacyCourses:list(raw.menus).map(m=>pick(m,["session","course","time","servingType","dishes"]))},
  drinks:{packages:drinks,notes:raw.packageNotes||"",legacyPackages:obj(event.drinkPackages)},
  staffing:{status:event.staffing?.status||"",counts:obj(event.staffing?.counts),briefing:raw.staffingBriefing||"",notes:raw.staffingNotes||""},
  suppliers:{rows:list(raw.supplierPlan),bookings:Object.entries(obj(event.bookings)).map(([kind,v])=>({kind,status:v?.status||"",supplier:v?.supplier||""})),notes:raw.supplierNotes||""},
  instructions:{notes:raw.specialRequests||"",mealInstructions:list(raw.mealInstructions)}
 };
 const deps={
  information:[pick(event,["date","no","title","venueId","hall","eventType","arrivalTime","dayName","dayPhone"]),pick(raw,SECTIONS[0].fields)],
  sessions:[planSessions,raw.mealSetup||{}],
  itinerary:[identity.date,planSessions],setup:[identity.date,identity.venue,planSessions,raw.floorPlanRef||"",raw.seatingPlanRef||"",raw.seating||[],raw.floorFixtures||[],raw.floorAttachments||[]],
  food:[planSessions,raw.clientMenu||{},raw.tasting||{}],drinks:[planSessions,packages?.masterRevision??null,packages?.draftRevision??null,list(packages?.selection?.special)],
  staffing:[planSessions,event.waiterShifts||[],event.barShifts||[]],suppliers:[identity.date,identity.venue,event.drinkSupplier||"",event.drinkOrder||""],instructions:[planSessions]
 };
 // Only extend fingerprints for events with configured bar timings; preserve legacy hashes.
 if(list(event.barSessionTimings).length){deps.drinks.push(event.barSessionTimings);deps.staffing.push(event.barSessionTimings);}
 if(event.operationalTimingVersion===1){const timing={access:event.calc?.accessTime,barOpen:event.calc?.barOpen,barLastOrders:event.calc?.barLastOrders,barClose:event.calc?.barClose,custom:event.customMealTimings||[],meals:list(raw.itinerary).filter(r=>r.timingLink||r.activity==="Supplier access")};for(const id of ["sessions","itinerary","food","drinks","staffing","suppliers"])deps[id].push(timing);}
 return {values,deps};
}
function contentPresent(id,v){
 if(id==="information")return validStr(v.date)&&validStr(v.venue)&&validStr(v.no);
 if(id==="sessions")return v.sessions.length>0&&v.sessions.every(s=>validStr(s.name)&&Number.isFinite(s.pax)&&s.pax>=0);
 if(id==="itinerary"||id==="setup"||id==="suppliers")return v.rows.length>0||validStr(v.notes)||validStr(v.venueNotes)||validStr(v.seatingNotes);
 if(id==="food")return list(v.meals).some(m=>m.dishes.length);
 if(id==="drinks")return v.packages.length>0||validStr(v.notes);
 if(id==="staffing")return v.status==="Confirmed"||v.status==="Not required"||validStr(v.briefing)||validStr(v.notes);
 return validStr(v.notes);
}
function scopedValue(id,v,name){
 if(id==="sessions")return {sessions:v.sessions.filter(s=>s.name===name)};
 if(id==="itinerary"||id==="setup")return {rows:v.rows.filter(r=>name===null?!r.session:r.session===name),...(name===null?pick(v,["notes","venueNotes","seatingNotes"]):{})};
 if(id==="food")return {meals:list(v.meals).filter(m=>m.name===name),legacyCourses:v.legacyCourses.filter(m=>m.session===name)};
 if(id==="drinks")return {packages:v.packages.filter(p=>list(p.sessions).includes(name)).map(p=>({...p,sessions:[name]})),legacyPackages:obj(v.legacyPackages)[name]||{},notes:v.notes};
 return v;
}
export async function sectionModels(event,sheet,draft,releases=[]){
 const raw=sheet?JSON.parse(sheet.payload||"{}"):{}, {values,deps}=views(event,raw,sheet,draft);
 return Promise.all(SECTIONS.map(async s=>{
  const value=values[s.id],hash=await digest([value,deps[s.id]]),release=releases.find(r=>r.section_id===s.id);
  const status=!release?"Pending":release.state==="review"||release.fingerprint!==hash?"Needs review":"Complete";
  const blocked=s.id==="food"&&!value.meals&&value.legacyCourses.some(m=>list(m.dishes).length);
  const names=[...new Set(values.sessions.sessions.map(x=>x.name).filter(Boolean))];
  const sessionScopes=SESSION_SECTIONS.includes(s.id)&&names.length?[...names,...(["itinerary","setup"].includes(s.id)?[null]:[])]:[];
  const units=await Promise.all(sessionScopes.map(async name=>{
   const v=scopedValue(s.id,value,name),key=s.id+":"+(name===null?"general":"meal:"+encodeURIComponent(name)),guest=values.sessions.sessions.find(x=>x.name===name),planGuest=list(event.sessions).find(x=>x.name===name);
   const h=await digest([v,guest||null,planGuest||null,values.information.date,values.information.venue,s.id==="food"?!!value.meals:null]);
   const r=releases.find(r=>r.section_id===key);
   const current=r?r.state==="review"||r.fingerprint!==h?"Needs review":"Complete":sheet&&contentPresent(s.id,v)?"Draft / not released":"Pending";
   return {key,session:name,label:name===null?"General / activity":name,hash:h,status:current,contentPresent:contentPresent(s.id,v),blocked:s.id==="food"&&!list(v.meals).length&&v.legacyCourses.some(m=>list(m.dishes).length),value:v,releasedAt:r?.updated_at||null,reason:r?.reason||""};
  }));
  const aggregate=units.length?units.every(u=>u.status==="Complete")?"Complete":units.some(u=>u.status==="Needs review")?"Needs review":units.some(u=>u.status==="Complete")?"Partially complete":units.some(u=>u.status==="Draft / not released")?"Draft / not released":"Pending":status==="Pending"&&sheet&&contentPresent(s.id,value)?"Draft / not released":status;
  return {...s,hash,status:aggregate,units,contentPresent:contentPresent(s.id,value),blocked,value,releasedAt:release?.updated_at||null,reason:release?.reason||""};
 }));
}
export function completion(models){const complete=models.filter(s=>s.status==="Complete").length,earned=models.reduce((n,s)=>n+(s.units?.length?s.units.filter(u=>u.status==="Complete").length/s.units.length:s.status==="Complete"?1:0),0);return {complete,total:SECTIONS.length,percent:Math.round(100*earned/SECTIONS.length)};}
// Planning readiness is separate from release fingerprints and never authorises service.
export function planningReadiness(models,event,sheet){
 const by=Object.fromEntries(models.map(m=>[m.id,m])),v=id=>by[id]?.value||{};
 const sessions=list(v("sessions").sessions),positive=sessions.filter(s=>s.pax>0);
 const names=positive.map(s=>s.name),foodNames=names.filter(n=>!/^(reception|drinks|bar)$/i.test(n));
 const timed=r=>validStr(r.activity)&&/^([01]\d|2[0-3]):[0-5]\d$/.test(r.start||"");
 const completeSetup=r=>[r.activity,r.layout,r.seating,r.stage,r.equipment,r.notes].some(validStr)||Number(r.tables)>0;
 const setupReady=n=>list(h.rows).some(r=>r.session===n&&completeSetup(r)&&!/^suggested arrangement\s*·\s*verify venue facilities and final client requirements$/i.test(String(r.notes||"").trim())&&validStr(r.hall||positive.find(s=>s.name===n)?.hall)&&!/^unassigned hall$/i.test(r.hall||positive.find(s=>s.name===n)?.hall||""));
 const approvedDrinksNames=new Set(list(v("drinks").packages).flatMap(p=>list(p.sessions)));
 const bookedDrinks=positive.filter(s=>approvedDrinksNames.has(s.name)||s.pack&&s.pack!=="No drinks");
 const state=(id,applicable,complete,started)=>({id,applicable,state:!applicable?"na":complete?"complete":started?"progress":"empty"});
 const i=v("information"),it=v("itinerary"),h=v("setup"),f=v("food"),d=v("drinks"),staff=v("staffing"),sup=v("suppliers"),ins=v("instructions");
 const rows=[
  state("information",true,!!sheet&&validStr(i.date)&&validStr(i.venue)&&validStr(i.title)&&validStr(i.type),!!sheet&&[i.title,i.type,i.contact].some(validStr)),
  state("sessions",true,!!sheet&&names.length>0&&sessions.every(s=>validStr(s.name)&&s.pax>0&&validStr(s.hall)),!!sheet&&sessions.length>0),
  state("itinerary",true,list(it.rows).length>0&&list(it.rows).every(timed)&&names.every(n=>list(it.rows).some(r=>r.session===n&&timed(r))),list(it.rows).length>0||validStr(it.notes)),
  state("setup",names.length>0,names.every(setupReady),list(h.rows).some(completeSetup)||validStr(h.venueNotes)),
  state("food",foodNames.length>0||list(f.legacyCourses).some(m=>list(m.dishes).length>0)||list(f.meals).some(m=>list(m.dishes).length>0),!!f.meals&&!by.food?.blocked&&foodNames.every(n=>list(f.meals).some(m=>m.name===n&&list(m.dishes).length>0))&&list(f.meals).some(m=>list(m.dishes).length>0),!!by.food?.contentPresent||!!by.food?.blocked),
  state("drinks",bookedDrinks.length>0,bookedDrinks.every(s=>list(d.packages).some(p=>list(p.sessions).includes(s.name))),list(d.packages).length>0||validStr(d.notes)),
  state("staffing",names.length>0,["Confirmed","Not required"].includes(staff.status),!!staff.status||validStr(staff.briefing)||validStr(staff.notes)),
  state("suppliers",list(sup.rows).some(r=>validStr(r.supplier))||list(sup.bookings).some(r=>validStr(r.supplier)),list(sup.rows).filter(r=>validStr(r.supplier)).every(r=>["Confirmed","Delivered","Completed","Booked","Cancelled"].includes(r.status))&&list(sup.bookings).filter(r=>validStr(r.supplier)).every(r=>["Confirmed","Delivered","Completed","Booked","Cancelled"].includes(r.status)),list(sup.rows).length>0||validStr(sup.notes)),
  state("instructions",false,false,validStr(ins.notes))
 ];
 // Fractions use saved checklist criteria, not visited slides. Preserve the existing
 // readiness status and release rules. Incomplete sections cannot score 100%.
 const hasMenu=n=>list(f.meals).some(m=>m.name===n&&list(m.dishes).length>0);
 const supplierRows=[...list(sup.rows),...list(sup.bookings)].filter(r=>validStr(r.supplier));
 const criteria={
  information:[!!sheet&&validStr(i.date),!!sheet&&validStr(i.venue),!!sheet&&validStr(i.title),!!sheet&&validStr(i.type)],
  sessions:[!!sheet&&sessions.length>0,...sessions.flatMap(s=>[validStr(s.name),s.pax>0,validStr(s.hall)])],
  itinerary:[list(it.rows).length>0,...list(it.rows).map(timed),...names.map(n=>list(it.rows).some(r=>r.session===n&&timed(r)))],
  setup:names.map(setupReady),
  food:[list(f.meals).some(m=>list(m.dishes).length>0),!by.food?.blocked&&!!f.meals,...foodNames.map(hasMenu)],
  drinks:bookedDrinks.map(s=>list(d.packages).some(p=>list(p.sessions).includes(s.name))),
  staffing:[["Confirmed","Not required"].includes(staff.status)],
  suppliers:supplierRows.map(r=>["Confirmed","Delivered","Completed","Booked","Cancelled"].includes(r.status))
 };
 for(const row of rows){const checks=criteria[row.id]||[];row.checksCompleted=checks.filter(Boolean).length;row.checksTotal=checks.length;row.percent=!row.applicable?null:row.state==="complete"?100:Math.min(99,checks.length?Math.floor(100*row.checksCompleted/checks.length):0);}
 const applicable=rows.filter(r=>r.applicable),complete=applicable.filter(r=>r.state==="complete").length;
 return {sections:rows,complete,total:applicable.length,percent:applicable.length?Math.round(100*complete/applicable.length):0,progressPercent:applicable.length?Math.floor(applicable.reduce((sum,r)=>sum+r.percent,0)/applicable.length):0};
}
export function departmentScope(session,access,kitchen,permitted){
 if(kitchen&&!access.role)return permitted(session,"kitchenDashboard")?["Kitchen"]:[];
 if(session.policyRole==="Bartenders")return permitted(session,"planning")&&access.role==="Planner"?["Bar"]:[];
 if(access.role==="Finance")return permitted(session,"planning")?["Finance"]:[];
 if(["OPM","GM","Planner"].includes(access.role)&&permitted(session,"planning"))return ["Operations","Kitchen","Staffing","Bar","Warehouse","Finance","Venue"];
 return [];
}
export function departmentValue(model,scope){
 const v=model.value;
 if(model.id==="information"&&!scope.includes("Operations"))return pick(v,["date","no","title","venue","type","arrival"]);
 if(model.id==="food")return {meals:v.meals,warning:"Preliminary declarations only. Empty declarations must be verified; no service authorisation."};
 if(model.id==="staffing"&&!scope.includes("Operations"))return pick(v,["status","counts","briefing"]);
 return v;
}
export async function readSectionRows(db,ids){
 const sheets=[],drafts=[],releases=[];
 for(let i=0;i<ids.length;i+=40){
  const chunk=ids.slice(i,i+40),q=chunk.map(()=>"?").join(",");
  const results=await Promise.all([
   db.prepare("SELECT event_id,revision,status,payload,planner_approved_at,client_approved_at FROM ops_event_sheet WHERE event_id IN ("+q+")").bind(...chunk).all(),
   db.prepare("SELECT planning_event_id,status,revision,event_json FROM ms_events WHERE id IN ("+q+")").bind(...chunk.map(id=>"unified-draft:"+id)).all(),
   db.prepare("SELECT event_id,section_id,fingerprint,state,reason,updated_at FROM ops_event_section_release WHERE event_id IN ("+q+")").bind(...chunk).all()
  ]);
  sheets.push(...(results[0].results||[]));drafts.push(...(results[1].results||[]));releases.push(...(results[2].results||[]));
 }
 return {sheets:new Map(sheets.map(s=>[s.event_id,s])),drafts:new Map(drafts.map(s=>[s.planning_event_id,s])),releases};
}
export async function progressForEvent(event,sheet,draft,releases,scope,editor){
 const models=await sectionModels(event,sheet,draft,releases);
 const final=sheet?.status==="Final"&&!!sheet.planner_approved_at&&!!sheet.client_approved_at;
 const sections=models.filter(m=>editor||m.departments.some(d=>scope.includes(d))).map(m=>({id:m.id,label:m.label,status:m.status,departments:m.departments.filter(d=>editor||scope.includes(d)),...(editor?{hash:m.hash,contentPresent:m.contentPresent,blocked:m.blocked,reason:m.reason}:{}),releasedAt:m.releasedAt,...(m.status==="Complete"&&!m.units.length?{value:departmentValue(m,scope),reviewNote:m.reason||""}:{}),units:m.units.map(u=>({key:u.key,session:u.session,label:u.label,status:u.status,releasedAt:u.releasedAt,...(editor?{hash:u.hash,contentPresent:u.contentPresent,blocked:u.blocked,reason:u.reason}:{}),...(u.status==="Complete"?{value:departmentValue({...m,value:u.value},scope),reviewNote:u.reason||""}:{})}))}));
 return {id:event.id,no:event.no||"",title:event.title||"",date:event.date||"",planId:event.planId||"",revision:sheet?.revision||0,final,canEdit:editor,...completion(models),...(editor?{planningReadiness:planningReadiness(models,event,sheet)}:{}),sections};
}
