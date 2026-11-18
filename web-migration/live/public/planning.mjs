import "./planning-engine.mjs";
import "./planning-method.mjs";
import "./planning-import.mjs";

(async function browserApp() {
"use strict";
const E = globalThis.WeeklyPlanning, M=globalThis.WeeklyMethod;
const $ = id => document.getElementById(id);
const html = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
const val = (f, name) => String(f.get(name) ?? "").trim();
const uid = prefix => prefix + (globalThis.crypto?.randomUUID?.() || Date.now().toString(36) + Math.random().toString(36).slice(2));
const button = (text, op, id = "", css = "") => `<button type="button" data-op="${html(op)}" data-id="${html(id)}" class="${html(css)}">${html(text)}</button>`;
const options = (list, selected) => list.map(entry => {
  const [v, name] = Array.isArray(entry) ? entry : [entry, entry];
  return `<option value="${html(v)}"${String(v) === String(selected ?? "") ? " selected" : ""}>${html(name || "Not set")}</option>`;
}).join("");
const field = (name, title, value = "", type = "text", attrs = "") => `<label>${html(title)}<input type="${type}" name="${html(name)}" value="${html(value)}" ${attrs}></label>`;
const select = (name,title,list,selected,attrs="") => `<label>${html(title)}<select name="${html(name)}" ${attrs}>${options(list,selected)}</select></label>`;
const byId = (list,id) => list.find(x => x.id === id);
const lookup = list => list.map(x => [x.id,x.name]);
let state, role, revision, csrf, stable, busy=false, tab = "Plan", attention = false, browse = false;
const href=new URL(location.href);
const labels={OPM:"Operations Manager",GM:"Director",Planner:"Planner"};
async function api(path="/api/planning",input){
  const r=await fetch(path,{credentials:"same-origin",headers:input?{"Content-Type":"application/json","X-CSRF-Token":csrf}:{},...(input?{method:"POST",body:JSON.stringify(input)}:{})});
  const j=await r.json();
  if(!r.ok)throw Error(({LOGIN_REQUIRED:"Sign in to the PO workspace to open planning.",ROLE_FORBIDDEN:"Your account does not have access to this action.",PASSWORD_CHANGE_REQUIRED:"Update your password in the PO workspace first.",PLANNING_REVISION_CONFLICT:"Someone else saved a change to the planning sheet. The latest sheet has been reloaded. Please review it and try again."})[j.error]||j.error||"Unable to connect to planning.");
  return j;
}
function load(j,selected) {
  state=j.state;role=j.role;revision=j.revision;csrf=j.csrf;
  state.selected=state.plans.some(p=>p.id===selected)?selected:state.plans[0].id;
  stable=E.clone(state);
}
try{load(await api(),href.searchParams.get("plan"));if(role==="OPM"&&href.searchParams.get("section")==="venues")tab="Venues";}
catch(e){
  $("role-label").textContent="Planning not available";
  $("screen").innerHTML='<p class="notice warning">'+html(e.message)+'</p><p><a href="/?workspace=planning'+(href.searchParams.get("plan")?"&amp;plan="+encodeURIComponent(href.searchParams.get("plan")):"")+'">Open PO workspace</a></p>' ;return;
}
$("role-label").textContent=labels[role];
let PMode="week",month=(state.plans.find(x=>x.id===state.selected)||state.plans[0]).start.slice(0,7),showCalc=true;
const hour=x=>new Intl.NumberFormat("en-GB",{maximumFractionDigits:2}).format(x);
const allowed = action => E.can(role,action);
const plan = () => byId(state.plans,state.selected) || state.plans[0];
const event = id => byId(state.events,id);
const item = id => byId(E.itemList(state),id);
const nameOf = (list,id) => byId(list,id)?.name || "—";
const flag = (label, op = "", e = "") => op
  ? button(label,op,e,"badge button " + E.taskTone(label))
  : `<span class="badge ${E.taskTone(label)}">${html(label)}</span>`;
const eventLabel = e => `${E.venueFor(state,e)?.name || "Venue not set"} · Event ${e.no}`;
const today = () => new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/London",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
const dateText = (d, withYear = false) => new Intl.DateTimeFormat("en-GB",{weekday:"short", day:"numeric", month:"short", ...(withYear?{year:"numeric"}:{}), timeZone:"UTC"}).format(E.parseDay(d));
const range = p => `${dateText(p.start)} – ${dateText(p.end,true)}`;
const contact = e => (e.dayName ? `${e.dayName}${e.dayPhone?" · "+e.dayPhone:""}` : "Not set");
const labelQty = (n, item) => item.unit === "each" ? String(n) : `${n} ${item.unit}${n===1?"":"s"}`;
const units = item => item.unit === "case" ? `Case of ${item.pack}` : item.unit === "each"?"Each":item.unit;
const fields = content => `<div class="field-grid">${content}</div>`;
const table = (heads, body, cls="") => `<div class="grid"><table class="${cls}"><thead><tr>${heads.map(x=>`<th>${html(x)}</th>`).join("")}</tr></thead><tbody>${body}</tbody></table></div>`;
const empty = (text,cols) => `<tr><td colspan="${cols}" class="empty">${html(text)}</td></tr>`;
const td = (v,cls="") => `<td class="${cls}">${v}</td>`;
function say(message = "") {
  const n = $("notice"); n.textContent = message; n.hidden = !message;
}
function close() { if ($("drawer").open) $("drawer").close(); }
async function store(message = "", finish = true) {
  if(busy)return false;
  busy=true;document.body.setAttribute("aria-busy","true");
  const selected=state.selected;
  const clean={plans:state.plans,events:state.events.map(({po,inputStamp,dispatchFingerprint,packageLabel,...ev})=>ev),stock:state.stock,fields:state.fields,venueProfiles:state.venueProfiles,staffRecords:state.staffRecords,teams:state.teams,suppliers:state.supplierProfiles};
  try{
    load(await api("/api/planning",{revision,state:clean}),selected);
    if(finish)close();render();say(message);return true;
  }catch(e){
    state=E.clone(stable);
    if(e.message.startsWith("Someone else")){try{load(await api(),selected);}catch{}close();}
    render();failure(e.message);return false;
  }finally{busy=false;document.body.removeAttribute("aria-busy");}
}
function show(title, content) {
  $("drawer-title").textContent = title;
  $("drawer-content").innerHTML = content;
  if (!$("drawer").open) $("drawer").showModal();
}
function failure(message) {
  const area = $("form-error");
  if (area) { area.textContent = message; area.hidden = false; } else say(message);
}
function form(title, body, onSubmit, { save = "Save", extra = "" } = {}) {
  show(title, `<form id="active-form">${body}<p id="form-error" class="notice warning" role="alert" hidden></p><div class="actions"><button type="submit" class="primary">${html(save)}</button>${extra}${button("Cancel","close")}</div></form>`);
  $("active-form").addEventListener("submit", e => {
    e.preventDefault();
    if(busy)return;
    try { Promise.resolve(onSubmit(new FormData(e.currentTarget),e.submitter)).catch(e=>failure(e.message)); }
    catch (error) { failure(error.message || "Could not save the change."); }
  });
}
function profileHTML(venue) {
  const p = E.facilityProfile(venue,state.fields), recorded = p.facilities.filter(x => x.status !== "Unknown");
  if (!venue) return "";
  const msg = p.cclgToOrder ? "CCLG to order" : p.hire === "Limited Availability" ? "Check which facilities are available for this event." : "";
  return `<div class="panel"><h3>Venue facilities${p.hire?" · "+html(p.hire):""}</h3>${msg?`<p class="notice warning">${html(msg)}</p>`:""}${recorded.length?`<div class="legend">${recorded.map(x=>`<span class="badge ${x.status==="Provided"?"green":"amber"}">${html(x.name)} · ${html(x.status)}${x.amount!==""?" · "+html(x.amount):""}</span>`).join("")}</div>`:`<p class="muted">No facilities recorded for this venue.</p>`}</div>`;
}
function bookingLabel(e,k) {
  const b=e.bookings[k];
  if (["Order sent","Confirmed","Supplier assigned"].includes(b.status) && b.supplier) return "Supplier assigned";
  return b.userSet||b.status!=="Not required"?b.status:M.bookingDefault(state,e,k);
}
function hasUnitRows(e) {
  if(!allowed("unit:manage"))return e.hasUnit;
  return [...e.extras,...(e.ccgUnit||[])].some(x => x.qty > 0) || E.drinkLines(state,e).some(x => x.toUnit && x.qty > 0);
}
function statusRow(e,p) {
  const staff = E.dueLabel(p,"staffing",e.staffing.status,today());
  const po = e.po?.status || (allowed("po:create")?"Create PO":"Not created");
  const unit=hasUnitRows(e)?E.dueLabel(p,"unit",e.dispatch==="Prepared"?"Not printed":e.dispatch,today()):"Not required";
  const order=e.drinkPackages||e.po?e.drinkOrder||e.po?.orderStatus:"";
  const ordering=order&&order!=="Not required"?E.dueLabel(p,"order",order,today()):"";
  return { staff, po, unit, ordering, bookings: E.BOOKING_TYPES.map(k=>bookingLabel(e,k)) };
}
function editPlan(existing) {
  if (!allowed("plan:manage")) return;
  const p = existing || { mode: "Custom dates", start:E.addDays(plan().end,1), end:E.addDays(plan().end,7) };
  form(existing?"Change planning period":"New planning period",fields(select("mode","Range type",["Mon–Sun","Wed–Tue","Fri–next Mon","Custom dates"],p.mode)+field("start","Start date",p.start,"date","required")+field("end","End date · used for Custom dates",p.end,"date","required"))+
  "<p class=\"muted\">Changing a date range never changes an event date or moves its PO. Move events separately when needed.</p>", f=>{
    const mode=val(f,"mode"),start=val(f,"start"),end=val(f,"end");
    const effective=mode==="Custom dates"?{start,end}:E.periodRange(mode,start);
    if(!E.periodLength(effective.start,effective.end)) throw Error("Enter valid dates with the end on or after the start.");
    const x={id:p.id||uid("plan-"),mode,...effective};
    if(existing)Object.assign(p,x);else state.plans.push(x);
    state.selected=x.id;store("Planning period saved.");
  });
  const current=$("active-form");
  const update=()=>{
    const mode=current.elements.mode.value,start=current.elements.start.value;
    current.elements.end.readOnly=mode!=="Custom dates";
    if(mode!=="Custom dates"&&E.parseDay(start))current.elements.end.value=E.periodRange(mode,start).end;
  };
  current.elements.mode.addEventListener("change",update);current.elements.start.addEventListener("change",update);update();
}
function sessionRow(s={name:"",pax:0,hall:"",pack:"Full"}) {
  return `<div class="panel entry"><div class="field-grid">${field("sessionName","Session",s.name,"text",'list="session-options" placeholder="e.g. Dinner" maxlength="36" required')}
  ${field("sessionPax","Guests",s.pax,"number",'min="0" max="100000" step="1" required')}${field("sessionHall","Hall override",s.hall,"text",'list="hall-options" maxlength="65"')}
  ${""}</div>${button("Remove session","remove-entry","","quiet danger")}</div>`;
}
function extraRow(e={itemId:"",qty:1,hall:""}) {
  return `<div class="panel entry">${fields(select("extraItem","Accessory",lookup(E.itemList(state).filter(x=>x.category===E.ACCESSORIES)),e.itemId)+field("extraQty","Quantity",e.qty,"number",'min="1" step="1" required')+field("extraHall","Hall",e.hall,"text",'list="hall-options" maxlength="65"'))}${button("Remove item","remove-entry","","quiet danger")}</div>`;
}
function eventDetails(e) {
  const venue=E.venueFor(state,e);
  show(eventLabel(e),`<p>${html(dateText(e.date,true))} · ${html(e.title||"")}</p><p><strong>Planner</strong> ${html(nameOf(state.people,e.plannerId))}<br><strong>Contact on the day</strong> ${html(contact(e))}</p>
  <h3>Sessions</h3>${table(["Session","Guests","Hall"],e.sessions.map(s=>`<tr>${td(html(s.name))}${td(s.pax)}${td(html(s.hall||e.hall||"—"))}</tr>`).join("")||empty("No sessions added.",3))}${profileHTML(venue)}
  <h3>Unit extras</h3>${e.extras.map(x=>`<p>${html(item(x.itemId)?.name)} · ${x.qty}${x.hall?" · "+html(x.hall):""}</p>`).join("")||"<p>No extras.</p>"}
  <div class="actions">${allowed("plan:edit")?button("Edit event","edit-event",e.id,"primary"):""}${allowed("plan:manage")?button("Move to another plan","move",e.id)+button("Remove event","remove",e.id,"danger"):""}</div>`);
}
function editEvent(existing) {
  if (!allowed("plan:edit")) return;
  const x=existing || E.blankEvent(uid("event-"),plan().id,PMode==="month"?month+"-01":plan().start);
  const people=[["","Not set"],...lookup(state.people)];
  const venueOptions=[["","Choose venue"],...lookup(state.venues)];
  const body=fields((existing?"":select("event-plan","Assign new event to plan",state.plans.map(p=>[p.id,range(p)]),x.planId))+field("no","Manual event number · blank uses automatic",x.manualNo?x.no:"","text",'maxlength="48"')+field("date","Event date",x.date,"date","required")+
   field("title","Event name",x.title,"text",'maxlength="100"')+select("venue","Venue",venueOptions,x.venueId,"required")+
   select("planner","Planner",people,x.plannerId)+field("hall","Default hall",x.hall,"text",'list="hall-options" maxlength="65"')+
   select("dayContact","Contact on the day · choose planner",people,x.dayContactId)+field("dayName","Day contact name",x.dayName,"text",'maxlength="80"')+
   field("dayPhone","Day contact phone",x.dayPhone,"tel",'maxlength="35"'))+
   '<datalist id="hall-options"></datalist><datalist id="session-options"><option>Breakfast</option><option>Lunch</option><option>Reception</option><option>Dinner</option><option>Hi Tea</option><option>Late Night Snack</option></datalist>'+
   `<div id="event-venue-details"></div><h3>Meals and sessions</h3><div id="session-entries">${(x.sessions.length?x.sessions:[{name:"Dinner",pax:0,hall:"",pack:"Full"}]).map(sessionRow).join("")}</div>${button("+ Add session","add-session")}${allowed("unit:manage")?`<h3>Items to send from the unit</h3><div id="extra-entries">${x.extras.map(extraRow).join("")}</div>${button("+ Add accessory","add-extra")}`:""}`;
  form(existing?"Edit event":"Add event",body,f=>{
    const no=val(f,"no"),date=val(f,"date"),venueId=val(f,"venue");
    if(!E.parseDay(date)||!byId(state.venues,venueId)) throw Error("Enter an event date and venue.");
    if(no&&state.events.some(e=>e.id!==x.id&&e.date===date&&e.manualNo&&e.no.toLowerCase()===no.toLowerCase())) throw Error("That event number already exists for this date.");
    const read=(key,i)=>String(f.getAll(key)[i]??"").trim();
    const sessions=f.getAll("sessionName").map((n,i)=>({name:["Breakfast","Lunch","Reception","Dinner","Hi Tea","Late Night Snack"].find(x=>M.norm(x)===M.norm(n))||String(n).trim(),pax:E.quantity(read("sessionPax",i)),hall:read("sessionHall",i),pack:x.sessions.find(s=>M.norm(s.name)===M.norm(n))?.pack||"No drinks"}));
    if(sessions.some(s=>!s.name||!E.PACKAGES.includes(s.pack)))throw Error("Complete each session or remove the unused row.");
    const extras=f.getAll("extraItem").map((id,i)=>({itemId:String(id),qty:E.quantity(read("extraQty",i)),hall:read("extraHall",i)}));
    const poChanged=JSON.stringify([x.date,x.venueId,x.hall,x.no,x.sessions,x.dayName,x.dayPhone])!==JSON.stringify([date,venueId,val(f,"hall"),no||x.no,sessions,val(f,"dayName"),val(f,"dayPhone")]);
    const extraChanged=JSON.stringify(x.extras)!==JSON.stringify(extras);
    Object.assign(x,{no:no||x.no,manualNo:!!no,date,venueId,title:val(f,"title"),plannerId:val(f,"planner"),hall:val(f,"hall"),dayContactId:val(f,"dayContact"),
      dayName:val(f,"dayName"),dayPhone:val(f,"dayPhone"),sessions,extras});
    if(!existing){x.planId=val(f,"event-plan");state.events.push(x);}else if(poChanged||extraChanged)E.markChange(x,poChanged);
    M.autoNumbers(state);
    const assigned=byId(state.plans,x.planId);
    store("Event saved."+(!E.contains(assigned,date)?" Its date falls outside the assigned plan’s date range.":""));
  });
  const current=$("active-form");
  const update=()=>{
    const venue=byId(state.venues,current.elements.venue.value);
    $("hall-options").innerHTML=(venue?.halls||[]).map(h=>`<option value="${html(h)}"></option>`).join("");
    $("event-venue-details").innerHTML=profileHTML(venue);
  };
  const fill=()=>{const p=byId(state.people,current.elements.dayContact.value);if(p){current.elements.dayName.value=p.name; current.elements.dayPhone.value=p.phone;}};
  current.elements.venue.addEventListener("change",update);
  current.elements.dayContact.addEventListener("change",fill);
  current.elements.planner.addEventListener("change",()=>{if(!current.elements.dayName.value){current.elements.dayContact.value=current.elements.planner.value;fill();}});
  update();
}
function move(e) {
  if(!allowed("plan:manage"))return;
  if(state.plans.length<2){say("Create another plan before moving an event.");return;}
  form("Move "+eventLabel(e),fields(select("plan","Planning period",state.plans.map(p=>[p.id,range(p)]),e.planId))+
    "<p>The event date and linked drafts stay the same. Stock totals move with the event. Printed unit sheets may need reprinting.</p>",
    f=>{E.moveEvent(state,e.id,val(f,"plan"));store("Event moved without changing its event date.");},{save:"Move event"});
}
function staffing(e) {
  const s=e.staffing, writable=allowed("plan:edit"), have=k=>s.counts[k]>0||s.assignments?.[k];
  const detail=E.STAFF.filter(have);
  if(!writable){
    show("Staffing · "+eventLabel(e),`<p>${flag(s.status)} · ${html(nameOf(state.teams,s.teamId))}</p>`+
      table(["Role","Required","Assigned"],detail.map(k=>`<tr>${td(html(k))}${td(s.counts[k]||0,"num")}${td(html(nameOf(state.staffRecords,s.assignments?.[k])))}</tr>`).join("")||empty("No staffing roles recorded for this event.",3)));
    return;
  }
  const rows=roles=>roles.map(k=>{
    const i=E.STAFF.indexOf(k),eligible=state.staffRecords.filter(r=>M.roleFits(k,r.role));
    const values=[["","Unassigned"],...eligible.map(r=>[r.id,`${r.name} · ${r.agency}`])];
    return `<tr>${td(html(k))}${td(`<input aria-label="${html(k)} required" type="number" name="staff${i}" min="0" max="1000" step="1" value="${s.counts[k]||0}">`,"num compact")}
       ${td(`<select name="assignment${i}" aria-label="${html(k)} assigned">${options(values,s.assignments?.[k])}</select>`,"compact")}</tr>`;
  }).join("");
  const title="Staffing · "+eventLabel(e),remaining=E.STAFF.filter(k=>!have(k));
  form(title,fields(select("team","Team",[["","Choose team"],...lookup(state.teams)],s.teamId)+select("manager","Floor manager",[["","Choose manager"],...lookup(state.managers)],s.managerId)+
    select("status","Staffing status",E.STAFF_STATES,s.status))+
    (detail.length?table(["Role","Required","Assignment"],rows(detail)):"<p>No roles allocated yet.</p>")+
    (remaining.length?`<details><summary>Add a staffing role</summary>${table(["Role","Required","Assignment"],rows(remaining))}</details>`:"")+
    '<p class="muted">Agency pools, roles and rates are managed in Staffing Record.</p>',f=>{
      s.teamId=val(f,"team");s.managerId=val(f,"manager");s.status=val(f,"status");
      s.counts=Object.fromEntries(E.STAFF.map((k,i)=>[k,E.quantity(val(f,"staff"+i))]));
      s.assignments=Object.fromEntries(E.STAFF.map((k,i)=>[k,val(f,"assignment"+i)]).filter(([,v])=>v));
      store("Staffing updated.");
    },{save:"Save staffing"});
  const active=$("active-form");
  const restrict=()=>{const t=byId(state.teams,active.elements.team.value),chosen=active.elements.manager.value;
    active.elements.manager.innerHTML=options([["","Choose manager"],...lookup(state.managers.filter(m=>!t||t.managers.includes(m.id)))],chosen);};
  active.elements.team.addEventListener("change",restrict);restrict();
}
function po(e,{applyLatest=false}={}){
  if(!allowed("po:view"))return;
  if(e.po?.status==="Deleted"){say("This linked PO was deleted. Restore it in Stored POs before reopening it.");return;}
  const query=new URLSearchParams({planningEvent:e.id});
  if(applyLatest)query.set("planningMode","apply");
  location.href="/?"+query.toString();
}
function stockView() {
  const p=plan(), rows=E.weeklyAllocation(state,p), matches=E.stockMatch(state,p);
  return `<div class="bar"><h1>Stock and order requirements</h1><div class="tools"><strong>${html(range(p))}</strong>${button("Print order-to-Unit shortages","print-shortages")}</div></div>
  <p class="notice">${matches.length?`Best single-event stock match · <strong>${html(eventLabel(matches[0].event))} · ${Math.round(matches[0].score*100)}%</strong> average coverage across counted drink lines before allocation. Use the linked PO to move the whole order, or selected items or categories, to Unit.`:"Save event POs and enter all relevant warehouse counts to compare stock matches."}</p>
  ${table(["Item","Week required","Warehouse count","From stock","Order to unit / shortage","Direct to venues"],rows.map(r=>`<tr>${td(`<b>${html(r.item.name)}</b><span class="sub">${html(units(r.item))}</span>`)}${td(r.required,"num")}${td(`<input data-stock="${html(r.item.id)}" type="number" min="0" step="1" value="${r.stock??""}" placeholder="Not counted" aria-label="${html(r.item.name)} stock">`,"compact")}${td(r.picked,"num")}${td(r.unit&&r.stock===null?"Count stock":r.topup,"num")}${td(r.direct,"num")}</tr>`).join("")||empty("No required products in this plan.",6),"wide")}
  <p class="muted">Stock is assigned once, in event-date order. Totals use saved Drinks POs and unit extras. Events without a saved Drinks PO are not included. Stock is counted in the displayed packs or units. A blank count is not zero.</p>`;
}
function matrix(es,rows,showTotal=true) {
  const body=[];
  for(const group of E.CATEGORIES){
    const included=rows.filter(r=>r.item.category===group&&es.some(e=>r.by[e.id]));
    if(!included.length)continue;
    body.push(`<tr class="section"><td colspan="${es.length+(showTotal?2:1)}">${html(group)}</td></tr>`);
    for(const r of included){
      const cells=es.map(e=>{
        const q=r.by[e.id];if(!q)return td("—","num");
        const stock=q.topup===null?"Stock not counted":q.topup>0?labelQty(q.topup,r.item)+" still due in":"";
        return td(`<b>${html(labelQty(q.qty,r.item))}</b>${q.halls.map(x=>`<span class="sub">${html(x.hall+" · "+x.qty)}</span>`).join("")}${stock?`<span class="sub">${html(stock)}</span>`:""}`,"num");
      });
      body.push(`<tr>${td(`<b>${html(r.item.name)}</b><span class="sub">${html(units(r.item))}</span>`)}${cells.join("")}${showTotal?td(html(labelQty(es.reduce((s,e)=>s+(r.by[e.id]?.qty||0),0),r.item)),"num"):""}</tr>`);
    }
  }
  return table(["Item",...es.map(e=>`${eventLabel(e)} · ${dateText(e.date)}`),...(showTotal?["Total to load"]:[])],body.join("")||empty("Nothing is ready to leave the unit.",es.length+(showTotal?2:1)),"matrix");
}
const dispatchRows = (p=plan()) => E.weeklyAllocation(state,p,{readyOnly:true}).filter(r=>r.unit);
function dispatchView() {
  const p=plan(),rows=dispatchRows(p),es=E.eventList(state,p).filter(e=>rows.some(r=>r.by[e.id]));
  return `<div class="bar"><div><h1>Blue Zone Dispatch</h1><strong>${html(range(p))}</strong></div><div class="tools">${button("Prepare unit sheets","prepare","","primary")}${button("Print weekly matrix","print-matrix")}${button("Print all event sheets","print-all")}</div></div>
   <p class="notice">Ready Drinks PO unit lines, CCLG unit items and recorded extras. Supplier-assigned CCLG suppresses cocktail and mocktail glassware sourced from Drinks PO.</p>
   ${matrix(es,rows)}
   ${es.map(e=>`<div class="bar panel"><div>${html(eventLabel(e))} · ${flag(e.dispatch)}</div><div class="tools">${button("Open event sheet","event-dispatch",e.id)}${button("Mark printed","printed",e.id)}</div></div>`).join("")}`;
}
function print(kind,e) {
  if(!allowed("unit:manage"))return;
  const p=e?byId(state.plans,e.planId):plan();if(!p)return;
  const rows=dispatchRows(p), selected=E.eventList(state,p).filter(x=>rows.some(r=>r.by[x.id])&&(!e||x.id===e.id));
  if(!selected.length){say("There are no Blue Zone items to print for this selection.");return;}
  if(selected.some(x=>!["Prepared","Printed"].includes(x.dispatch))){say("Prepare the affected Unit sheets before printing. Review any stock still due in.");return;}
  const title=tag=>`<h2>${html(tag)}</h2><p>Ragasaan Operations · ${html(range(p))}</p>`;
  const chunks=[];
  for(let i=0;i<selected.length;i+=5)chunks.push(selected.slice(i,i+5));
  $("print-area").innerHTML=kind==="matrix"?chunks.map((g,i)=>`<section class="print-page">${title("Blue Zone weekly packing matrix"+(chunks.length>1?" · "+(i+1)+"/"+chunks.length:""))}${matrix(g,rows)}</section>`).join(""):selected.map(x=>`<section class="print-page">${title("Blue Zone · "+eventLabel(x))}${matrix([x],rows,false)}</section>`).join("");
  window.print();
}
function venueView() {
  return `<div class="bar"><h1>Venue profiles</h1><div class="tools">${button("+ Add facility field","new-facility")}</div></div><p class="notice">Linked to the existing PO venue records. Create or rename a venue from the PO Admin Settings.</p>`+
    state.venues.map(v=>`<section class="panel"><div class="bar"><h3>${html(v.name)}</h3>${button("Edit facilities","edit-venue",v.id)}</div><p class="muted">Halls · ${html(v.halls.join(", ")||"None recorded")}</p>${profileHTML(v)}</section>`).join("");
}
function editVenue(v) {
  if(!v||!allowed("venue:manage"))return;
  form("Edit facilities · "+v.name,fields(select("hire","Hire type",E.HIRE,v.hire)+select("band","Staffing tier",["","Regular","Premium"],v.band)+field("halls","Halls · separate by commas",v.halls.join(", "),"text",'maxlength="200"'))+
    table(["Facility","Availability","Quantity"],state.fields.map((key,i)=>{const value=v.facilities[key]||{};return `<tr>${td(html(key))}
       ${td(`<select name="facility${i}" aria-label="${html(key)} availability">${options(E.FACILITY_STATES,value.status||"Unknown")}</select>`,"compact")}
       ${td(`<input type="number" name="amount${i}" aria-label="${html(key)} quantity" min="0" step="1" value="${value.amount??""}">`,"compact")}</tr>`;}).join("")),f=>{
    state.venueProfiles[v.id]={hire:val(f,"hire"),band:val(f,"band"),halls:val(f,"halls").split(",").map(s=>s.trim()).filter(Boolean),
     facilities:Object.fromEntries(state.fields.map((k,i)=>[k,{status:val(f,"facility"+i),amount:val(f,"amount"+i)===""?"":E.quantity(val(f,"amount"+i))}]))};
    store("Venue profile saved.");
  });
}
function share(){
  const url=new URL("/planning.html",location.origin);url.searchParams.set("plan",plan().id);
  show("Share this planning period",`<p><strong>${html(range(plan()))}</strong></p>${fields(field("share-url","Copy this link",url.href,"url","readonly"))}<p>Recipients sign in with their own accounts. This link does not give anyone additional access.</p>`);
  $("drawer-content").querySelector("input").select();
}
function planViewV2() {
  const p=plan(), active=PMode==="month"?{...p,start:month+"-01",end:E.addDays(new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5,7)),1)).toISOString().slice(0,10),-1)}:p;
  const es=E.eventList(state,active,browse||PMode==="month").filter(e=>{
    const s=statusRow(e,p),found=[s.staff,s.po,s.unit,s.ordering,...s.bookings].filter(Boolean);
    return !attention||found.some(x=>!["Confirmed","Ready","Issued","Printed","Supplier assigned","Not required"].includes(x));
  });
  return `<div class="bar"><h1>${PMode==="month"?"Monthly":"Weekly"} Planning Sheet</h1><div class="tools">
    <select id="plan-mode" aria-label="Planning view">${options([["week","Weekly"],["month","Monthly"]],PMode)}</select>
    ${PMode==="month"?`<label>Month <input type="month" id="active-month" value="${html(month)}"></label>`:`<select id="active-plan" aria-label="Planning period">${options(state.plans.map(x=>[x.id,range(x)]),p.id)}</select><span class="badge grey">${html(p.mode)}</span>`}
    ${allowed("plan:manage")?button("Change dates","edit-plan")+button("New plan","new-plan")+button("Share week","share")+button("Review booking upload","import"):""}
    ${allowed("plan:edit")?button("+ Add event","add-event","","primary"):""}
  </div></div>
  <div class="milestones"><strong>Fri · Staffing</strong><strong>Mon · Drinks</strong><strong>Tue · Unit list</strong>
   <label><input id="show-calc" type="checkbox" ${showCalc?"checked":""}> Staff calculation</label>
   ${PMode==="week"?`<label><input id="browse-days" type="checkbox" ${browse?"checked":""}> Browse by event date</label>`:""}
   <label><input id="attention" type="checkbox" ${attention?"checked":""}> Needs attention</label></div>
  ${PMode==="month"||browse?`<p class="notice">Date view only. Viewing these events together does not move their stock or purchase orders.</p>`:""}
  ${table(["Date / day","Event No","Venue","Planner","Pax by session","Staffing",...(showCalc?["Staff calc"]:[]),"Given Hrs","Drinks Pkg","CCLG PO","From Unit","Linen","Ice"],es.map(e=>{
    const s=statusRow(e,p),v=E.venueFor(state,e),other=e.planId!==p.id;
    const result=M.staffCalc(state,e),calcLabel=result.rows.length?(result.incomplete?"Needs input":hour(result.total/60)+" staff hrs"):"Set inputs";
    const actual=e.calc?.givenHours;
    return `<tr>${td(html(dateText(e.date))+(other?'<span class="sub">Other plan</span>':""))}
      ${td(button(e.no,"event",e.id,"row-title"))}${td(button(v?.name||"Not set","event",e.id,"row-title")+(v?.hire?`<span class="sub">${html(v.hire)}</span>`:""))}
      ${td(html(nameOf(state.people,e.plannerId)))}${td(e.sessions.map(x=>`<div class="pax">${html(x.name)} <b>${x.pax}</b></div>`).join("")||"—")}
      ${td(flag(s.staff,"staffing",e.id))}
      ${showCalc?td(flag(calcLabel,"staff-calc",e.id)):""}${td(button(actual==null||actual===""?"—":hour(actual)+" hrs","staff-calc",e.id,"quiet"))}
      ${td(flag(s.po,"drinks-package",e.id)+(e.drinkPackages?`<span class="sub">${html(e.packageLabel)}</span>`:"")+(e.drinkSupplier?`<span class="sub">${html(e.drinkSupplier)}</span>`:"")+(s.ordering?`<span class="sub">${flag(s.ordering)}</span>`:""))}
      ${td(flag(s.bookings[0],"booking",e.id+"|CCG"))}${td(flag(s.unit,"event-dispatch",e.id))}
      ${td(flag(s.bookings[1],"booking",e.id+"|Linen"))}${td(flag(s.bookings[2],"booking",e.id+"|Ice"))}</tr>`;
  }).join("")||empty("No events match this view.",showCalc?13:12),"weekly")}
  <div class="legend" aria-label="Status key">${["Overdue","Needs review","Awaiting confirmation","Confirmed","Not required"].map(x=>flag(x)).join("")}</div>`;
}
function bookingV2(e,k) {
  const b=e.bookings[k];if(!b)return;
  const type=M.supplierType(k), title=`${k==="CCG"?"CCLG PO":k} · ${eventLabel(e)}`, profile=profileHTML(E.venueFor(state,e));
  const explicit=b.userSet||b.status!=="Not required",current=explicit?b.status:M.bookingDefault(state,e,k);
  const note=k==="Linen"?"Linen is tracked separately, including extra theme linen at Full Hire venues.":k==="Ice"?"Venue availability suggests the starting status. Confirm the requirement for this event.":"Use the venue profile to check what the venue supplies. Warehouse CCLG lines feed From Unit.";
  const choices=[["","No supplier"],...M.contactsFor(state,type).map(x=>[x.name,x.name])];
  if(b.supplier&&!choices.some(x=>x[0]===b.supplier))choices.push([b.supplier,b.supplier+" (saved)"]);
  if(!allowed("plan:edit")){show(title,`<p>${flag(bookingLabel(e,k))} · ${html(b.supplier||"No supplier assigned")}</p>${profile}<p>${html(note)}</p>`);return;}
  const unitBody=k==="CCG"&&allowed("unit:manage")?`<h3>CCLG items to send from Unit</h3><div id="ccg-entries">${(e.ccgUnit||[]).map(extraRow).join("")}</div>${button("+ Add Unit item","add-ccg-unit")}`:"";
  form(title,fields(select("status","Booking status",E.BOOKING_STATES,current)+select("supplier","Supplier · "+type,choices,b.supplier))+
    profile+`<p class="muted">${html(note)}</p>`+unitBody,f=>{
      const status=val(f,"status"),supplier=val(f,"supplier");
      if(["Supplier assigned","Order sent","Confirmed"].includes(status)&&!supplier)throw Error("Choose a supplier before marking it assigned, sent or confirmed.");
      Object.assign(b,{status,supplier:status==="Not required"?"":supplier,userSet:true});
      if(k==="CCG")e.ccgUnit=f.getAll("extraItem").map((id,i)=>({itemId:String(id),qty:E.quantity(f.getAll("extraQty")[i]),hall:String(f.getAll("extraHall")[i]||"").trim()}));
      E.markChange(e,false);store(`${k==="CCG"?"CCLG":k} booking saved.`);
    });
}
function staffCalcPanel(e){
  const c=e.calc||{},res=M.staffCalc(state,e),p=E.venueFor(state,e);
  const check=(key,label,active)=>`<label><input type="checkbox" name="${key}" ${active?"checked":""}> ${html(label)}</label>`;
  const rows=table(["Work","Required","Formula hrs"],res.rows.map(x=>`<tr>${td(`${html(x.name)}<span class="sub">${html(x.formula)}</span>`)}${td(x.staff,"num")}${td(x.minutes===null?"Input needed":hour(x.minutes/60),"num")}</tr>`).join("")||empty("Enter service inputs to run the calculation.",3));
  const result=`<div class="panel"><strong>Venue tier</strong> ${html(p?.band||"Not set")} · <strong>Tables</strong> ${res.tables} · <strong>Formula labour hours</strong> ${res.incomplete?"Inputs missing":hour(res.total/60)}
   ${res.given!==null?`<br><strong>Given hours</strong> ${hour(res.given)}${res.delta!==null?` · Difference (given − formula) ${hour(res.delta)}`:""}`:""}</div>${rows}
   ${res.missing.map(x=>`<p class="notice warning">${html(x)}</p>`).join("")}`;
  if(!allowed("plan:edit")){show("Staff calc · "+eventLabel(e),result);return;}
  form("Staff calc · "+eventLabel(e),result+
    `<div class="checks">${check("tableService","Table service",c.tableService)}${check("lunchBuffet","Lunch buffet",c.lunchBuffet!==false)}${check("bar","Bar required",c.bar)}${check("lunchSoft","Early soft-drink service for lunch",c.lunchSoft)}</div>`+
    fields(select("guestsPerTable","Guests per table",[12,10],c.guestsPerTable||12)+field("tables","Actual tables · optional",c.tables??"","number",'min="1" step="1"')+
    field("barPax","Bar guests · blank uses peak session",c.barPax??"","number",'min="0" step="1"')+field("givenHours","Given Hrs · total labour",c.givenHours??"","number",'min="0" step=".01"')+
    field("arrival","Guest arrival",c.arrival||"","time")+field("carriages","Carriages / finish",c.carriages||"","time")+field("lunchStart","Lunch starts",c.lunchStart||"","time")+
    field("breakfastMinutes","Breakfast minutes per waiter",c.breakfastMinutes||120,"number",'min="1" max="150" step="1" required'))+
    '<p class="muted">Breakfast defaults to 120 minutes. The source wording can also be read as 150 minutes, so change this value if your team uses that limit. Totals are labour hours, not elapsed event hours.</p>',f=>{
      e.calc={...Object.fromEntries(["tableService","lunchBuffet","bar","lunchSoft"].map(k=>[k,f.has(k)])),...Object.fromEntries(["guestsPerTable","tables","givenHours","barPax","arrival","carriages","lunchStart","breakfastMinutes"].map(k=>[k,val(f,k)]))};
      store("Staffing calculation updated.").then(ok=>{if(ok)staffCalcPanel(event(e.id));});
    },{save:"Calculate and save"});
}
function drinkPackages(e) {
  const p=e.drinkPackages||{}, slots=[...new Set(["Breakfast + Lunch",...e.sessions.map(x=>x.name).filter(n=>["Reception","Dinner"].includes(n))])];
  const title="Drinks Pkg · "+eventLabel(e), levels=["No drinks","Soft Drink Package","Table Drink Package"];
  const selected=k=>p[k]||{base:"No drinks",alcohol:false};
  const text=`<p>${flag(e.po?.status||"Not created")} · <strong>Supplier</strong> ${html(e.drinkSupplier||"Not assigned")}</p>${profileHTML(E.venueFor(state,e))}`;
  if(!allowed("po:edit")){
    show(title,text+table(["Session","Package","Alcohol"],slots.map(k=>`<tr>${td(html(k))}${td(html(selected(k).base))}${td(selected(k).alcohol?"Yes":"No")}</tr>`).join("")));
    return;
  }
  const deleted=e.po?.status==="Deleted";
  const actions=deleted?'<p class="notice warning">Restore the linked draft in Stored POs before reopening it.</p>':e.po?`<div class="actions">${button("Open saved PO as-is","po",e.id)}${e.po.status==="Draft"?button("Confirm current PO for Unit","unit-confirm",e.id):""}</div>`:"";
  form(title,text+actions+
    table(["Session","Drinks package","Alcohol Package"],slots.map((k,i)=>`<tr>${td(html(k))}${td(k==="Reception"?"Choose recipes in Build PO":`<select name="pkg${i}" aria-label="${html(k)} drinks">${options(levels,selected(k).base)}</select>`)}
     ${td(`<input name="alc${i}" aria-label="${html(k)} alcohol" type="checkbox" ${selected(k).alcohol?"checked":""}>`)}</tr>`).join(""))+
    fields(select("supplier","Drinks supplier",[["","Unassigned"],...M.contactsFor(state,"DRINKS").map(x=>[x.name,x.name])],e.drinkSupplier)+
      select("order","Order status",E.ORDER_STATES,e.drinkOrder||"To order"))+
    '<p class="muted">Choose the packages, then save and open Build PO with the event details and selections filled in. Breakfast and Lunch share a package. Choose individual drinks and service options in Build PO. Opening the builder does not save or send a PO. Supplier and order status are planning records only.</p>',async(f,submitter)=>{
      const order=val(f,"order"),supplier=val(f,"supplier");
      if(["Order sent","Confirmed"].includes(order)&&!supplier)throw Error("Choose a drinks supplier before marking the order sent or confirmed.");
      e.drinkPackages=Object.fromEntries(slots.map((k,i)=>[k,{base:k==="Reception"?"No drinks":val(f,"pkg"+i),alcohol:f.has("alc"+i)}]));
      e.drinkSupplier=supplier;e.drinkOrder=order;
      const saved=await store("Packages saved.");
      if(saved&&!deleted&&submitter?.dataset.saveOnly!=="1")po(event(e.id),{applyLatest:true});
    },{save:deleted?"Save packages":"Save packages & open Build PO",extra:deleted?"":'<button type="submit" data-save-only="1">Save packages only</button>'});
}
function importPanel(){
  if(!allowed("plan:manage"))return;
  show("Import bookings · Review first",`<p>Choose an Excel booking export. The recognised event fields are <strong>Event Date, Venue, HEADS LUNCH and HEADS DINNER</strong>. Event Reference, Hall, Planner/Sold By and Client Name are optional.</p>
    <div class="panel">${field("booking-file","Booking workbook or CSV","","file",'id="booking-file" accept=".xlsx,.csv,.tsv"')}<div id="workbook-tabs"></div><div id="import-preview"></div></div>
    <p class="muted">This reads the file in your browser. No CaterSOFT credentials or live access are required.</p>`);
  $("booking-file").addEventListener("change",async ev=>{
    const f=ev.target.files[0];if(!f)return;
    const spot=$("import-preview");spot.textContent="Reading booking rows…";
    try{
      const sheets=await globalThis.WeeklyImport.load(f);
      if(!spot.isConnected)return;
      const ready=sheets.map((sheet,i)=>{try{return {i,sheet,rows:M.importRows(state,sheet)};}catch{return null;}}).filter(Boolean);
      if(!ready.length)throw Error("No worksheet has recognised Event Date, Venue and HEADS LUNCH or HEADS DINNER headers.");
      $("workbook-tabs").innerHTML=select("worksheet","Worksheet",ready.map(x=>[x.i,x.sheet.name]),ready[0].i);
      $("workbook-tabs").querySelector("select").addEventListener("change",ev=>renderImport(ready.find(x=>String(x.i)===ev.target.value).rows));
      renderImport(ready[0].rows);
    }catch(err){if(spot.isConnected)spot.textContent=err.message;}
  });
}
function renderImport(rows){
  const node=$("import-preview");
  if(!rows.length){node.textContent="The worksheet contains no event rows.";return;}
  if(rows.length>300){node.textContent="Select a smaller export (300 event rows maximum per review).";return;}
  node.innerHTML=`<form id="import-form"><p class="notice">${rows.length} rows to review. Every row starts at <strong>Skip</strong>. No bookings change until you apply the rows you approve.</p>
   ${select("import-plan","Plan for new events",state.plans.map(p=>[p.id,range(p)]),plan().id)}
   ${rows.map((r,i)=>`<section class="panel import-row" data-import-row="${i}"><h3>Row ${r.row} · ${html(r.ref||r.venueText||"Booking")}</h3>
    ${r.notices.length?`<p class="notice warning">${html(r.notices.join(" · "))}</p>`:""}
    ${r.venueSuggestions.length?`<p class="muted">Venue suggestions: ${html(r.venueSuggestions.join(", "))}</p>`:""}
    ${r.plannerText?`<p class="muted">Original planner: ${html(r.plannerText)}${r.plannerSuggestions.length?" · Suggested: "+html(r.plannerSuggestions.join(", ")):""}</p>`:""}
    ${fields(field("source-venue","Source venue",r.venueText)+
     select("venue","Match venue",[["","Choose"],...lookup(state.venues)],r.venueId)+
     field("date","Event date · original "+r.dateRaw,r.date,"date")+field("hall","Hall",r.hall)+
     select("planner","Planner",[["","Unassigned"],...lookup(state.people)],r.plannerId)+
     field("title","Client / event name",r.title)+Object.entries(r.counts).map(([k,v])=>field(k,k+" guests",v===null?"":v)).join("")+
     select("action","Decision",[["skip","Skip"],["add","Add confirmed event"],["merge","Merge into existing event"]],"skip"))}
    <p class="import-candidates muted"></p><label class="form-field">Existing event to merge<select name="target"></select></label>
    <label><input type="checkbox" name="separate"> I confirmed this is a separate booking if a match appears</label></section>`).join("")}
   <p id="import-error" class="notice warning" role="alert" hidden></p><div class="actions"><button type="submit" class="primary">Apply approved rows</button>${button("Cancel","close")}</div></form>`;
  const get=(box,k)=>box.querySelector(`[name="${k}"]`)?.value.trim()||"";
  const record=(box)=>{const r=rows[Number(box.dataset.importRow)];return {...r,venueText:get(box,"source-venue"),venueId:get(box,"venue"),date:get(box,"date"),
    hall:get(box,"hall"),plannerId:get(box,"planner"),title:get(box,"title"),counts:Object.fromEntries(Object.keys(r.counts).map(k=>[k,M.pax(get(box,k))])),
    action:get(box,"action"),target:get(box,"target"),separate:box.querySelector('[name="separate"]').checked};};
  const reflect=box=>{
    const row=record(box),matches=M.duplicateCandidates(state,row);
    box.querySelector("select[name=target]").innerHTML=options([["","Choose existing event"],...matches.map(x=>[x.e.id,eventLabel(x.e)+" · "+dateText(x.e.date)+" · "+x.reason])],row.target);
    box.querySelector(".import-candidates").textContent=matches.length?"Possible matches: "+matches.map(x=>eventLabel(x.e)+" ("+x.reason+")").join(" / "):"No match found with the current values.";
  };
  const boxes=[...node.querySelectorAll(".import-row")];
  boxes.forEach(box=>{reflect(box);box.addEventListener("change",ev=>{if(ev.target.name!=="target")reflect(box);});});
  $("import-form").addEventListener("submit",ev=>{
    ev.preventDefault();
    if(busy)return;
    try{
      const requested=boxes.map(record);
      if(requested.some(x=>x.action!=="skip"&&!x.venueId))throw Error("Match a saved venue. Add a genuinely new venue in PO Admin Settings first.");
      const r=M.applyImport(state,requested,new FormData(ev.currentTarget).get("import-plan"),uid);
      if(!r.changed)throw Error("No rows approved. Choose Add or Merge for the rows you want to apply.");
      state=r.state;store(`Import applied: ${r.created} added, ${r.merged} merged.`);
    }catch(err){const n=$("import-error");n.textContent=err.message;n.hidden=false;}
  });
}
function register(kind){
  if(kind==="Users"){
    return `<h1>Planning access</h1><p class="notice">Assign an existing Standard user a planning-only role. Director can edit the planning sheet. Planner can view it. Existing Admin accounts have Operations Manager access. Remove a planning-only assignment to restore the existing Standard user permissions.</p>`+
      table(["Account","Existing role","Planning access"],state.users.map(x=>`<tr>${td(html(x.username))}${td(html(x.role))}${td(x.role==="Standard user"?`<select aria-label="Planning role for ${html(x.username)}" data-member="${html(x.id)}">${options([["","Existing PO access + view planning"],["GM","Director · planning only"],["Planner","Planner · planning only"]],x.planning_role)}</select>`:x.role==="Admin"?"Operations Manager":"No planning access")}</tr>`).join(""));
  }
  const isStaff=kind==="Staff",isTeams=kind==="Teams",data=isStaff?state.staffRecords:isTeams?state.teams:state.suppliers;
  const info=isStaff?["Staffing Record",["Name / pool","Agency","Staff role","Hourly rate"],x=>[x.name,x.agency,x.role,x.rate===""?"Not set":"£"+hour(x.rate)]]:isTeams?["Staffing Teams",["Team","Managers"],x=>[x.name,x.managers.map(id=>nameOf(state.managers,id)).join(", ")||"Any manager"]]:["Planning Suppliers",["Supplier","Type"],x=>[x.name,x.type]];
  return `<div class="bar"><h1>${info[0]}</h1>${button("+ Add record","add-register",kind,"primary")}</div>`+
    table([...info[1],"Actions"],data.map(x=>`<tr>${info[2](x).map(v=>td(html(v))).join("")}${td((isStaff||isTeams||String(x.id).startsWith("record-"))?button("Edit","edit-register",kind+"|"+x.id):"PO master")}</tr>`).join("")||empty("No records.",info[1].length+1));
}
function registerEdit(kind,id){
  if(!allowed("plan:manage"))return;
  const staff=kind==="Staff",team=kind==="Teams",collection=staff?state.staffRecords:team?state.teams:state.supplierProfiles;
  const old=byId(collection,id),x=old||{id:uid("record-"),name:"",agency:"",role:"Waiter",rate:"",type:"DRINKS",managers:[]};
  const title=staff?"Staffing record":team?"Team":"Planning supplier";
  let content=field("name","Name",x.name,"text",'required maxlength="90"');
  if(staff)content+=field("agency","Agency",x.agency,"text",'maxlength="90"')+select("role","Staff role",M.ROLES,x.role)+field("rate","Hourly pay rate · £",x.rate,"number",'min="0" step=".01"');
  else if(team)content+=`<label>Assigned managers<select name="managers" multiple>${state.managers.map(y=>`<option value="${html(y.id)}"${x.managers.includes(y.id)?" selected":""}>${html(y.name)}</option>`).join("")}</select></label>`;
  else content+=select("type","Supplier type",M.TYPES,x.type);
  form(title,fields(content),f=>{
    const name=val(f,"name");if(!name)throw Error("Enter a name.");
    Object.assign(x,{name},staff?{agency:val(f,"agency"),role:val(f,"role"),rate:val(f,"rate")}:team?{managers:f.getAll("managers")}:{type:val(f,"type")});
    if(!old)collection.push(x);store(title+" saved.");
  });
}
function printShortages(){
  if(!allowed("unit:manage"))return;
  const p=plan(), rows=E.weeklyAllocation(state,p).filter(r=>r.unit&&(r.stock===null||r.topup>0));
  if(!rows.length){say("No Unit shortages for this period.");return;}
  $("print-area").innerHTML=`<section class="print-page"><h2>Order to Unit · shortages</h2><p>${html(range(p))} · Ragasaan internal review. Counts not entered are not treated as zero.</p>${table(["Item","Warehouse needs","In stock","Quantity to order"],rows.map(r=>`<tr>${td(html(r.item.name))}${td(html(labelQty(r.unit,r.item)))}${td(r.stock===null?"Not counted":html(labelQty(r.stock,r.item)))}${td(r.stock===null?"Count stock before ordering":html(labelQty(r.topup,r.item)))}</tr>`).join(""))}</section>`;
  window.print();
}
function printWeeklyPO(){
  if(!allowed("unit:manage"))return;
  const p=plan(), es=E.eventList(state,p).filter(e=>e.po?.lines?.length);
  if(!es.length){say("No saved Drinks POs in the selected planning period.");return;}
  $("print-area").innerHTML=es.map(e=>{
    const lines=e.po.lines, by=Object.groupBy(lines,x=>x.source||"Supplier");
    return `<section class="print-page"><h2>${html(eventLabel(e))}</h2><p>${html(dateText(e.date,true))} · ${html(e.po.number)} · Revision ${e.po.revision} · ${html(e.po.status)}</p><p>Weekly internal copy. Use the linked PO for supplier-ready documents.</p>${Object.entries(by).map(([source,rows])=>`<h3>${html(source==="Unit"?"Warehouse / Unit":source)}</h3>${table(["Category","Item","Qty","Unit"],rows.map(x=>`<tr>${td(html(x.item.category))}${td(html(x.item.name))}${td(html(x.qty),"num")}${td(html(units(x.item)))}</tr>`).join(""))}`).join("")}</section>`;
  }).join("");
  window.print();
}
function poList(){
  const p=plan(),list=E.eventList(state,p);
  return `<div class="bar"><h1>Build Drinks PO</h1>${button("Print all saved weekly POs","print-weekly-po")}</div><p>${html(range(p))} · All calculations, overrides and supplier exports use the existing PO builder.</p>`+
    table(["Date","Event","Status","Open"],list.map(e=>`<tr>${td(html(dateText(e.date)))}${td(html(eventLabel(e)))}${td(flag(e.po?.status||"Not created"))}${td(button("Review packages","drinks-package",e.id))}</tr>`).join("")||empty("No events in this period.",4));
}
function render() {
  const menus=[["Plan","Planning"],...(allowed("unit:manage")?[["Build","Build PO"],["Stored","Stored POs"],["Stock","Stock & orders"],["Dispatch","From Unit"],["Staff","Staffing Record"],["Teams","Teams"],["Venues","Venues"],["Suppliers","Suppliers"],["Recipes","Recipe Book"],["Users","Planning access"]]:[])];
  if(!menus.some(x=>x[0]===tab))tab="Plan";
  $("navigation").innerHTML=menus.map(([id,label])=>`<button data-op="tab" data-id="${id}" aria-current="${tab===id?"page":"false"}">${html(label)}</button>`).join("");
  $("screen").innerHTML=tab==="Plan"?planViewV2():tab==="Stock"?stockView():tab==="Dispatch"?dispatchView():tab==="Venues"?venueView():tab==="Build"?poList():register(tab);
}
document.addEventListener("click",ev=>{
  const b=ev.target.closest("[data-op]");if(!b||busy)return;
  const op=b.dataset.op, [id,sub]=String(b.dataset.id||"").split("|"), e=event(id);
  switch(op){
   case "tab":if(id!=="Plan"&&!allowed("unit:manage"))return;if(id==="Stored"||id==="Recipes"){location.href="/?workspace="+id.toLowerCase();return;}tab=id;render();say();break;
   case "close":close();break;
   case "edit-plan":editPlan(plan());break;case "new-plan":editPlan();break;
   case "share":share();break;case "add-event":editEvent();break;
   case "event":if(e)eventDetails(e);break;
   case "edit-event":if(e)editEvent(e);break;
   case "add-session":$("session-entries")?.insertAdjacentHTML("beforeend",sessionRow());break;
   case "add-extra":$("extra-entries")?.insertAdjacentHTML("beforeend",extraRow());break;
   case "remove-entry":b.closest(".entry")?.remove();break;
   case "move":if(e)move(e);break;
   case "remove":if(e&&allowed("plan:manage"))form("Remove event?",`<p>Remove ${html(eventLabel(e))}? Its saved PO will remain in Stored POs.</p>`,()=>{state.events=state.events.filter(x=>x.id!==e.id);M.autoNumbers(state);store("Event removed.");},{save:"Remove event"});break;
   case "staffing":if(e)staffing(e);break;
   case "booking":if(e)bookingV2(e,sub);break;
   case "import":importPanel();break;
   case "staff-calc":if(e)staffCalcPanel(e);break;
   case "drinks-package":if(e)drinkPackages(e);break;
   case "add-ccg-unit":$("ccg-entries")?.insertAdjacentHTML("beforeend",extraRow());break;
   case "add-register":registerEdit(id);break;
   case "edit-register":registerEdit(id,sub);break;
   case "po":if(e)po(e);break;
   case "unit-confirm":if(e&&allowed("unit:manage")&&e.po?.status==="Draft"){
     e.readyRevision=e.po.revision;e.readyStamp=e.inputStamp;E.markChange(e,false);
     store("PO revision confirmed for the Blue Zone Unit list.");}break;
   case "event-dispatch":{
    if(e){
      if(!allowed("unit:manage")){show("Blue Zone · "+eventLabel(e),`<p>${flag(e.dispatch)}</p><p>Unit dispatch is managed by the Operations Manager.</p>`);break;}
      const p=byId(state.plans,e.planId);
      show("Blue Zone · "+eventLabel(e),`<p>${flag(e.dispatch)}</p>${matrix([e],dispatchRows(p),false)}<div class="actions">${allowed("unit:manage")?button("Print this event","print-event",e.id):""}</div>`);
    }break;
   }
   case "prepare":{
    if(!allowed("unit:manage"))return;
    const rows=dispatchRows();
    if(rows.some(r=>r.stock===null)){say("Enter missing warehouse counts before preparing the affected sheets.");return;}
    for(const x of E.eventList(state,plan()))if(rows.some(r=>r.by[x.id])&&x.dispatch!=="Printed"){x.dispatch="Prepared";x.printFingerprint=x.dispatchFingerprint;}
    store(rows.length?"Unit sheets prepared. Review any shortages before loading.":"No ready items to prepare.");break;
   }
   case "printed":if(e&&allowed("unit:manage")){
    if(!["Prepared","Printed"].includes(e.dispatch)){say("Prepare this unit sheet first.");return;}
    e.dispatch="Printed";store("Event marked printed.");}break;
   case "print-shortages":printShortages();break;case "print-weekly-po":printWeeklyPO();break;
   case "print-matrix":print("matrix");break;case "print-all":print("all");break;case "print-event":if(e)print("event",e);break;
   case "edit-venue":{const v=byId(state.venues,id);if(v)editVenue(v);break;}
   case "new-facility":
    if(allowed("venue:manage"))form("Add venue facility",fields(field("name","Facility name","","text",'required maxlength="48"')),f=>{
      const name=val(f,"name"),key=name.toLowerCase().replace(/[^a-z0-9]/g,"");
      if(!key||["prototype","constructor","proto"].includes(key)||state.fields.some(x=>x.toLowerCase().replace(/[^a-z0-9]/g,"")===key))throw Error("Enter a new facility name.");
      state.fields.push(name);store("Facility field added to all venue profiles.");
    });break;

  }
});
document.addEventListener("change",async ev=>{
  const t=ev.target;if(busy)return;
  if(t.dataset.member&&allowed("plan:manage")){
    busy=true;const current=state.selected;
    try{await api("/api/planning/access",{userId:t.dataset.member,role:t.value});load(await api(),current);render();say("Account access updated.");}
    catch(e){render();say(e.message);}finally{busy=false;}
  }
  else if(t.id==="active-plan"&&byId(state.plans,t.value)){state.selected=t.value;stable.selected=t.value;render();}
  else if(t.id==="plan-mode"){PMode=t.value;render();}
  else if(t.id==="active-month"&&/^\d{4}-\d{2}$/.test(t.value)){month=t.value;render();}
  else if(t.id==="show-calc"){showCalc=t.checked;render();}
  else if(t.id==="browse-days"){browse=t.checked;render();}
  else if(t.id==="attention"){attention=t.checked;render();}
  else if(t.dataset.stock&&allowed("unit:manage")){
    const p=plan(),stock=state.stock[p.id]||={};
    if(t.value==="")delete stock[t.dataset.stock];else stock[t.dataset.stock]=E.quantity(t.value);
    const affected=E.weeklyAllocation(state,p,{readyOnly:true}).find(r=>r.item.id===t.dataset.stock);
    if(affected)for(const e of E.eventList(state,p))if(affected.by[e.id])E.markChange(e,false);
    store("Warehouse count updated.");
  }
});
render();
})();
