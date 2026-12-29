import {bookingFields,sessionFields,mealDraft,bookingReview,calendarBadges} from "./v7.mjs";
import {combinedFloorUI} from "./combined-floor-ui.mjs";
import {planningReads,missingMealServices,planningFailure} from "./planning-read.mjs";
import {mountTravel} from "./vehicle-travel.mjs";
import {mountMatrixEditor,matrixColumns,matrixFilters} from "./cclg-matrix-ui.mjs";
import {newVenueRegistrationMarkup,updateNewVenueRegistration,readNewVenueRegistration} from "./venue-profile-ui.mjs";
import {manualWhatsAppControls,manualStatusControls} from "./whatsapp-contact.mjs";
import {openBookings,reviewBookings,duplicateHints,eventRegister,allocationOptions,binButton,binForm,removalScope,binList,bindPurge,renderEventFolder,defaultEventPlanningView} from "./event-folder-view.mjs";
import {routineSaveMessage,saveNotice,errorPopup} from "./save-notice.mjs";
import {DOCUMENT_VIEWS,writeDocumentView,poProgress} from "./document-navigator.mjs";
import {eventPackageRows} from "./drinks-package-master.mjs";
import {dayAdvice,staffingShiftSuggestion,staffingSessionSuggestions,halfHourChoices,defaultPayShift,breakMinuteChoices} from "./staffing-summary.mjs";
const EVENT_TYPES=["Wedding","Sangeet","Gala Dinner","Corporate Event","Birthday Party","Business Lunch","House Party","Engagement","Awards Ceremony","Anniversary","Private Dining","Festival / Cultural Event","Other"];
import "./planning-engine.mjs";
import "./planning-method.mjs";
import {agencyAtDate,staffTravel,buildEventFloorPlan,editableFloorBatches,validateEditableFloorBatches} from "./multi-session-floor-batches.mjs";
import "./planning-import.mjs";
import {duplicateCCLGCategories,items as cclgItems,rules as cclgRules,ruleSessions,cclgRuleKey,cclgQuantity,cleanCCLGRules,parseMatrixFormula,matrixFormulaText,defaultKatoriPerThali,isCCLGCoveredFacility,isDryHire} from "./cclg-engine.mjs";
import {eventListFields,REPORT_VIEWS,SUPPLIER_SERVICES,groupPlanningEvents,renderGroupedReport} from "./planning-report.mjs";

export async function mountPlanning(cfg={}) {
const host=cfg.host||document;
const embedded=Boolean(cfg.host),workspaceMode=cfg.workspace===true;
"use strict";
const E = globalThis.WeeklyPlanning, M=globalThis.WeeklyMethod;
const $ = id => host.getElementById(id);
const html = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
const val = (f, name) => String(f.get(name) ?? "").trim();
const uid = prefix => prefix + (globalThis.crypto?.randomUUID?.() || Date.now().toString(36) + Math.random().toString(36).slice(2));
const button = (text, op, id = "", css = "") => `<button type="button" data-op="${html(op)}" data-id="${html(id)}" class="${html(css)}">${html(text)}</button>`;
const printIcon='<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M6 9V3h12v6M6 18H3V9h18v9h-3M6 14h12v7H6z"/><path d="M16 12h2"/></svg>';
const printButton=(label,op,id="")=>`<button type="button" class="icon-action" data-op="${html(op)}" data-id="${html(id)}" aria-label="${html(label)}" title="${html(label)}">${printIcon}</button>`;
const venueCode=name=>String(name||"Venue").split(/[^a-z0-9]+/i).filter(Boolean).map(p=>p[0]).join("").length>=3?String(name).split(/[^a-z0-9]+/i).filter(Boolean).map(p=>p[0]).join("").slice(0,3).toUpperCase():String(name||"VEN").replace(/[^a-z0-9]/ig,"").slice(0,3).toUpperCase();
const options = (list, selected) => list.map(entry => {
  const [v, name] = Array.isArray(entry) ? entry : [entry, entry];
  return `<option value="${html(v)}"${String(v) === String(selected ?? "") ? " selected" : ""}>${html(name || "Not set")}</option>`;
}).join("");
const field = (name, title, value = "", type = "text", attrs = "") => `<label>${html(title)}<input type="${type}" name="${html(name)}" value="${html(value)}" ${attrs}></label>`;
const select = (name,title,list,selected,attrs="") => `<label>${html(title)}<select name="${html(name)}" ${attrs}>${options(list,selected)}</select></label>`;
const byId = (list,id) => list.find(x => x.id === id);
const venueLabel=v=>[v?.shortCode,v?.name].filter(Boolean).join(" · ");
const lookup = list => list.map(x => [x.id,venueLabel(x)]);
let state, role, rights, revision, csrf, stable, busy=false, tab = cfg.initialTab||"Plan", attention = false, browse = false;
const href=new URL(location.href);
const adminPanels={venues:"Venues",staffing:"Staff",vendors:"Suppliers",users:"Users",staffmatrix:"Matrix",cclgformulas:"CCLG formulas",grid:"Grid",workflow:"Workflow"};
const localKey="raga-planning-view";
let eventView="planning",folderEventId="",folderSearch="",folderYear="",folderMonth="";
function setEventView(next){eventView=next;}
let localView={};try{localView=JSON.parse(localStorage.getItem(localKey)||"{}");}catch{}
let standaloneOrders=null,standaloneError="",archiveKind=cfg.historyKind?.()||"CCLG",archiveVenue="";
const labels={OPM:"Operations Manager",GM:"Director",Planner:"Co-Ordinator",Finance:"Finance"};
const readPlanning=planningReads(cfg.getProfile);
async function api(path="/api/planning",input,method="POST"){
  // Refresh the CSRF token after same-account reauthentication, without replaying writes.
  if(input)readPlanning();
  if(input&&cfg.viewAccount){
   const auth=await readPlanning("/api/auth/me",()=>fetch("/api/auth/me",{credentials:"same-origin",cache:"no-store"}));
   if(auth.status===401)throw Error("Your sign-in session has expired. Keep this draft open, sign in to the same PO workspace and account in another browser tab, then retry Save.");
   if(!auth.ok)throw Error("Unable to verify your sign-in. No changes submitted.");
   const profile=await auth.json();
   if(profile.username!==cfg.viewAccount)throw Error("A different account is signed in. Sign in with the original account before retrying this draft.");
   if(!profile.csrf)throw Error("Unable to verify the session token. No changes submitted.");
   csrf=profile.csrf;
  }
  const request=()=>fetch(path,{credentials:"same-origin",cache:"no-store",headers:input?{"Content-Type":"application/json","X-CSRF-Token":csrf}:{},...(input?{method,body:JSON.stringify(input)}:{})});
  let r;try{r=input?await request():await readPlanning(path,request);}catch(cause){if(!input&&cause.message?.startsWith("Planning temporarily"))throw cause;const error=Error(input?"Connection interrupted. Save not confirmed. Keep this editor open and check the saved revision before retrying.":"Unable to connect to Planning.");error.uncertainWrite=!!input;throw error;}
  const type=r.headers.get("content-type")||"";
  if(!type.includes("application/json")){const error=Error("Planning server returned a non-JSON response (HTTP "+r.status+"). "+(input?"Save not confirmed. Keep this editor open and check the saved revision before retrying.":"Temporary read failure; please refresh when service returns."));error.uncertainWrite=!!input;throw error;}
  const j=await r.json();
  if(!r.ok)throw Error(j.message||({REVISION_CONFLICT:"This PO has changed. Reload the Planning Sheet and try again.",APPLY_LATEST_PLANNING_DETAILS_FIRST:"Open the PO and apply the latest planning details before allocating.",MAILBOX_CONNECTION_REQUIRED:"Connect Gmail in Email Configuration before sending.",GMAIL_RECONNECT_REQUIRED:"Reconnect Gmail in Email Configuration before sending.",PO_ALREADY_SUBMITTED_OR_PENDING:"This email was already submitted or is pending. Check Gmail Sent.",LOGIN_REQUIRED:"Your PO workspace sign-in is no longer valid. Keep this draft open and sign in again using the same account in another tab before retrying.",ROLE_FORBIDDEN:"Your account does not have access to this action.",PASSWORD_CHANGE_REQUIRED:"Update your password in the PO workspace first.",BATCH_PREVIEW_CHANGED:"The allocations or approvals changed after preview. Open Batch Assign and preview again.",PLANNING_REVISION_CONFLICT:"Someone else saved a change to the planning sheet. The latest sheet has been reloaded. Please review it and try again."})[j.error]||j.error||"Unable to connect to planning.");
  return j;
}
let savedMailOutcomes=[];
function load(j,selected) {
  savedMailOutcomes=Array.isArray(j.mailOutcomes)?j.mailOutcomes:[];
  if(role!==j.role){eventView=defaultEventPlanningView(j.role);folderEventId="";folderSearch="";folderYear="";folderMonth="";}
  for(const e of j.state.events||[])e.bookingCode??=state?.events?.find(x=>x.id===e.id)?.bookingCode;
  state=j.state;role=j.role;rights=j.rights||{};revision=j.revision;csrf=j.csrf;
  const date=new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/London",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
  state.selected=state.plans.some(p=>p.id===selected)?selected:E.planForDate(state.plans,date)?.id||[...state.plans].sort((a,b)=>b.end.localeCompare(a.end))[0].id;
  stable=E.clone(state);
}
try{
  load(await api(),cfg.initialPlan||href.searchParams.get("plan"));
  if(embedded&&role!=="OPM"&&!workspaceMode)throw Error("Operations Manager access is required.");
  const section=href.searchParams.get("section");
  if(!embedded&&role==="OPM"&&Object.hasOwn(adminPanels,section)){
    location.replace("/?"+new URLSearchParams({workspace:"admin",section}).toString());return;
  }
  if(role==="OPM")tab=workspaceMode?(cfg.initialTab||"Plan"):embedded?(adminPanels[cfg.section]||"Staff"):({report:"Report",stock:"Stock",dispatch:"Dispatch",build:"Build"})[section]||"Plan";
  if(workspaceMode&&cfg.initialTab==="Staffing"&&rights.staffView===true)tab="Staffing";
  if(workspaceMode&&cfg.initialTab==="Build"&&cfg.plannerPO)tab="Build";
  if(workspaceMode&&(cfg.initialTab==="Report"||["CCLG","Linen","Furniture","Ice","Order history"].includes(cfg.initialTab)&&cfg.standaloneCCLG))tab=cfg.initialTab;
  if(!embedded)document.documentElement.dataset.poTheme="gold";
}
catch(e){
  $("role-label").textContent="Planning not available";
  $("screen").innerHTML='<p class="notice warning">'+html(e.message)+'</p><p><a href="/?workspace=planning'+(href.searchParams.get("plan")?"&amp;plan="+encodeURIComponent(href.searchParams.get("plan")):"")+'">Open PO workspace</a></p>' ;return;
}
$("role-label").textContent=labels[role];
let refreshNeeded=false, refreshing=false, refreshId=0;
const lifecycle=new AbortController();
const changes=typeof BroadcastChannel==="function"?new BroadcastChannel("ragasaan-workspace-updates"):null;
async function refreshPlanning(selectedPlan=state.selected,navigate=false){
  const workspaceHidden=workspaceMode&&host.host?.closest("[hidden]");
  if(lifecycle.signal.aborted)return;
  if((!navigate&&(document.hidden||refreshing))||workspaceHidden||busy||$("drawer").open||$("inline-staff-directory")?.querySelector("[data-staff-editing],[data-staff-rate-row]")){refreshNeeded=true;return;}
  refreshNeeded=false;refreshing=true;
  const requested=revision,id=++refreshId;
  if(navigate)$("screen").textContent="Loading planning view…";
  try{
    const data=await api();
    if(lifecycle.signal.aborted||id!==refreshId)return;
    if(busy||$("drawer").open||revision!==requested){refreshNeeded=true;if(navigate)throw Error("Planning changed. Please reopen this view.");return;}
    load(data,selectedPlan||state.selected);await renderSelected(id);
    return id===refreshId;
  }catch(e){
    if(navigate&&id===refreshId&&!lifecycle.signal.aborted){
      $("screen").textContent="Unable to open this view. "+e.message;
      throw e;
    }
  }finally{if(id===refreshId)refreshing=false;}
}
changes?.addEventListener("message",()=>refreshPlanning());
window.addEventListener("pageshow",e=>{if(e.persisted)refreshPlanning();},{signal:lifecycle.signal});
document.addEventListener("visibilitychange",()=>{if(!document.hidden)refreshPlanning();},{signal:lifecycle.signal});
$("drawer").addEventListener("close",()=>{if(refreshNeeded)refreshPlanning();});
$("drawer").addEventListener("cancel",ev=>{if($("staff-chef-editor")?.hasUnsavedStaffing?.()&&!window.confirm("Discard unsaved Kitchen staffing changes?"))ev.preventDefault();});
let planningViewMode=localView.planningMode==="split"?"month":["five","week","month","year"].includes(localView.planningMode)?localView.planningMode:"five";
let fiveAnchor=E.periodRange("Mon–Sun",cfg.initialPlan||href.searchParams.get("plan")?(state.plans.find(x=>x.id===state.selected)||state.plans[0]).start:new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/London",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date())).start;
const collapsedWeeks=new Set(),expandedEmptyWeeks=new Set();
let PMode=tab==="Plan"?planningViewMode:"week",month=(state.plans.find(x=>x.id===state.selected)||state.plans[0]).start.slice(0,7),year=month.slice(0,4),showCalc=true,planDetailView="overview";
const hour=x=>new Intl.NumberFormat("en-GB",{maximumFractionDigits:2}).format(x);
const allowed = action => E.can(role,action)&&(action!=="plan:edit"||rights.edit!==false);
const editOwn=e=>role==="Planner"&&e?.canEdit===true;
const canEditEvent=e=>allowed("plan:edit")||editOwn(e);
const canNotifyStaff=()=>allowed("plan:edit")&&rights.staffEdit===true;
const canCCLG=e=>role==="OPM"&&cfg.editCCLG!==false||(cfg.editCCLG&&editOwn(e));
const allowCCLGTab=()=>role==="OPM"||cfg.standaloneCCLG===true;
const plan = () => byId(state.plans,state.selected) || state.plans[0];
const event = id => byId(state.events,id);
const item = id => byId(E.itemList(state),id);
const nameOf = (list,id) => byId(list,id)?.name || "—";
const workflowOptions=(group,current)=>E.availableStatuses(state.workflow,group,current).map(r=>[r.id,r.label]);

const flag = (label, op = "", e = "") => op
  ? button(label,op,e,"badge button " + E.taskTone(label))
  : `<span class="badge ${E.taskTone(label)}">${html(label)}</span>`;
const eventLabel = e => `${venueLabel(E.venueFor(state,e)) || "Venue not set"} · Event ${e.bookingCode||e.no}`;
const today = () => new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/London",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
const dateText = (d, withYear = false) => new Intl.DateTimeFormat("en-GB",{weekday:"short", day:"numeric", month:"short", ...(withYear?{year:"numeric"}:{}), timeZone:"UTC"}).format(E.parseDay(d));
const range = p => `${dateText(p.start)} – ${dateText(p.end,true)}`;
const contact = e => (e.dayName ? `${e.dayName}${e.dayPhone?" · "+e.dayPhone:""}` : "Not set");
const labelQty = (n, item) => item.unit === "each" ? String(n) : `${n} ${item.unit}${n===1?"":"s"}`;
const displayMoney=x=>x===""||x===undefined||x===null?"—":"£"+Number(x).toFixed(2);
const units = item => item.unit === "case" ? `Case of ${item.pack}` : item.unit === "each"?"Each":item.unit;
const fields = content => `<div class="field-grid">${content}</div>`;
const table = (heads, body, cls="") => `<div class="grid"><table class="${cls}"><thead><tr>${heads.map(x=>`<th scope="col">${html(x)}</th>`).join("")}</tr></thead><tbody>${body}</tbody></table></div>`;
const empty = (text,cols) => `<tr><td colspan="${cols}" class="empty">${html(text)}</td></tr>`;
const td = (v,cls="") => `<td class="${cls}">${v}</td>`;
function say(message = "") {
  const n = $("notice"); if(routineSaveMessage(message)){saveNotice(n);return;}n.textContent = message; n.hidden = !message;
}
function close() { if ($("drawer").open){if($("staff-chef-editor")?.hasUnsavedStaffing?.()&&!window.confirm("Discard unsaved Kitchen staffing changes?"))return;$("drawer").close();} }
async function store(message = "", finish = true, staffingDirectoryEdit = false, creation = null) {
  if(busy)return false;
  busy=true;document.body.setAttribute("aria-busy","true");
  const selected=state.selected;
  const clean={plans:state.plans,events:state.events.map(({bookingCode,po,inputStamp,dispatchFingerprint,packageLabel,reportDrinkRoutes,mailStatus,mailStatusUnavailable,drinksCommercialStatus,...ev})=>ev),stock:state.stock,fields:state.fields,venueProfiles:state.venueProfiles,staffRecords:state.staffRecords,teams:state.teams,suppliers:state.supplierProfiles,staffMatrix:state.staffMatrix,cclgRules:state.cclgRules,gridDefaults:state.gridDefaults,temporaryVenues:state.venues.filter(v=>v.temporary),workflow:state.workflow,warehouseMatches:state.warehouseMatches};
  try{
    if(creation)load(await api("/api/planning/event",{revision,...creation}),selected);
    else if(role==="Planner"){
   const changed=clean.events.filter(e=>{
   const old=stable.events.find(x=>x.id===e.id);
   if(!old)return true;
   const {po,inputStamp,dispatchFingerprint,packageLabel,reportDrinkRoutes,mailStatus,mailStatusUnavailable,drinksCommercialStatus,...data}=old;
   return JSON.stringify(e)!==JSON.stringify(data);
     });
   const removed=stable.events.filter(e=>!clean.events.some(x=>x.id===e.id));
   const previous=stable.events.find(e=>e.id===changed[0]?.id);
   if(removed.length)throw Error("Use the event removal review to remove an event.");
   if(changed.length===1&&!removed.length&&!previous&&rights.add)load(await api("/api/planning/event",{revision,event:changed[0]}),selected);
     else{
   if(changed.length!==1||removed.length||!editOwn(event(changed[0].id)))throw Error("Save one event assigned to you at a time.");
      load(await api("/api/planning/event/"+encodeURIComponent(changed[0].id),{revision,event:changed[0]},"PATCH"),selected);
     }
    }else load(await api("/api/planning",{revision,state:clean,...(staffingDirectoryEdit?{staffingDirectoryEdit:true}:{})}),selected);
    const mail=savedMailOutcomes.slice();if(finish)close();await renderSelected();say([message,...mail.map(x=>(x.kind?x.kind+" · ":"")+x.status+": "+x.message)].filter(Boolean).join(" | "));changes?.postMessage("planning-updated");return true;
  }catch(e){
    if(e.uncertainWrite){refreshNeeded=false;failure(e.message);return false;}
    state=E.clone(stable);
    if(e.message.startsWith("Someone else")){try{load(await api(),selected);}catch{}close();}
    render();failure(e.message);return false;
  }finally{busy=false;document.body.removeAttribute("aria-busy");if(refreshNeeded&&!$("drawer").open)refreshPlanning();}
}
function show(title, content) {
  $("drawer-title").textContent = title;
  $("drawer").classList.toggle("staff-planner-wide",title.startsWith("Staffing Planner"));
  $("drawer").classList.toggle("ops-po-wide",/^Build (CCLG|Linen|Furniture|Ice) PO/.test(title));
  $("drawer-content").innerHTML = content;
  if (!$("drawer").open) $("drawer").showModal();
}
function failure(message) {
  const area = $("form-error");
  errorPopup(planningFailure(message),area||$("notice"));
}
function form(title, body, onSubmit, { save = "Save", extra = "" } = {}) {
  show(title, `<form id="active-form">${body}<p id="form-error" class="notice warning" role="alert" hidden></p><div class="actions"><button type="submit" class="primary">${html(save)}</button>${extra}${button("Cancel","close")}</div></form>`);
  for(const extra of $("active-form").querySelectorAll(".unit-extra-row"))syncExtraType(extra);
  $("active-form").addEventListener("submit", e => {
    e.preventDefault();
    if(busy)return;
    try { Promise.resolve(onSubmit(new FormData(e.currentTarget),e.submitter)).catch(e=>failure(e.message)); }
    catch (error) { failure(error.message || "Could not save the change."); }
  });
}
const removalURL="/api/planning/event-removal";
const removalError=error=>({EVENT_REMOVAL_PREVIEW_CHANGED:"The event or a linked record changed. Close and reopen the removal review.",EVENT_REMOVAL_PROTECTED:"This event has protected records. Complete the applicable cancellation review first.",EVENT_REMOVAL_SCHEMA_REVIEW:"Unable to verify all linked records. No removal can proceed until the data review is complete.",EVENT_RESTORE_CONFLICT:"The archived event or a linked record changed. Refresh the Removed events list.",EVENT_RESTORE_NUMBER_IN_USE:"This event number is already in use. Resolve the number conflict before restoring.",EVENT_RESTORE_CAPACITY:"Planning is at capacity. Restore after creating space.",INVALID_EVENT_REMOVAL_SELECTION:"Review the selection and confirm the removal."})[error.message]||error.message;
async function reviewEventRemoval(e){
 if(busy)return;
 busy=true;
 try{
  const preview=await api(removalURL+"/"+encodeURIComponent(e.id));
  const intro='<p><strong>'+html(eventLabel(e))+'</strong></p>';
  if(preview.blockers.length){show("Event removal blocked",intro+'<p>These linked records prevent removal. Nothing was deleted.</p><div class="bin-options bin-blockers">'+preview.blockers.map(b=>'<p>'+html(b)+'</p>').join("")+'</div>'+button("Close","close"));return;}
  form("Move to Recycle Bin",intro+binForm(preview,html),async f=>{
   const {scope,selected,keepEvent}=removalScope(preview,f.get("scope"));
   if(!keepEvent&&!confirm("Move the entire event and linked records to the Recycle Bin?"))return;
   busy=true;
   try{const saved=await api(removalURL+"/"+encodeURIComponent(e.id),{revision:preview.revision,token:preview.token,scope,selected,keepEvent,confirm:true});load(saved,state.selected);close();await renderSelected();say("Moved to Recycle Bin for 30 days.");changes?.postMessage("planning-updated");}
   catch(error){failure(removalError(error));}finally{busy=false;}
  },{save:"Move to bin"});

 }catch(error){failure(removalError(error));}finally{busy=false;}
}
let removedRevision,removedNumberReviews=new Map();
async function removedEvents(){
 if(busy)return;busy=true;
 try{
  const list=await api(removalURL);removedRevision=list.revision;
  removedNumberReviews=new Map(list.events.filter(e=>e.differentDateNumber).map(e=>[e.id,e]));
  show("Recycle Bin",binList(list.events,{html,td,dateText,button}));
  bindPurge($("drawer-content"),list,api,removalURL,removedEvents,e=>failure(removalError(e)));
 }catch(error){failure(removalError(error));}finally{busy=false;}
}
async function restoreRemovedEvent(id){
 const review=removedNumberReviews.get(id);
 const message=review?"Event "+review.no+" is also used on a different date. Restore "+review.date+" and its selected drafts with the original number? Other events will remain unchanged.":"Restore this Recycle Bin entry?";
 if(busy||!window.confirm(message))return;
 busy=true;
 try{const saved=await api(removalURL+"/"+encodeURIComponent(id)+"/restore",{revision:removedRevision,confirm:true,...(review?{keepDifferentDateNumber:true}:{})});load(saved,state.selected);close();await renderSelected();say("Event restored. Review linked drafts before use.");changes?.postMessage("planning-updated");}
 catch(error){failure(removalError(error));}finally{busy=false;}
}
function profileHTML(venue) {
  const p=E.facilityProfile(venue,state.fields),parent=p.facilities.find(x=>x.name==="CCLG");

  const recorded=p.facilities.filter(x=>x.status!=="Unknown"&&(
   !isCCLGCoveredFacility(x.name)||x.name==="CCLG"||
   !(isDryHire(venue)||parent?.status===x.status)));
  if (!venue) return "";
  const msg = p.cclgToOrder ? "CCLG to order" : p.hire === "Limited Availability" ? "Check which facilities are available for this event." : "";
  return `<div class="panel"><h3>Venue facilities${p.hire?" · "+html(p.hire):""}</h3>${msg?`<p class="notice warning">${html(msg)}</p>`:""}${recorded.length?`<div class="legend">${recorded.map(x=>`<span class="badge ${x.status==="Provided"?"green":"amber"}">${html(x.name)} · ${html(x.status)}${x.amount!==""?" · "+html(x.amount):""}</span>`).join("")}</div>`:`<p class="muted">No facilities recorded for this venue.</p>`}</div>`;
}
function bookingLabel(e,k) {
  const b=e.bookings?.[k]||{status:"Not required",supplier:""};
  if (["Order sent","Confirmed","Supplier assigned"].includes(b.status) && b.supplier) return "Supplier assigned";
  return b.userSet||b.status!=="Not required"?b.status:M.bookingDefault(state,e,k);
}
function hasUnitRows(e) {
  if(!allowed("unit:manage"))return e.hasUnit;
  return E.cclgUnitLines(e).length>0 || [...e.extras,...(e.cclg?.finalised||e.cclg?.deliveries?.length?[]:e.ccgUnit||[])].some(x => x.qty > 0) || E.drinkLines(state,e).some(x => x.toUnit && x.qty > 0);
}
function statusRow(e,p) {
  const staff = E.dueLabel(p,"staffing",e.staffing.status,today());
  const po = e.po?.status==="Draft"?"PO saved":e.po?.status || (allowed("po:create")?"Create PO":"Not created");
  const unit=hasUnitRows(e)?E.dueLabel(p,"unit",e.dispatch==="Prepared"?"Not printed":e.dispatch,today()):"Not required";
  const order=e.drinkPackages||e.po?e.drinkOrder||e.po?.orderStatus:"";
  const ordering=order&&order!=="Not required"?E.dueLabel(p,"order",order,today()):"";
  return { staff, po, unit, ordering, bookings: E.BOOKING_TYPES.map(k=>bookingLabel(e,k)) };
}
function editPlan(existing) {
  if (!allowed("plan:manage")) return;
  const days=state.events.map(e=>e.date),after=E.nextPeriod(state.plans,plan(),days);
  const p = existing || { mode: "Auto", start:after.start,end:after.end };
  form(existing?"Change planning period":"New planning period",fields(select("mode","Range type",[["Auto","Automatic week"],"Mon–Sun","Mon–Mon","Wed–Tue","Fri–next Mon","Custom dates"],p.mode)+field("start","Start date",p.start,"date","required")+field("end","End date · used for Custom dates",p.end,"date","required"))+
  "<p class=\"muted\">The next planning period starts the day after this one. Event dates are never changed. You can still move events manually.</p>", f=>{
    const mode=val(f,"mode"),start=val(f,"start"),end=val(f,"end");
    const effective=mode==="Custom dates"?{start,end}:mode==="Auto"?E.autoRange(start,days):E.periodRange(mode,start);
    if(!E.periodLength(effective.start,effective.end)) throw Error("Enter valid dates with the end on or after the start.");
    const x={id:p.id||uid("plan-"),mode,...effective,fixed:mode!=="Auto"};
    if(existing){
   const {next}=E.nextPeriod(state.plans,p,days);
   const nextStart=E.addDays(x.end,1);
   if(next){
   const later=state.plans.filter(y=>y.id!==p.id&&y.id!==next.id&&y.start>next.start).sort((a,b)=>a.start.localeCompare(b.start))[0];
   if(later&&nextStart>=later.start)throw Error("This date range would cover a later saved period. Adjust that period first.");
   const oldNext={...next},oldCurrent={...p};
   const suggested=E.autoRange(nextStart,days);
   const nextEnd=next.mode==="Custom dates"&&next.end>=nextStart?next.end:suggested.end;
        Object.assign(next,{start:nextStart,end:later&&nextEnd>=later.start?E.addDays(later.start,-1):nextEnd,mode:next.mode==="Custom dates"?"Custom dates":"Auto"});
        for(const ev of state.events){
   if(ev.planId===next.id&&E.contains(oldNext,ev.date)&&E.contains(x,ev.date))E.moveEvent(state,ev.id,p.id);
          else if(ev.planId===p.id&&E.contains(oldCurrent,ev.date)&&E.contains(next,ev.date))E.moveEvent(state,ev.id,next.id);
        }
      }else if(p.end!==x.end){
   const next=E.autoRange(nextStart,days);
   const newPlan={id:uid("plan-"),mode:"Auto",...next};
        state.plans.push(newPlan);
        for(const ev of state.events)if(ev.planId===p.id&&E.contains(p,ev.date)&&E.contains(newPlan,ev.date))E.moveEvent(state,ev.id,newPlan.id);
      }
      Object.assign(p,x);
    }else{if(state.plans.some(y=>y.start<=x.end&&x.start<=y.end))throw Error("These dates overlap an existing planning period. Edit that period instead.");state.plans.push(x);}
    state.plans.sort((a,b)=>a.start.localeCompare(b.start));
    state.selected=x.id;store("Planning period saved.");
  });
  const current=$("active-form");
  const update=()=>{
    const mode=current.elements.mode.value,start=current.elements.start.value;
    current.elements.end.readOnly=mode!=="Custom dates";
    if(mode!=="Custom dates"&&E.parseDay(start))current.elements.end.value=(mode==="Auto"?E.autoRange(start,days):E.periodRange(mode,start)).end;
  };
  current.elements.mode.addEventListener("change",update);current.elements.start.addEventListener("change",update);update();
}
function sessionRow(s={name:"",pax:0,hall:"",pack:"No drinks"}) {
  return `<div class="panel entry"><div class="field-grid">${field("sessionName","Session",s.name,"text",'list="session-options" placeholder="e.g. Dinner" maxlength="36" required')}
  ${field("sessionPax","Guests",s.pax,"number",'min="0" max="100000" step="1" required')}${field("sessionHall","Hall override",s.hall,"text",'list="hall-options" maxlength="65"')}
  ${sessionFields(s,select,E,field)}</div>${button("Remove session","remove-entry","","quiet danger")}</div>`;
}
const genericPlateType=itemId=>{
 const name=E.itemList(state).find(x=>x.id===itemId)?.name||"";
 return /^(thali|katori)$/i.test(name.trim())?name.trim().toLowerCase():"";
};
const availablePlateTypes=kind=>E.itemList(state).filter(x=>x.category===E.ACCESSORIES&&
 new RegExp("\\b"+kind+"\\b","i").test(x.name)&&!/^\s*(thali|katori)\s*$/i.test(x.name));
const plateTypeChoices=kind=>[["","Choose "+kind+" type"],...availablePlateTypes(kind).map(x=>[x.id,x.name]),["__other__","Other type (enter below)"]];
function extraRow(e={itemId:"",qty:1,hall:"",variant:""}) {
 const kind=genericPlateType(e.itemId),other=!!e.variant;
 return `<div class="panel entry unit-extra-row">
  <div class="unit-extra-main">
   ${fields(select("extraItem","Accessory",lookup(E.itemList(state).filter(x=>x.category===E.ACCESSORIES)),e.itemId)+
     field("extraQty","Qty",e.qty,"number",'min="1" step="1" required')+
     field("extraHall","Hall",e.hall,"text",'list="hall-options" maxlength="65"'))}
   ${button("Remove","remove-entry","","quiet danger unit-extra-remove")}
  </div>
  <div class="unit-extra-type" ${kind?"":"hidden"}>
   ${select("extraTypeSku","Thali / Katori type",kind?plateTypeChoices(kind):[["","Choose type"]],kind&&other?"__other__":"")}
   ${field("extraTypeText","Specify other type",e.variant||"","text",'maxlength="60" placeholder="Material / size / colour"')}
  </div>
 </div>`;
}
function syncExtraType(row,changedItem=false){
 if(!row)return;
 const kind=genericPlateType(row.querySelector('[name="extraItem"]')?.value||"");
 const holder=row.querySelector(".unit-extra-type"),choice=row.querySelector('[name="extraTypeSku"]'),custom=row.querySelector('[name="extraTypeText"]');
 if(!holder||!choice||!custom)return;
 if(changedItem){choice.innerHTML=options(kind?plateTypeChoices(kind):[["","Choose type"]],"");custom.value="";}
 holder.hidden=!kind;
 choice.required=!!kind;
 custom.hidden=!kind||choice.value!=="__other__";
 if(custom.closest("label"))custom.closest("label").hidden=custom.hidden;
 custom.required=!!kind&&choice.value==="__other__";
 custom.placeholder=kind?"Specify "+kind+" size, colour or material":"";
}
function readExtraRows(f){
 const ids=f.getAll("extraItem"),types=f.getAll("extraTypeSku"),other=f.getAll("extraTypeText");
 return ids.map((id,i)=>{
  const itemId=String(id),kind=genericPlateType(itemId),selection=String(types[i]||"");
  if(kind&&!selection)throw Error("Choose the "+kind+" type before adding it to Unit dispatch.");
  if(kind&&selection==="__other__"&&!String(other[i]||"").trim())throw Error("Specify the "+kind+" type / material / size.");
  if(kind&&selection!=="__other__"&&!availablePlateTypes(kind).some(x=>x.id===selection))throw Error("Choose a valid "+kind+" product type.");
  return {itemId:kind&&selection!=="__other__"?selection:itemId,qty:E.quantity(f.getAll("extraQty")[i]),hall:String(f.getAll("extraHall")[i]||"").trim(),variant:kind&&selection==="__other__"?String(other[i]).trim():""};
 }).filter(x=>x.itemId&&x.qty);
}

function sendEventToMenuStudio(e){
 if(!e?.id)return say("Select a Planning event first.");
 if(workspaceMode&&cfg.onEventTask){close();void cfg.onEventTask("menu",e).catch(error=>say(error.message));return;}
 const url=new URL("/",window.location.origin);
 url.searchParams.set("workspace","event-sheet");
 url.searchParams.set("planningEvent",e.id);
 url.searchParams.set("section","menu");
 window.location.assign(url.toString());
}
function eventDetails(e) {
  const venue=E.venueFor(state,e),tasks=cfg.eventTasks?.()||{};cfg.onSelectEvent?.({...e,venue:venue?.name||""});
  show(eventLabel(e),`${e.cclg?.routingUpdates?.length?'<p class="notice warning">CCLG routing changed. Notify Operations to reprint or review supplier updates.</p>'+(allowed("plan:edit")?button("Review supplier updates","email-cclg",e.id):""):""}<p>${html(dateText(e.date,true))} · ${html(e.title||"")}</p><p><strong>Co-Ordinator</strong> ${html(nameOf(state.people,e.plannerId))}<br><strong>Contact on the day</strong> ${html(contact(e))}</p>
  <h3>Sessions</h3>${table(["Session","Guests","Hall"],e.sessions.map(s=>`<tr>${td(html(s.name))}${td(s.pax)}${td(html(s.hall||e.hall||"—"))}</tr>`).join("")||empty("No sessions added.",3))}${profileHTML(venue)}
  <h3>Unit extras</h3>${e.extras.map(x=>`<p>${html(item(x.itemId)?.name)}${x.variant?" · "+html(x.variant):""} · ${x.qty}${x.hall?" · "+html(x.hall):""}</p>`).join("")||"<p>No extras.</p>"}
  <h3>Event actions</h3><div class="actions event-task-actions">${(tasks.event||!workspaceMode)?(e.id==="62e635a0-27ec-4410-879d-b458f17ccde4"&&String(e.no)==="3"&&e.date==="2030-02-05"&&e.title==="QA TEST 2412 · Proposal workflow · DO NOT BOOK"?button("Sample print studio","sample-print-studio",e.id,"primary"):"")+button("Pro Menu Studio","menu-studio",e.id)+button("Open Event Sheet","open-event-sheet",e.id,"primary")+button("Floor Plan","event-task",e.id+"|floor"):""}${tasks.packages&&canEditEvent(e)?button("Drinks Packages","event-task",e.id+"|packages"):""}${rights.staffView!==false?button("Staffing Planner","staffing",e.id):""}${tasks.finance?button("Open Event Account","event-task",e.id+"|finance"):""}${tasks.kitchen?button("Kitchen","event-task",e.id+"|kitchen"):""}${tasks.dispatch?button("Warehouse Dispatch","event-task",e.id+"|dispatch"):""}${tasks.print?button("Menu / Label Print Studio","event-task",e.id+"|print"):""}${canEditEvent(e)?button("Edit event","edit-event",e.id)+button("Upload event sheet","event-sheet",e.id)+(canCCLG(e)?button("Build CCLG PO","cclg",e.id)+button("Linen PO","match-cclg",e.id+"|Linen")+button("Furniture PO","match-cclg",e.id+"|Furniture")+button("Ice PO","match-cclg",e.id+"|Ice"):""):""}${(role==="OPM"||editOwn(e))&&cfg.plannerPO?button(e.po?"Open Drinks PO":"Create Drinks PO","po",e.id):""}${allowed("plan:manage")?button("Move to another plan","move",e.id):""}${rights.delete&&canEditEvent(e)?button("Remove event","remove",e.id,"danger"):""}</div>`);
}
function editEvent(existing) {
  if (existing?!canEditEvent(existing):!rights.add) return;
  const x=existing || E.blankEvent(uid("event-"),plan().id,PMode==="month"?month+"-01":plan().start,state.workflow);
  const people=[["","Not set"],...lookup(state.people)];
  const venueOptions=[["","Choose venue"],...lookup(state.venues.filter(v=>v.id===x.venueId||!v.archived&&(!v.temporary||v.registered))),...(!existing?[["__new_venue__","New / one-time venue"]]:[])];
  const body='<h3>01 · Booking</h3>'+fields((existing?"":select("event-plan","Assign new event to plan",[...(allowed("plan:manage")?[["auto","Automatically by event date"]]:[]),...state.plans.map(p=>[p.id,range(p)])],allowed("plan:manage")?"auto":x.planId))+field("no","Manual event number · blank uses automatic",x.manualNo?x.no:"","text",'maxlength="48"')+field("date","Event date",x.date,"date","required")+
   field("arrivalTime","Event arrival time",x.arrivalTime,"time")+field("title","Client / event name",x.title,"text",'maxlength="100"')+select("eventType","Event type",[["","Choose event type"],...EVENT_TYPES.map(t=>[t,t])],x.eventType||"")+select("venue","Venue",venueOptions,x.venueId,"required")+
   field("brideName","Bride name",x.brideName,"text",'maxlength="90"')+field("groomName","Groom name",x.groomName,"text",'maxlength="90"')+select("planner","Co-Ordinator",people,x.plannerId,role==="Planner"?"disabled":"")+field("hall","Default hall",x.hall,"text",'list="hall-options" maxlength="65"')+
   select("dayContact","Contact on the day · choose Co-Ordinator",people,x.dayContactId)+field("dayName","Day contact name",x.dayName,"text",'maxlength="80"')+
   field("dayPhone","Day contact phone",x.dayPhone,"tel",'maxlength="35"'))+
   '<datalist id="hall-options"></datalist><datalist id="session-options"><option>Breakfast</option><option>Lunch</option><option>Reception</option><option>Dinner</option><option>Hi Tea</option><option>Late Night Snack</option></datalist>'+
   (!existing?'<div id="new-venue-entry" hidden>'+field("newVenueName","Venue name","","text",'maxlength="150"')+newVenueRegistrationMarkup({fields:state.fields,hireTypes:E.HIRE,facilityStates:E.FACILITY_STATES,canRegister:rights.venueAdd===true})+'</div>':"")+
   `<div id="event-venue-details"></div>${bookingFields(x,field,select,fields)}<h3>03 · Meals and sessions</h3><div id="session-entries">${(x.sessions.length?x.sessions:[{name:"Dinner",pax:0,hall:"",pack:"No drinks"}]).map(sessionRow).join("")}</div>${button("+ Add session","add-session")}${allowed("unit:manage")?`<h3>Items to send from the unit</h3><div id="extra-entries">${x.extras.map(extraRow).join("")}</div>${button("+ Add accessory","add-extra")}`:""}`;
  form(existing?"Edit event":"Add event",body,f=>{
    const no=val(f,"no"),date=val(f,"date"),isNewVenue=!existing&&val(f,"venue")==="__new_venue__",venueId=isNewVenue?"":val(f,"venue");
    const newVenue=isNewVenue?{...readNewVenueRegistration($("active-form")),name:val(f,"newVenueName")}:null;
    if(!E.parseDay(date)||(!newVenue&&!byId(state.venues,venueId))||(newVenue&&!newVenue.name))throw Error("Enter an event date and venue.");
    if(no&&state.events.some(e=>e.id!==x.id&&e.date===date&&e.manualNo&&e.no.toLowerCase()===no.toLowerCase())) throw Error("That event number already exists for this date.");
    const read=(key,i)=>String(f.getAll(key)[i]??"").trim();
    const sessions=f.getAll("sessionName").map((n,i)=>({name:["Breakfast","Lunch","Reception","Dinner","Hi Tea","Late Night Snack"].find(x=>M.norm(x)===M.norm(n))||String(n).trim(),pax:E.quantity(read("sessionPax",i)),hall:read("sessionHall",i),...mealDraft(x,n,read,i)}));
    if(sessions.some(s=>!s.name||!E.PACKAGES.includes(s.pack)))throw Error("Complete each session or remove the unused row.");
    const extras=readExtraRows(f);
    const poChanged=JSON.stringify([x.date,x.venueId,x.hall,x.no,x.sessions,x.dayContactId,x.dayName,x.dayPhone,x.plannerId,x.arrivalTime||""])!==JSON.stringify([date,venueId,val(f,"hall"),no||x.no,sessions,val(f,"dayContact"),val(f,"dayName"),val(f,"dayPhone"),val(f,"planner"),val(f,"arrivalTime")]);
    const extraChanged=JSON.stringify(x.extras)!==JSON.stringify(extras);
    Object.assign(x,{no:no||x.no,manualNo:!!no,date,venueId,arrivalTime:val(f,"arrivalTime"),title:val(f,"title"),eventType:val(f,"eventType"),brideName:val(f,"brideName"),groomName:val(f,"groomName"),plannerId:role==="Planner"?x.plannerId:val(f,"planner"),hall:val(f,"hall"),dayContactId:val(f,"dayContact"),
      dayName:val(f,"dayName"),dayPhone:val(f,"dayPhone"),bookingPackage:val(f,"bookingPackage"),roomBilling:val(f,"roomBilling"),bookingRoom:val(f,"bookingRoom"),sessions,extras});
    if(!existing){
   const choice=val(f,"event-plan");
   if(newVenue){x.planId=choice==="auto"?"":choice;return store("Event and venue saved.",true,false,{event:x,newVenue,autoPlan:choice==="auto"});}
      x.planId=choice==="auto"&&allowed("plan:manage")?E.datePlan(state,date,[...state.events.map(y=>y.date),date],uid).id:choice;
      state.events.push(x);
    }else if(poChanged||extraChanged)E.markChange(x,poChanged);
    if(role!=="Planner")M.autoNumbers(state);
    const assigned=byId(state.plans,x.planId);
    store("Event saved."+(!E.contains(assigned,date)?" Its date falls outside the assigned plan’s date range.":""));
  });
  const current=$("active-form");
  bookingReview(current,x,api,rights);
  const update=()=>{
    const venue=byId(state.venues,current.elements.venue.value);
    const entry=$("new-venue-entry"),creating=!!entry&&current.elements.venue.value==="__new_venue__";
    if(entry){entry.hidden=!creating;current.elements.newVenueName.disabled=!creating;current.elements.newVenueName.required=creating;updateNewVenueRegistration(current,creating);}
    $("hall-options").innerHTML=(venue?.halls||[]).map(h=>`<option value="${html(h)}"></option>`).join("");
    $("event-venue-details").innerHTML=profileHTML(venue);
  };
  const fill=()=>{const p=byId(state.people,current.elements.dayContact.value);if(p){current.elements.dayName.value=p.name; current.elements.dayPhone.value=p.phone;}};
  current.elements.venue.addEventListener("change",update);
  current.querySelector("[data-new-venue-mode]")?.addEventListener("change",update);
  current.elements.dayContact.addEventListener("change",fill);
  current.elements.planner.addEventListener("change",()=>{if(!current.elements.dayName.value||current.elements.dayContact.value===x.plannerId){current.elements.dayContact.value=current.elements.planner.value;fill();}});
  update();
}
function newFivePlan(start){
 if(!allowed("plan:manage")||!E.parseDay(start))return;
 const end=E.addDays(start,6);
 if(state.plans.some(p=>p.start<=end&&p.end>=start))return say("An existing planning period overlaps this week. Select the existing planning period in the monthly or 5-week view.");
 if(!confirm("Create planning period "+range({start,end})+"?"))return;
 const p={id:uid("plan-"),mode:"Mon–Sun",start,end,fixed:true};state.plans.push(p);state.selected=p.id;store("Planning period created.",false);
}
function moveToFivePlan(e,target){
 if(!allowed("plan:manage")||!canEditEvent(e)||!target||e.planId===target.id||busy)return;

 if(selectedRows().includes(e))return movePicked(selectedRows(),target);
 if(!confirm("Move event to "+range(target)+"? Actual event date "+dateText(e.date,true)+" stays unchanged. Review stock and dispatch for both periods."))return;
 E.moveEvent(state,e.id,target.id);state.selected=target.id;store("Event moved. Actual event date unchanged.",false);
}
function move(e) {
  if(!allowed("plan:manage"))return;
  if(state.plans.length<2){say("Create another plan before moving an event.");return;}
  form("Move "+eventLabel(e),fields(select("plan","Planning period",state.plans.map(p=>[p.id,range(p)]),e.planId))+
    "<p>The event date and linked drafts stay the same. Stock totals move with the event. Printed unit sheets may need reprinting.</p>",
    f=>{E.moveEvent(state,e.id,val(f,"plan"));store("Event moved without changing its event date.");},{save:"Move event"});
}
function agencyName(staff){return byId(state.teams,staff.teamId)?.name||"";}


function additionalManagerRow(entry={}){
 const people=state.managers||[];
 return `<div class="entry additional-manager-row staff-person-row">
 <input type="hidden" name="managerFinanceId" value="${html(entry.financeExtraId||"")}"><input type="hidden" name="managerFinanceRevision" value="${html(entry.financeExtraRevision||"")}">
 <strong>${entry.financeExtraId?"Extra Event Manager":"Event Manager"}</strong>
 ${select("additionalManagerId","Agency / independent Event Manager",[["","Choose manager"],...people.map(m=>[m.id,m.name+" · "+(byId(state.teams,m.agencyId)?.name||m.agency||"Independent")])],entry.managerId||"")}
 ${select("additionalManagerShift","Pay shift",["Single","Double"],entry.managerShift||"Single")}
 ${entry.financeExtraId?`<small>Linked Finance allocation</small>`:button("Remove","remove-entry")}</div>`;
}



const staffGroup=role=>["Bar staff","Mixologist"].includes(E.canonicalStaffRole(role))?"bar":role==="Kitchen Porter"?"kitchen":role==="Floor waiter"?"floor":"other";
function agencyChoices(id,role){
 const eligible=role?state.teams.filter(t=>M.agencySupportsRole(t,role)):state.teams;
 return [["","Unassigned"],...lookup(eligible),...(id&&!byId(eligible,id)?[[id,(byId(state.teams,id)?.name||id)+" · existing allocation (review role)"]]:[])];
}
function roleAgency(staff,role){
 if(Object.hasOwn(staff.roleAgencies||{},role))return staff.roleAgencies[role];
 const existing=role==="Bar staff"?staff.roleAgencies?.Bartender:"";
 if(existing)return existing;
 const assigned=byId(state.staffRecords||[],E.staffAssignment(staff,role));
 const eligible=t=>M.agencySupportsRole(t,role);
 if(assigned&&!M.roleFits(role,assigned.role))return "";
 const agency=byId(state.teams,assigned?.agencyId||E.staffAssignment(staff,role))||state.teams.find(t=>assigned?.agency&&M.norm(t.name)===M.norm(assigned.agency));
 return agency&&eligible(agency)?agency.id:"";
}

function financeStaffRows(e){
 const demand=(e.financeExtraDemand||[]).filter(x=>x.target==="Staffing"&&liveShiftRoles.includes(x.key.slice(6)));
 const saved=e.financeStaffShifts||[];
 return [...demand.map(x=>{
  const existing=saved.find(r=>r.financeExtraId===x.extraId),role=x.key.slice(6);
  return existing?{...existing,financeStatus:x.status,financeChanged:existing.financeExtraRevision!==x.revision||existing.count!==x.quantity||existing.role!==role,latest:x}:{role,count:x.quantity,label:"Post-contract extra",description:x.name,financeExtraId:x.extraId,financeExtraRevision:x.revision,financeStatus:x.status};
 }),...saved.filter(r=>!demand.some(x=>x.extraId===r.financeExtraId)).map(r=>({...r,financeChanged:true,financeStatus:r.cancelled?"Cancellation confirmed":"Source unavailable / cancelled"}))];
}
function financeManagerRows(e){
 const saved=e.staffing?.managerAssignments||[],out=saved.map(r=>({...r,...(r.financeExtraId?{financeStatus:(e.financeExtraDemand||[]).some(x=>x.extraId===r.financeExtraId&&x.revision===r.financeExtraRevision&&x.status==="Confirmed")?"Confirmed":"Source requires review"}:{})}));
 for(const x of (e.financeExtraDemand||[]).filter(x=>x.target==="Staffing"&&x.key==="staff:Event Manager"&&x.status==="Confirmed")){
  const remaining=Math.min(20-out.length,Math.max(0,x.quantity-out.filter(r=>r.financeExtraId===x.extraId).length));
  for(let i=0;i<remaining;i++)out.push({managerId:"",managerShift:defaultPayShift(e),financeExtraId:x.extraId,financeExtraRevision:x.revision,financeStatus:"Choose manager"});
 }
 return out;
}
function staffingControls(e) {
 const s=e.staffing,roles=E.staffRoles(s);
 const shifts=[...(e.waiterShifts||[]).map(x=>({...x,role:"Floor waiter"})),...(e.barShifts||[]).map(x=>({...x,role:E.canonicalStaffRole(x.role||"Bar staff")})),...(e.specialShifts||[])];
 const grouped=roles.filter(k=>liveShiftRoles.includes(k)).map(k=>{
   const i=roles.indexOf(k),kind=Object.keys(M.staffingRoles).find(key=>M.staffingRoles[key]===k);
   const label=staffRoleLabel(k),count=E.staffCount(s,k),agency=roleAgency(s,k);
   const saved=shifts.filter(x=>x.role===k);
   const required=kind&&!count&&!s.countReview?.[kind]?"":count;
   const suggested=kind&&required===""?M.staffingSuggestions(state,{...e,sessions:e.sessions||[]})[kind]?.count:null;
   const primary={role:k,index:i,kind,label,required,agency,hidden:staffGroup(k)==="other"&&!count&&!saved.length&&!agency&&!suggested&&!(k==="Wine waiter"&&M.wineStaffingSuggestion(state,e).required)};
   const initial=saved[0]||{...staffTimeSuggestion(e,k,required===""?suggested:required),role:k,agencyId:agency};
   return {group:staffGroup(k),markup:staffShiftRow(initial,primary,saved.length?"saved":"pending"),extra:saved.slice(1).map(x=>staffShiftRow(x,null,"saved")).join("")};
 });
 return '<div class="staff-compact-header"><input type="hidden" name="agency" value="'+html(s.teamId||"")+'">'+
   select("status","Staffing status",workflowOptions("staffing",s.status),s.status)+'</div>'+
   '<div class="staff-people"><div class="staff-person-head"><strong>Role</strong><strong>Assigned person / agency</strong><strong>Pay shift</strong><span></span></div><div class="entry additional-manager-row staff-person-row"><strong>Co-Ordinator</strong>'+
   (role==="OPM"?select("staffingPlanner","Co-Ordinator",[[ "", "Use assigned Co-Ordinator · "+nameOf(state.people,e.plannerId)],...lookup(state.people)],s.plannerPay&&!s.plannerPay.useAssigned?s.plannerPay.plannerId:"",'aria-label="Staffing Planner"')+
   select("plannerPayShift","Pay shift",[["","Select shift"],"Single","Double"],s.plannerPay&&(!s.plannerPay.useAssigned||s.plannerPay.plannerId===e.plannerId)?s.plannerPay.shift:e.plannerId?defaultPayShift(e):"",'aria-label="Co-Ordinator pay shift"'):'<span>'+html(nameOf(state.people,s.plannerPay&&!s.plannerPay.useAssigned?s.plannerPay.plannerId:e.plannerId))+'</span><span>'+html(s.plannerPay?.shift||"—")+'</span>')+'</div>'+
   '<div class="entry additional-manager-row staff-person-row"><strong>Event Manager</strong>'+select("manager","Event Manager",[["","Choose manager"],...lookup(state.managers||[])],s.managerId,'aria-label="Event manager"')+
   select("managerShift","Pay shift",["Single","Double"],s.managerId?s.managerShift||defaultPayShift(e):defaultPayShift(e),'aria-label="Manager shift"')+'<span id="manager-rate" class="muted" aria-live="polite"></span></div>'+
   '<div id="additional-event-managers">'+financeManagerRows(e).map(additionalManagerRow).join("")+'</div>'+(s.chefAssignments?.length?s.chefAssignments:[{}]).map(x=>'<div class="staff-person-row"><strong>Chef</strong><span>'+html(x.count?[x.name,nameOf(state.teams,x.agencyId||s.teamId),x.count+" staff"].filter(Boolean).join(" · "):"Not assigned")+'</span><span>'+html(x.shift||"—")+'</span><small>Kitchen</small></div>').join("")+'</div><div class="staff-person-actions">'+button("+ Add Event Manager","add-event-manager",e.id)+(role==="OPM"?button("+ Add Chef","add-chef",e.id):"")+'</div><section id="staff-chef-editor" class="staff-chef-editor" hidden></section>'+
   '<p class="muted">Chef and Kitchen Porter allocations are maintained separately in Kitchen Staffing.</p>'+

   '<p class="muted"><span class="staff-inline-key staff-suggested-key">Calculated (italic)</span> · <span class="staff-inline-key staff-saved-key">Saved / edited</span> · Shift qty · Expand Target for role total.</p>'+
   '<div class="staff-live-table-wrap"><table class="staff-live-table"><thead><tr>'+["Shift / Role","Staff","Opening","Closing","Break (min)","Labour hrs","Description","Floor Staff/Agency",""].map(x=>'<th scope="col">'+html(x)+'</th>').join("")+'</tr></thead>'+
   [["floor","Floor staff","+ Add shift"],["bar","Bar staff","+ Add bar shift"],["other","Other / Co-Ordinator-arranged roles",""]].map(([group,label,add])=>
    '<tbody class="staff-group"><tr class="staff-group-heading"><th colspan="9">'+label+' '+(group==="other"?'<select data-add-other-role aria-label="Add required role" style="border:0;background:transparent">'+options([["","Add role…"],...liveShiftRoles.filter(r=>staffGroup(r)==="other").map(r=>[r,staffRoleLabel(r)])],"")+'</select>':button(add,"add-staff-shift",e.id+"|"+group))+'</th></tr>'+grouped.filter(r=>r.group===group).map(r=>r.markup).join("")+(group==="floor"?'<tr data-floor-inline-control hidden><td colspan="9"><button type="button" data-use-floor-batches class="quiet">Use suggested floor shifts</button> <small data-floor-inline-note></small></td></tr>':"")+'</tbody><tbody id="staff-allocation-'+group+'">'+grouped.filter(r=>r.group===group).map(r=>r.extra).join("")+'</tbody>').join("")+
   (financeStaffRows(e).length?'<tbody class="staff-group"><tr class="staff-group-heading"><th colspan="9">Post-contract staff · separate labour</th></tr>'+financeStaffRows(e).map(r=>staffShiftRow(r,null,r.start&&r.end?"saved":"pending")).join("")+'</tbody>':"")+
   '<tfoot><tr><td colspan="5">Floor hrs / Bar hrs / Standard hrs / Other hrs / Finance extra hrs</td><td colspan="4"><strong id="staff-live-totals" aria-live="polite">0 / 0 / 0 / 0 / 0 hrs</strong></td></tr></tfoot></table></div>';
}
function bindStaffingControls(frm){
  function managers(){
    const stored=frm.elements.manager.value,choices=state.managers||[];
    frm.elements.manager.innerHTML=options([["","Choose manager"],...choices.map(m=>[m.id,m.name+" · "+(byId(state.teams,m.agencyId)?.name||m.agency||"Independent")])],stored);
    showRate();
  }
  function showRate(){
    const m=byId(state.managers||[],frm.elements.manager.value),shift=frm.elements.managerShift.value;
    const cost=shift==="Double"?m?.doubleShiftRate:m?.singleShiftRate;
    $("manager-rate").textContent=!m||role!=="OPM"?"":"Rate "+displayMoney(cost);
  }
  frm.elements.agency.addEventListener("change",managers);
  frm.elements.manager.addEventListener("change",showRate);
  frm.elements.managerShift.addEventListener("change",showRate);
  frm.elements.staffingPlanner?.addEventListener("change",()=>{frm.elements.plannerPayShift.value=frm.elements.staffingPlanner.value||event(frm.dataset.staffEventId)?.plannerId?defaultPayShift(event(frm.dataset.staffEventId)):"";});
  managers();
}
function po(e,{applyLatest=false}={}){
  if(!allowed("po:view")&&!(editOwn(e)&&cfg.plannerPO))return;
  if(e.po?.status==="Deleted"){say("This linked PO was deleted. Restore it in Stored POs before reopening it.");return;}
  if(workspaceMode&&typeof cfg.onOpenPO==="function"){
    close();
    Promise.resolve(cfg.onOpenPO(e,{applyLatest})).catch(error=>say("Cannot open the linked PO: "+error.message));
    return;
  }
  const query=new URLSearchParams({planningEvent:e.id});
  if(applyLatest)query.set("planningMode","apply");
  location.href="/?"+query.toString();
}
const stockQty=n=>new Intl.NumberFormat("en-GB",{maximumFractionDigits:3}).format(n);
const sourceLabel=source=>source==="Unit"||source==="warehouse-alc"||source==="Warehouse / Unit"?"Raga-Unit":source.startsWith("vendor:")?state.suppliers.find(v=>v.id==="vendor-"+source.slice(7))?.name||source:source;
function stockTable(p,rows,{editable=true,eventIds=null,actions=false,compact=false}={}){
  const es=E.eventList(state,p).filter(e=>(!eventIds||eventIds.has(e.id))&&(actions||rows.some(r=>r.eventNeeds[e.id])));
  const heads=["Item",...es.map(e=>{
    const caption=`<strong>${html(eventLabel(e))}</strong><span class="sub">${html(dateText(e.date))}</span>`;
    if(compact)return `<strong title="${html(eventLabel(e))}">${html((E.venueFor(state,e)?.shortCode||venueCode(E.venueFor(state,e)?.name)))} · ${html(e.no)}</strong><span class="sub">${html(dateText(e.date))}</span>`;
    if(!actions)return caption;
    if(!e.po||e.po.status==="Deleted")return caption+`<div class="stock-event-actions">${button(e.po?"Check saved PO":"Create PO","drinks-package",e.id)}</div>`;
    return caption+`<span class="sub">${html(e.po.number)} · Rev ${e.po.revision}</span><div class="stock-event-actions">${e.po.status!=="Needs review"?button("Allocate","allocate-stock",e.id):""}${button("Open PO","po",e.id)}${printButton("Print PO","print-stock-po",e.id)}</div>`;
  }),"Week required","Warehouse stock","Order to unit / shortage","Direct to venues"];
  const categories=[...new Set(rows.map(r=>E.stockCategory(r.item.category)))];
  const rowsHTML=categories.map(category=>`<tr class="section"><td colspan="${heads.length}">${html(category)}</td></tr>`+
    rows.filter(r=>E.stockCategory(r.item.category)===category).map(r=>`<tr>${td(`<b>${html(r.item.name)}</b><span class="sub">${html(units(r.item))}</span>`)}
    ${es.map(e=>{
   const n=r.eventNeeds[e.id],source=Object.values(r.sourceNeeds?.[e.id]||{});
   const detail=source.map(x=>`<span class="sub">${html(sourceLabel(x.source)+" · "+labelQty(x.qty,x))}</span>`).join("");
   return td(n?`<b>${stockQty(n.qty)}</b>${detail}`:"—","num");
    }).join("")}
    ${td(stockQty(r.required),"num")}${td(!E.countsStock(r.item)?'<span class="sub">Unit dispatch · no stock count</span>':editable?`<input data-stock="${html(r.item.id)}" type="number" min="0" max="1000000" step="1" value="${r.stock??""}" placeholder="Not counted" aria-label="${html(r.item.name)} stock">`:r.stock??"Not counted","compact")}
    ${td(!E.countsStock(r.item)?"—":r.unit&&r.stock===null?"Count stock":stockQty(r.topup),"num")}${td(stockQty(r.direct),"num")}</tr>`).join("")).join("");
  return `<div class="grid"><table class="wide stock-grid"><thead><tr>${heads.map(h=>`<th scope="col">${h}</th>`).join("")}</tr></thead><tbody>${rowsHTML||empty("No saved PO items in this plan.",heads.length)}</tbody></table></div>`;
}
function stockNavigation(){
  return '<nav class="tools" aria-label="Stock and unit control">'+button("Stock requirements","tab","Stock",tab==="Stock"?"primary":"")+button("Blue Zone dispatch","tab","Dispatch",tab==="Dispatch"?"primary":"")+'</nav>';
}
function stockView(){
  const p=plan(),rows=E.weeklyAllocation(state,p),events=E.eventList(state,p);
  const pending=events.filter(e=>!e.po||e.po.status==="Deleted").length;
  return `<div class="bar"><h1>Stock and order requirements</h1><div class="tools">
    <label>Planning period <select id="active-plan">${options(state.plans.map(x=>[x.id,range(x)]),p.id)}</select></label>
    ${button("Find warehouse matches","stock-recommend","","primary")}${button("Alcohol inventory","alcohol-stock")}${printButton("Print stock and order requirements","print-stock-requirements")+printButton("Print order-to-Unit shortages","print-shortages")}</div></div>
  <p class="notice">Saved PO quantities appear under each event. ${pending?pending+" event"+(pending===1?" has":"s have")+" no saved PO. ":""}Count only water, juices, soft drinks and mixers, alcohol, syrups and purées, then choose Find warehouse matches. Ice, garnishes and service equipment are dispatched without stock counts.</p>
  ${table(["Event","Venue","Purchase order","Unit dispatch","Next action"],events.map(e=>`<tr>${td(html(e.no))}${td(html(E.venueFor(state,e)?.name))}${td(flag(e.po?.status||"Not created"))}${td(flag(e.dispatch||"To prepare"))}${td(!e.po?button("Create PO","drinks-package",e.id):button("Review PO","drinks-package",e.id)+" "+button("Open unit sheet","event-dispatch",e.id))}</tr>`).join("")||empty("No events this week.",5))}
  ${stockTable(p,rows,{actions:true})}
  <p class="muted">Weekly totals are in the warehouse units shown beside each item. Event details show the actual packs for each destination. Direct deliveries bypass warehouse stock. Blank stock means not counted for drinks only. Garnishes, ice, thali, katori, bowls, ramekins, glasses, tubs and other reusable service equipment stay on the Unit dispatch list without stock-level requests or shortages.</p>`;
}
function suggestStock(){
 const matches=E.stockMatch(state,plan()),overall=matches.filter(m=>m.scope==="All drinks PO items"),groups=matches.filter(m=>m.scope!=="All drinks PO items");
 const summary=rows=>table(["Event","Coverage","Stock checked","Review"],rows.map(m=>`<tr>${td(html(eventLabel(m.event)+(m.scope==="All drinks PO items"?"":" · "+m.scope)))}
  ${td(Math.round(m.score*100)+"%","num")}${td(m.known+" of "+m.lines+" lines counted")}${td(button("Review suggested allocation","use-stock-match",m.event.id+"|"+m.scope))}</tr>`).join("")||empty("No eligible match. Count warehouse stock for the saved PO items first.",4));
 show("Warehouse matches · "+range(plan()),`<p>Recommendations use counted stock left after reserving existing warehouse allocations for other events. Uncounted items do not increase coverage. Review the proposed quantities before saving.</p>
 <h3>Best event matches</h3>${summary(overall.slice(0,5))}<h3>Best matches by category</h3>${summary(groups.slice(0,12))}`);
}
function allocateStock(e,preset={}){
 if(!allowed("po:edit")||!e?.po?.id)return;
 if(["Deleted","Needs review"].includes(e.po.status)){say("Open and review this event’s PO before changing allocations.");return;}
 const rows=E.routeRows(e),week=new Map(E.weeklyAllocation(state,plan()).map(r=>[r.item.id,r]));
 if(!rows.length){say("This PO has no lines that can be moved between destinations.");return;}
 const body=table(["Category and item","Saved total","Warehouse stock free for this event","Warehouse quantity","Direct destination","Direct quantity"],rows.map((r,i)=>{
  const unit=r.packs.Unit,allocation=week.get(r.item.id);
  const free=allocation?.stock==null?null:Math.max(0,Math.floor(allocation.stock-Math.max(0,allocation.unit-(allocation.by[e.id]?.qty||0))));
  return `<tr data-allocation-row="${i}">${td(`<b>${html(r.item.name)}</b><span class="sub">${html(r.group+" · "+units(r.item))}</span>`)}
  ${td(stockQty(r.totalBase/unit.factor)+" "+html(r.item.unit),"num")}
  ${td(free===null?"Not counted":free,"num")}
  ${td(`<input aria-label="${html("Warehouse quantity for "+r.item.name)}" name="w${i}" type="number" min="0" max="${Math.floor(r.totalBase/unit.factor)}" step="1" required value="${preset[r.id]??r.warehouseQty}">`,"compact")}
  ${td(`<select aria-label="${html("Direct destination for "+r.item.name)}" name="s${i}">${options([["Supplier","Champers"],["Majestics","Majestics"]],r.directSource)}</select>`,"compact")}
  ${td(`<span data-direct="${i}"></span>`,"num")}</tr>`;
 }).join(""),"wide allocation-grid");
 const groups=["All items",...new Set(rows.map(r=>r.group))];
 form("Allocate PO · "+eventLabel(e),`<p>Each line keeps its total quantity. Enter how many warehouse packs to send and pick a supplier for the remainder. Quantities over counted stock appear as shortages unless they are garnishes, which are warehouse-only and cannot be moved here.</p>
 <div class="tools">${select("allocationGroup","Apply bulk change to",groups,"All items")}<button type="button" id="route-all-unit">Entire quantity from Warehouse</button><button type="button" id="route-all-direct">Entire quantity direct</button></div>
 <p id="allocation-bulk-note" class="muted" aria-live="polite"></p>${body}<label>Amendment reason (required for protected Drinks POs)<input name="amendmentReason" maxlength="500"></label><label><input type="checkbox" name="confirmAmendment"> Confirm revised PO; existing suppliers may receive amendment notifications</label>`,async f=>{
  const routingChanges={};
  for(const [i,r] of rows.entries()){
    const warehouseQty=Number(val(f,"w"+i)),directSource=val(f,"s"+i);
    if(warehouseQty===r.warehouseQty&&directSource===r.directSource)continue;
    if(!E.canRoute(r,warehouseQty,directSource))throw Error("Check whole destination packs for "+r.item.name+".");
    routingChanges[r.id]={warehouseQty,directSource};
  }
  if(!Object.keys(routingChanges).length)throw Error("Change at least one quantity or destination.");
  busy=true;document.body.setAttribute("aria-busy","true");
  const selected=state.selected;
  try{
    const result=await api("/api/po/orders/"+encodeURIComponent(e.po.id)+"/routing",{eventId:e.id,expectedRevision:e.po.revision,changes:routingChanges,amendmentReason:val(f,"amendmentReason"),confirmAmendment:f.get("confirmAmendment")==="on"});
    changes?.postMessage("po-updated");
    close();
    try{load(await api(),selected);render();say(result.routingAlert||("PO "+result.order.number+" updated to revision "+result.order.revision+"."));}
    catch{say("PO "+result.order.number+" saved. Reload Planning to see its latest quantities.");}
  }catch(error){failure(error.message);}
  finally{busy=false;document.body.removeAttribute("aria-busy");}
 },{save:"Save allocation to PO"});
 const frm=$("active-form");
 function update(){
   rows.forEach((r,i)=>{
   const w=Number(frm.elements["w"+i].value),source=frm.elements["s"+i].value,d=r.packs[source],output=frm.querySelector('[data-direct="'+i+'"]');
     output.textContent=E.canRoute(r,w,source)?((r.totalBase-w*r.packs.Unit.factor)/d.factor)+" × "+d.unit:"Check pack size";
   const allocation=week.get(r.item.id),free=allocation?.stock==null?null:Math.max(0,Math.floor(allocation.stock-Math.max(0,allocation.unit-(allocation.by[e.id]?.qty||0))));
   if(free!==null&&Number.isFinite(w)&&w>free){output.textContent+=" · Warehouse stock short by "+(w-free)+"; allocation retained.";output.classList.add("warning");}else output.classList.remove("warning");
   });
 }
 const bulk=toUnit=>{
   const group=frm.elements.allocationGroup.value;
   let skipped=0;
   rows.forEach((r,i)=>{
    if(group!=="All items"&&r.group!==group)return;
    const qty=toUnit?r.totalBase/r.packs.Unit.factor:0,source=frm.elements["s"+i].value;
    if(E.canRoute(r,qty,source))frm.elements["w"+i].value=qty;
    else skipped++;
   });
   $("allocation-bulk-note").textContent=skipped?skipped+" item"+(skipped===1?" was":"s were")+" left unchanged because of pack sizes.":"Quantities updated below. Save to update the PO.";
   update();
 };
 frm.addEventListener("input",update);frm.addEventListener("change",update);
 $("route-all-unit").addEventListener("click",()=>bulk(true));$("route-all-direct").addEventListener("click",()=>bulk(false));
 update();
}
function alcoholStock(){
  const p=plan(),rows=E.weeklyAllocation(state,p).filter(r=>r.item.category==="Alcohol");
  show("Alcohol inventory · "+range(p),stockTable(p,rows)+`<div class="actions">${printButton("Print alcohol inventory","print-alcohol-stock")}</div>`);
}
function printStockRequirements(){
 const p=plan(),rows=E.weeklyAllocation(state,p),events=E.eventList(state,p).filter(e=>rows.some(r=>r.eventNeeds[e.id]));
 if(!events.length)return say("No saved stock requirements to print.");
 const pages=[];
 for(let i=0;i<events.length;i+=6)pages.push(events.slice(i,i+6));
 $("print-area").innerHTML=pages.map((g,i)=>`<section class="print-page stock-print"><h2>Stock and order requirements</h2><p>${html(range(p))} · ${i+1}/${pages.length} · totals for the whole week</p>
 ${stockTable(p,rows,{editable:false,eventIds:new Set(g.map(e=>e.id)),compact:true})}<p class="stock-legend">${g.map(e=>html((E.venueFor(state,e)?.shortCode||venueCode(E.venueFor(state,e)?.name))+" "+e.no+" · "+eventLabel(e))).join(" | ")}</p></section>`).join("");
 if(workspaceMode)document.body.classList.add("printing-planning");
 try{window.print();}finally{document.body.classList.remove("printing-planning");}
}
function printAlcoholStock(){
  const p=plan(),rows=E.weeklyAllocation(state,p).filter(r=>r.item.category==="Alcohol");
  if(!rows.length){say("No alcohol lines in this planning period.");return;}
  const es=E.eventList(state,p).filter(e=>rows.some(r=>r.eventNeeds[e.id])), pages=[];
  for(let i=0;i<es.length;i+=6)pages.push(new Set(es.slice(i,i+6).map(e=>e.id)));
  $("print-area").innerHTML=pages.map((eventIds,i)=>`<section class="print-page"><h2>Alcohol inventory</h2><p>${html(range(p))}${pages.length>1?` · Event group ${i+1}/${pages.length} · totals are for the whole week`:""}</p>${stockTable(p,rows,{editable:false,eventIds,compact:true})}</section>`).join("");
  window.print();
}

const dispatchVenueCode=name=>{
 const words=String(name||"Venue").match(/[A-Za-z0-9]+/g)||[];
 return words.length>1?words.map(word=>word[0]).join("").slice(0,4).toUpperCase():
  (words[0]||"VEN").slice(0,3).toUpperCase();
};
const dispatchColumnLabel=e=>{
 return String(e.no||e.id||"—").slice(0,12)+" · "+(E.venueFor(state,e)?.shortCode||dispatchVenueCode(E.venueFor(state,e)?.name))+" · "+String(e.date||"").slice(8,10)+"/"+String(e.date||"").slice(5,7);
};
function matrix(es,rows,showTotal=true,compact=false,printColumns=false) {
  const body=[];
  for(const group of E.CATEGORIES){
    const included=rows.filter(r=>r.item.category===group&&es.some(e=>r.by[e.id]));
    if(!included.length)continue;
    body.push(`<tr class="section"><td colspan="${es.length+(showTotal?2:1)+(printColumns?1:0)}">${html(group)}</td></tr>`);
    for(const r of included){
   const cells=es.map(e=>{
   const q=r.by[e.id];if(!q)return td("—","num");
   const stock=!E.countsStock(r.item)?"":q.topup===null?"Stock not counted":q.topup>0?labelQty(q.topup,r.item)+" still due in":"";
   return td(`<b>${html(labelQty(q.qty,r.item))}</b>${q.halls.map(x=>`<span class="sub">${html(x.hall+" · "+x.qty)}</span>`).join("")}${stock?`<span class="sub">${html(stock)}</span>`:""}`,"num");
      });
      body.push(`<tr>${td(`<b>${html(r.item.name)}</b>${printColumns?"":`<span class="sub">${html(units(r.item))}</span>`}`)}${printColumns?td(html(units(r.item))):""}${cells.join("")}${showTotal?td(html(labelQty(es.reduce((s,e)=>s+(r.by[e.id]?.qty||0),0),r.item)),"num"):""}</tr>`);
    }
  }
  return table(["Product name",...(printColumns?["Unit"]:[]),...es.map(e=>compact?dispatchColumnLabel(e):`${eventLabel(e)} · ${dateText(e.date)}`),...(showTotal?["Total to load"]:[])],body.join("")||empty("Nothing is ready to leave the unit.",es.length+(showTotal?2:1)+(printColumns?1:0)),"matrix blue-zone-matrix");
}

const isYellowDispatchRow=r=>{
 const category=String(r.item?.category||"").toLowerCase(),name=String(r.item?.name||"").toLowerCase();
 if(/\b(accessor|equipment|cclg)\b/.test(category)&&/\b(wooden (?:katoris?|plates?|spoons?|cones?|cups?|shot cups?|cocktail sticks?)|bamboo boats?|hot towels?|silver spoons?|shot glasses?|cocktail sticks?|newspaper cones?|special trays?|rectangular trays?|round trays?|square trays?|serving slates?)\b/.test(name))return true;
 if(/\b(glassware|glasses|glass ware)\b/.test(category)||/\b(martini|whisky tumbler|cocktail glasses|mocktail glasses|wine glass|champagne glass|shot glasses|slimjim|hurricane glass|jaggerbomb glass)\b/.test(name))return false;
 return /^(tea|coffee|cream)$/.test(category)||/\b(tea bags?|tea\s*\/\s*coffee|coffee powder|coffee flask|hot water urn|double\/whip cream|coconut cream)\b/.test(name);
};
const dispatchRows = (p=plan()) => E.weeklyAllocation(state,p,{readyOnly:true}).filter(r=>r.unit&&!isYellowDispatchRow(r));
function unitEquipmentShortageNotice(p,limitEvents=null){
 const alerts=E.unitInventoryAlerts(state,p).filter(x=>!limitEvents||Object.keys(x.byEvent).some(id=>limitEvents.has(id)));
 const eventIds=new Set(E.eventList(state,p).map(e=>e.id));
 const unmatched=(state.financeInventory?.unmatched||[]).filter(x=>eventIds.has(x.eventId)&&(!limitEvents||limitEvents.has(x.eventId)));
 const review=unmatched.length?'<div class="notice warning">Finance extras · stock review: '+html(unmatched.map(x=>x.name+" · "+x.reason).join(" / "))+'</div>':"";
 if(!alerts.length)return review;
 const lines=alerts.map(x=>`<li><strong>${html(x.name)}</strong> · required ${html(x.required)} pcs · Unit inventory ${html(x.available)} pcs · <strong>short ${html(x.shortage)} pcs</strong></li>`).join("");
 return review+`<div class="notice warning unit-inventory-shortages" role="alert"><strong>Unit equipment shortage · weekly total</strong><ul>${lines}</ul><small>Only products with an inventory quantity entered in Products are checked.</small></div>`;
}
function dispatchView() {
  const p=plan(),rows=dispatchRows(p),es=E.eventList(state,p).filter(e=>rows.some(r=>r.by[e.id]));
  const pages=[];for(let i=0;i<es.length;i+=6)pages.push(es.slice(i,i+6));
  return `<div class="bar"><div><h1>Blue Zone Dispatch</h1><strong>${html(range(p))}</strong></div><div class="tools">${button("Prepare unit sheets","prepare","","primary")}${printButton("Print weekly matrix","print-matrix")}${printButton("Print all event sheets","print-all")}</div></div>
   <p class="notice">Saved Drinks PO Warehouse lines (including editable drafts), saved CCLG Warehouse items and approved event accessories feed this Blue Zone directly. No separate Warehouse Word PO is required. Review and prepare this internal dispatch sheet before printing. Supplier-routed items remain on their own supplier POs.</p>
   ${unitEquipmentShortageNotice(p)}
   ${pages.map((g,i)=>`<section class="blue-zone-group"><h2>Events ${i*6+1}–${i*6+g.length} of ${es.length}</h2>${matrix(g,rows,true,true)}</section>`).join("")}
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
  for(let i=0;i<selected.length;i+=6)chunks.push(selected.slice(i,i+6));
  $("print-area").innerHTML=kind==="matrix"?chunks.map((g,i)=>`<section class="print-page">${title("Blue Zone weekly packing matrix"+(chunks.length>1?" · "+(i+1)+"/"+chunks.length:""))}${unitEquipmentShortageNotice(p,new Set(g.map(e=>e.id)))}${matrix(g,rows,true,true,true)}<p class="stock-legend">${g.map(e=>html((E.venueFor(state,e)?.shortCode||venueCode(E.venueFor(state,e)?.name))+" "+e.no+" · "+eventLabel(e))).join(" | ")}</p></section>`).join(""):selected.map(x=>`<section class="print-page">${title("Blue Zone · "+eventLabel(x))}${unitEquipmentShortageNotice(p,new Set([x.id]))}${matrix([x],rows,false,true,true)}</section>`).join("");
  window.print();
}
function venueView(){return `<div class="bar"><h1>Venue</h1>${button("Open Venue Profiles","open-venue-profiles")}</div><p>Venue management has moved to the Venue module.</p>`;}
function share(){
  const url=new URL("/planning.html",location.origin);url.searchParams.set("plan",plan().id);
  show("Share this planning period",`<p><strong>${html(range(plan()))}</strong></p>${fields(field("share-url","Copy this link",url.href,"url","readonly"))}<p>Recipients sign in with their own accounts. This link does not give anyone additional access.</p>`);
  $("drawer-content").querySelector("input").select();
}
function staffShiftSummary(shifts){
  return shifts.length?`<ol class="staff-shifts">${shifts.map((s,i)=>`<li title="${html(s.label)}"><strong>Shift ${i+1}</strong> · ${s.count} staff<br>${html(s.start)}–${html(s.end)} <span>(${s.breakMinutes} min break)</span></li>`).join("")}</ol>`:"";
}

function weekOf(d){return E.periodRange("Mon–Sun",d).start}
function viewPeriod(){
 const p=plan();

 if(PMode==="month"){const start=month+"-01";return {...p,start,end:E.addDays(new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5,7)),1)).toISOString().slice(0,10),-1)};}
 if(PMode==="year")return {...p,start:year+"-01-01",end:year+"-12-31"};
 return p;
}
let venueFilter="",plannerFilter="";
let staffingSearch="",staffingFilter="ready",staffingProgress=null,staffingProgressError=false;
async function refreshStaffingProgress(){
 try{const result=await api("/api/ops/event-sections");staffingProgress=new Map((result.events||[]).map(e=>[e.id,e]));staffingProgressError=false;}
 catch{staffingProgress=null;staffingProgressError=true;}
}
function filteredPeriodEvents(active,byDate=false){
 if(tab==="Plan"&&PMode==="five"&&!fiveVisiblePlans().some(p=>p.id===active.id))return [];
 return E.eventList(state,active,byDate||browse&&PMode==="week"||["month","year"].includes(PMode)).filter(e=>(!venueFilter||e.venueId===venueFilter)&&(!plannerFilter||e.plannerId===plannerFilter));
}
async function reviewPlanningWhatsApp(kind,events,standalone=false,orderType="CCLG"){
 if(kind==="staffing"?!canNotifyStaff():!standalone&&!canCCLG(events[0]))return;
 if(!events.length)return say("There are no events in the current view.");
 const path=standalone?"/api/planning/cclg/"+encodeURIComponent(events[0].id)+"/mail":"/api/planning/mail";
 const eventIds=events.map(e=>e.id),title="WhatsApp · "+(kind==="staffing"?"Staffing":orderType+" PO");
 show(title,'<p id="manual-whatsapp-review" aria-live="polite">Preparing current saved message…</p>');
 const wait=$("manual-whatsapp-review");
 try{
  const result=await api(path,{kind,action:"manual-review",eventIds,orderType});
  if(!wait.isConnected)return;
  const notice=(result.warnings||[]).map(x=>'<p class="notice warning">'+html(x)+'</p>').join("");
  show(title,'<p class="notice">Manual sending only. This is the complete current saved allocation, not an automatic amendment or cancellation. Confirm any previous orders separately before sending.</p>'+notice+
   '<button type="button" data-back-email class="secondary">Email review</button>'+
   result.drafts.map((d,i)=>'<section class="panel" data-manual-draft="'+i+'"><h3>'+html(d.label)+'</h3><p>WhatsApp: '+html(d.whatsapp)+'</p></section>').join("")+
   (!result.drafts.length?'<p>No messages available. Check assigned recipients, saved allocations and their registered WhatsApp numbers.</p>':""));
  const root=$("drawer-content");
  root.querySelector("[data-back-email]").onclick=()=>reviewPlanningMail(kind,events,standalone,orderType);
  for(const group of root.querySelectorAll("[data-manual-draft]")){
   const d=result.drafts[Number(group.dataset.manualDraft)];
   group.append(manualWhatsAppControls(document,{subject:d.subject,body:d.body,number:d.whatsapp}),manualStatusControls(document,{review:d,onMark:action=>api(path,{kind,action,eventIds,orderType,recipientId:d.id,reviewKey:d.reviewKey})}));
  }
 }catch(e){if(wait.isConnected)wait.textContent=e.message;}
}
async function reviewPlanningMail(kind,events,standalone=false,orderType="CCLG"){
 if(kind==="staffing"?!canNotifyStaff():!standalone&&!canCCLG(events[0]))return;
 if(!events.length)return say("There are no events in the current view.");
 const path=standalone?"/api/planning/cclg/"+encodeURIComponent(events[0].id)+"/mail":"/api/planning/mail";
 const eventIds=events.map(e=>e.id),title=kind==="staffing"?"Review staffing emails":"Review "+orderType+" purchase order email";
 show(title,'<button type="button" data-manual-review class="secondary">WhatsApp · manual</button><p id="planning-mail-review" aria-live="polite">Preparing email review…</p>');
 $("drawer-content").querySelector("[data-manual-review]").onclick=()=>reviewPlanningWhatsApp(kind,events,standalone,orderType);
 const wait=$("planning-mail-review");
 try{
  const result=await api(path,{kind,action:"review",eventIds,orderType});
  if(!wait.isConnected)return;
  const notice=(result.warnings||[]).map(x=>`<p class="notice warning">${html(x)}</p>`).join("");
  const markup=result.drafts.map((draft,i)=>`<section class="panel" data-mail-draft="${i}"><h3>${html(draft.label)}</h3>
   <p><strong>From</strong> ${html(draft.from||"Gmail not connected")}<br><strong>To</strong> ${html(draft.to)}${draft.cc?"<br><strong>CC</strong> "+html(draft.cc):""}${draft.replyTo?"<br><strong>Reply to</strong> "+html(draft.replyTo):""}</p>
   <p><strong>Subject</strong> ${html(draft.subject)}</p><div class="mail-body">${html(draft.body)}</div>${(draft.attachments||[]).map(a=>`<p>Attachment: ${html(a.name)} · staffing only</p>`).join("")}
   <button type="button" data-send-mail="${i}" class="primary" ${result.directMail?"":"disabled"}>Send this email</button><p role="status"></p></section>`).join("");
  show(title,'<button type="button" data-manual-review class="secondary">WhatsApp · manual</button>'+notice+(!result.directMail?'<p class="notice warning">Gmail is not connected. You can review the email, but sending is disabled.</p>':"")+markup+(markup?"":"<p>No emails are ready to send.</p>"));
  $("drawer-content").querySelector("[data-manual-review]").onclick=()=>reviewPlanningWhatsApp(kind,events,standalone,orderType);
  for(const trigger of $("drawer-content").querySelectorAll("[data-send-mail]"))trigger.addEventListener("click",async()=>{
   const draft=result.drafts[Number(trigger.dataset.sendMail)],group=trigger.closest("[data-mail-draft]"),note=group.querySelector('[role="status"]');
   if(!window.confirm("Submit this email from "+draft.from+" to "+draft.to+(draft.cc?" and CC "+draft.cc:"")+"?"))return;
   trigger.disabled=true;note.textContent="Submitting…";
   try{
    await api(path,{kind,action:"send",eventIds,orderType,recipientId:draft.id,reviewKey:draft.reviewKey});
    note.textContent="Gmail accepted this email for sending.";
   }catch(e){note.textContent=e.message;trigger.disabled=false;}
  });
 }catch(e){if(wait.isConnected)wait.textContent=e.message;}
}
function emailStaffingPlan(){
 return reviewPlanningMail("staffing",filteredPeriodEvents(viewPeriod()));
}

function viewFinanceRates(){
 if(!["Finance","OPM"].includes(role)||rights.staffView===false)return;
 show("Staffing rates · read only",table(["Agency","Hourly rate","Porter single shift","Porter double shift"],state.teams.map(x=>"<tr>"+td(html(x.name))+td(displayMoney(x.hourlyRate))+td(displayMoney(x.porterSingleShiftRate))+td(displayMoney(x.porterDoubleShiftRate))+"</tr>").join("")||empty("No agency rates saved.",4))+"<h3>Independent staff / manager rates</h3>"+table(["Contact","Agency","Role","Hourly","Single shift","Double shift"],
  state.staffRecords.map(x=>`<tr>${td(html(x.name))}${td(html(x.agency||byId(state.teams,x.agencyId)?.name||"—"))}${td(html(x.role))}${td(displayMoney(x.rate))}${td(displayMoney(x.singleShiftRate))}${td(displayMoney(x.doubleShiftRate))}</tr>`).join("")||empty("No staffing rates saved.",6)));
}
function visiblePlanEvents(periodEvents){
  if(!attention)return periodEvents;
  return periodEvents.filter(e=>{
    const s=statusRow(e,byId(state.plans,e.planId)||plan()),found=[s.staff,s.po,s.unit,s.ordering,...s.bookings].filter(Boolean);
    const counts=M.staffingSuggestions(state,e);
    if(s.staff!=="Not required"&&Object.entries(counts).some(([kind,count])=>["pending","stale","missing"].includes(M.staffingReviewState(e.staffing,count,kind))))return true;
    return found.some(x=>!["Confirmed","Ready","Issued","Printed","Supplier assigned","Not required"].includes(x));
  });
}
const canReport=()=>rights.reportView===true;
const reportViews=()=>REPORT_VIEWS.filter(([id])=>rights.staffView!==false||!["staffing","managers","agency-labour","event-list"].includes(id));
let reportKind="packages",reportGroup="",reportService="",reportEventType="",reportStatus="";

function managerShiftReport(events){
 const groups=new Map();
 for(const e of events){
  const people=[...(e.staffing?.managerId?[{managerId:e.staffing.managerId,managerShift:e.staffing.managerShift||"Single"}]:[]),...(e.staffing?.managerAssignments||[])];
  for(const entry of people){
   const m=byId(state.managers||[],entry.managerId);
   if(!m)continue;
   const record=groups.get(m.id)||{manager:m,events:new Set(),single:0,double:0};
   record.events.add(e.id);
   if(entry.managerShift==="Double")record.double++;else record.single++;
   groups.set(m.id,record);
  }
 }
 const amount=x=>Number.isFinite(Number(x))?Number(x):0;
 const cost=role==="OPM"||role==="Finance";
 const heads=["Event Manager","Agency","Events","Single shifts","Double shifts","Total shifts",...(cost?["Shift cost"] :[])];
 const rows=[...groups.values()].sort((a,b)=>a.manager.name.localeCompare(b.manager.name)).map(x=>{
  const manager=x.manager,agency=byId(state.teams,manager.agencyId)?.name||manager.agency||"Independent";
  const total=x.single+x.double,estimated=x.single*amount(manager.singleShiftRate)+x.double*amount(manager.doubleShiftRate);
  return "<tr>"+[manager.name,agency,x.events.size,x.single,x.double,total,...(cost?[displayMoney(estimated)]:[])].map(v=>td(html(v))).join("")+"</tr>";
 }).join("");
 return table(heads,rows||empty("No Event Manager shifts in these events.",heads.length),"planning-report compact-matrix")+
  '<p class="muted">Each Single or Double is one assigned manager-event shift. Costs use saved manager rates where permitted.</p>';
}
function agencyStaffReport(events){
 const groups=new Map();
 const put=(teamId,e,category,hours,count)=>{
  const key=teamId||"independent",agency=byId(state.teams,teamId)?.name||"Independent / unassigned";
  const r=groups.get(key)||{agency,events:new Set(),floor:0,bar:0,other:0,staff:0,managers:0};
  r.events.add(e.id);r[category]+=hours;r.staff+=count;groups.set(key,r);
  return r;
 };
 const hours=rows=>(rows||[]).reduce((t,x)=>{try{return t+M.actualShift(x).minutes/60;}catch{return t;}},0);
 for(const e of events){
  const st=e.staffing||{},team=st.teamId,shifts=e.specialShifts||[];
  const floor=E.staffCount(st,"Floor waiter"),bar=E.staffCount(st,"Bar staff")+E.staffCount(st,"Mixologist");

  if(e.waiterShifts?.length)for(const shift of e.waiterShifts)
   put(shift.agencyId||roleAgency(st,"Floor waiter")||team,e,"floor",hours([shift]),Number(shift.count)||0);
  else if(floor)put(roleAgency(st,"Floor waiter")||team,e,"floor",0,floor);
  if(e.barShifts?.length)for(const shift of e.barShifts)
   put(shift.agencyId||roleAgency(st,E.canonicalStaffRole(shift.role||"Bar staff"))||team,e,"bar",hours([shift]),Number(shift.count)||0);
  else if(bar)for(const role of ["Bar staff","Mixologist"])if(E.staffCount(st,role))put(roleAgency(st,role)||team,e,"bar",0,E.staffCount(st,role));
  for(const x of shifts){

   const target=x.agencyId||roleAgency(st,x.role)||team;
   put(target,e,staffGroup(x.role)==="bar"?"bar":"other",hours([x]),Number(x.count)||0);
  }
  for(const role of M.specialistRoles)if(!shifts.some(x=>x.role===role)&&E.staffCount(st,role))put(roleAgency(st,role)||team,e,staffGroup(role)==="bar"?"bar":"other",0,E.staffCount(st,role));
  for(const chef of st.chefAssignments||[])if(chef.count)put(chef.agencyId||team,e,"other",0,chef.count);
  for(const entry of [...(st.managerId?[{managerId:st.managerId}]:[]),...(st.managerAssignments||[])]){
   const manager=byId(state.managers||[],entry.managerId);
   if(manager){const r=put(manager.agencyId||team,e,"other",0,1);r.managers++;}
  }
 }
 const heads=["Agency","Events","Staff Nos","Floor hrs","Bar hrs","Standard hrs","Other hrs","All paid hrs","Manager shifts"];
 const rows=[...groups.values()].sort((a,b)=>a.agency.localeCompare(b.agency)).map(r=>{
  const values=[r.agency,r.events.size,r.staff,hour(r.floor),hour(r.bar),hour(r.floor+r.bar),hour(r.other),hour(r.floor+r.bar+r.other),r.managers];
  return "<tr>"+values.map(v=>td(html(v))).join("")+"</tr>";
 }).join("");
 return table(heads,rows||empty("No agency hours recorded in these events.",heads.length),"planning-report compact-matrix")+
  '<p class="muted">Staff Nos totals role assignments per event; a person working multiple events is counted in each event. Hours are allocated to the agency selected on each shift; Staff Nos counts recorded shift assignments. Specialist hours are included where recorded. Manager Single/Double shifts are counted separately because their hours are not recorded.</p>';
}

function reportStatusList(e){
 const s=statusRow(e,byId(state.plans,e.planId)||plan());
 return [...new Set([e.staffing?.status,e.po?.status,e.drinkOrder,e.dispatch,s.staff,s.po,s.ordering,s.unit,...s.bookings].filter(Boolean))];
}
let reportFrom="",reportTo="";
function reportData(){
 const allowedIds=new Set(canReport()&&Array.isArray(state.reportEventIds)?state.reportEventIds:[]);
 if(!reportViews().some(([id])=>id===reportKind))reportKind="packages";
 const period=viewPeriod(),custom=reportKind==="event-list"&&reportFrom&&reportTo;
 const active=custom?{...period,start:reportFrom,end:reportTo}:period,base=visiblePlanEvents(filteredPeriodEvents(active,custom)).filter(e=>allowedIds.has(e.id));
 const types=[...new Set(base.map(e=>e.eventType).filter(Boolean))].sort();
 const statuses=[...new Set(base.flatMap(reportStatusList))].sort();
 if(!types.includes(reportEventType))reportEventType="";
 if(!statuses.includes(reportStatus))reportStatus="";
 const events=base.filter(e=>(!reportEventType||e.eventType===reportEventType)&&(!reportStatus||reportStatusList(e).includes(reportStatus)));
 const groups=["managers","agency-labour","event-list"].includes(reportKind)?[]:groupPlanningEvents(events,reportKind,{people:state.people,venues:state.venues,teams:state.teams,service:reportService,supplierDirectory:state.suppliers});
 if(!groups.some(g=>g.id===reportGroup))reportGroup="";
 return {active,events,groups,types,statuses};
}
function reportBody({active,events,groups}=reportData(),print=false){

 const filterText=[venueFilter&&nameOf(state.venues,venueFilter),plannerFilter&&nameOf(state.people,plannerFilter),attention&&"Needs attention only",reportEventType&&"Event type: "+reportEventType,reportStatus&&"Status: "+reportStatus].filter(Boolean).join(" · ");
 const scope=`<p><strong>${html(range(active))}</strong>${filterText?" · "+html(filterText):""}</p>`;
 if(reportKind==="event-list"){
  const heads=["Date / day","Event","Venue","Co-Ordinator","Event Manager","Floor agency","Bar agency","BF / L / D","Drinks","CCLG"];
  const rows=events.map(e=>"<tr>"+[dateText(e.date,true),[e.no,e.title].filter(Boolean).join(" · "),E.venueFor(state,e)?.name||e.venueName,byId(state.people,e.plannerId)?.name,...eventListFields(e,state,roleAgency,E.staffCount)].map(v=>td(html(v||"—"))).join("")+"</tr>").join("");
  return scope+table(heads,rows||empty("No events match these filters.",heads.length),"planning-report compact-matrix");
 }
  if(reportKind==="managers")return scope+managerShiftReport(events);
  if(reportKind==="agency-labour")return scope+agencyStaffReport(events);
 const displayed=groups.filter(g=>!reportGroup||g.id===reportGroup),count=new Set(displayed.flatMap(g=>g.rows.map(r=>r.event.id))).size;
 const kind=REPORT_VIEWS.find(([value])=>value===reportKind)?.[1]||"Report";
 return scope+'<p><strong>'+html(kind)+'</strong> · '+count+' unique '+(count===1?"event":"events")+'</p>'+renderGroupedReport(displayed,{
  kind:reportKind,html,table,td,dateText,
  eventLabel:e=>{const label=[e.no&&"Event "+e.no,e.title].filter(Boolean).join(" · ")||"Event";return print?html(label):button(label,"event",e.id,"row-title");},
  venueName:e=>venueLabel(E.venueFor(state,e))||e.venueName||"Venue not set",
  plannerName:e=>byId(state.people,e.plannerId)?.name||"Unassigned / unavailable",
  statusLabel:(e,details)=>{
   const s=statusRow(e,byId(state.plans,e.planId)||plan());
   if(reportKind==="packages")return [s.ordering||s.po].filter(Boolean);
   if(reportKind==="suppliers")return details.map(service=>service+" · "+(service==="Drinks"?s.ordering||s.po:s.bookings[E.BOOKING_TYPES.indexOf(service==="CCLG"?"CCG":service)]||"Status not set"));
   if(reportKind==="staffing")return [s.staff].filter(Boolean);
   return ["Staffing · "+s.staff,"Drinks PO · "+s.po];
  }
 });
}
function fiveVisiblePlans(){return E.fiveWeekGroups(state.plans,fiveAnchor).flatMap(w=>w.plans);}
function dateControls(label){
 const p=plan();
 return `<select id="plan-mode" aria-label="${label}">${options([...(tab==="Plan"?[["five","5 weeks"]]:[]),["week","Weekly"],["month","Monthly"],["year","Yearly"]],PMode)}</select>`+
  (PMode==="five"?`<select id="active-plan" aria-label="Selected planning period">${options(fiveVisiblePlans().length?fiveVisiblePlans().map(x=>[x.id,range(x)]):[["","No planning period"]],p.id)}</select>`:PMode==="month"?`<label>Month <input type="month" id="active-month" value="${html(month)}"></label>`:
   PMode==="year"?`<label>Year <input type="number" id="active-year" min="2000" max="2100" step="1" value="${html(year)}"></label>`:
   `<select id="active-plan" aria-label="Planning period">${options(state.plans.map(x=>[x.id,range(x)]),p.id)}</select><span class="badge grey">${html(p.mode)}</span>`);
}
function viewFilters(compact=false){
 return select("venue-filter",compact?"Venue":"Filter by venue",[["","All venues"],...lookup(state.venues)],venueFilter,'id="plan-venue-filter"')+
  (role==="Planner"?"":select("planner-filter",compact?"Co-Ordinator":"Filter by Co-Ordinator",[["","All Co-Ordinators"],...lookup(state.people)],plannerFilter,'id="plan-planner-filter"'));
}
let reportOpened=false;
const reportDescriptions={"event-list":"Daily events, teams, meal numbers, drinks and CCLG",packages:"Events grouped by selected drinks package",suppliers:"Supplier allocations by service",planners:"Events assigned to each Co-Ordinator",venues:"Event allocation by venue","event-types":"Events grouped by event type",staffing:"Events allocated to staffing agencies",managers:"Single and double manager shifts","agency-labour":"Recorded staffing hours by agency"};
const reportSymbols={packages:"◈",suppliers:"▣",planners:"▤",venues:"⌂","event-types":"◇",staffing:"◎",managers:"♙","agency-labour":"◷"};
function selectReport(id){
 if(!canReport()||!reportViews().some(([value])=>value===id))return false;
 if(reportKind!==id){reportKind=id;reportGroup="";reportService="";}
 return true;
}
function reportView(){
 if(!canReport())return '<p class="notice warning">Your account does not have Reports access.</p>';
 const data=reportData();
 const services=reportOpened&&reportKind==="suppliers"?select("report-service","Supplier service",[["","All services"],...SUPPLIER_SERVICES],reportService,'id="report-service" aria-label="Supplier service"'):"";
 const groups=reportOpened&&!["managers","agency-labour","event-list"].includes(reportKind)?select("report-group","Show group",[["","All groups"],...data.groups.map(g=>[g.id,g.label])],reportGroup,'id="report-group" aria-label="Show group"'):"";
 const title=reportViews().find(([id])=>id===reportKind)?.[1]||"Report";
 const dates=reportOpened&&reportKind==="event-list"?
  '<label>From <input type="date" id="report-from" value="'+html(data.active.start)+'"></label><label>To <input type="date" id="report-to" value="'+html(data.active.end)+'"></label>'+button("Reset dates","report-reset-dates"):"";
 const controls='<div class="tools report-controls">'+dateControls("Report period")+dates+services+groups+viewFilters(true)+select("report-event-type","Event type",[["","All event types"],...data.types],reportEventType,'id="report-event-type"')+select("report-status","Status",[["","All statuses"],...data.statuses],reportStatus,'id="report-status"')+(PMode==="week"?'<label><input id="browse-days" type="checkbox" '+(browse?"checked":"")+'> By date</label>':"")+'<label><input id="attention" type="checkbox" '+(attention?"checked":"")+'> Needs attention</label></div>';
 if(reportOpened)return '<div class="bar"><h1>'+html(title)+'</h1><div class="tools">'+button("All reports","report-catalogue")+printButton("Print "+title,"report-print",reportKind)+'</div></div>'+controls+reportBody(data);
 const cards=reportViews().map(([id,label])=>'<article class="raga-report-card"><span class="raga-report-symbol" aria-hidden="true">'+html(reportSymbols[id]||"▤")+'</span><h2>'+html(label)+'</h2><p>'+html(reportDescriptions[id]||"")+'</p><div class="tools">'+button("View","report-view",id,"primary")+button("Print","report-print",id)+'</div></article>').join("");
 return '<div class="bar"><h1>Reports</h1><div class="tools">'+button("Back to Planning Sheet","tab","Plan")+'</div></div>'+controls+'<div class="raga-report-catalogue">'+cards+'</div>';
}
function printPlanning(){
 if(tab==="Report"&&!canReport())return;
 const area=$("print-area");
 if(tab==="Plan"){
  const grid=$("screen").querySelector("table.weekly")?.cloneNode(true);
  if(!grid)return;
  if(PMode==="five"){if(!fiveVisiblePlans().some(p=>p.id===state.selected))return say("Select a planning period first.");for(const row of grid.querySelectorAll("tbody tr")){if(row.dataset.planRow!==state.selected)row.remove();else row.hidden=false;}if(!grid.querySelector("tbody tr"))grid.querySelector("tbody").innerHTML=empty("No events match this planning period.",15);for(const el of grid.querySelectorAll("[data-five-move]"))el.remove();}
  for(const x of grid.querySelectorAll(".bin-cell,th:nth-child(16)"))x.remove();
  for(const button of grid.querySelectorAll("button"))button.replaceWith(document.createTextNode(button.classList.contains("column-grip")?"":button.dataset.print?" "+button.dataset.print:button.textContent.trim()));
  grid.classList.add("print-weekly-clean");
  for(const elem of grid.querySelectorAll("[title]"))elem.removeAttribute("title");
  for(const head of grid.querySelectorAll("th"))head.style.removeProperty("min-width");
  area.innerHTML='<section class="print-page"><h2>Ragasaan · Planning Sheet</h2><p>'+html(range(viewPeriod()))+'</p></section>';
  area.firstElementChild.append(grid);
 }else area.innerHTML='<section class="print-page"><h2>Ragasaan · Reports</h2>'+reportBody(reportData(),true)+"</section>";
 if(workspaceMode)document.body.classList.add("printing-planning");
 try{window.print();}finally{document.body.classList.remove("printing-planning");}
}

const {floorSummary,floorList,journeyReview}=combinedFloorUI({E,M,html,byId,roleAgency,getState:()=>state,showCalculation:()=>showCalc});
function compactStatus(message,op,id,kind){
 const [tone,icon,label]=({Y:["green","✓",op==="event-dispatch"?"Prepared":"Saved"],PE:["blue","➤","Printed / sent"],N:["red","◷","Pending"],"—":["grey","–","Not required"]})[message]||[E.taskTone(message)==="red"?"red":"amber","△",message];
 const title=html(kind+" · "+label);
 return button(icon,op,id,"badge button "+tone).replace("<button ",`<button title="${title}" aria-label="${title}" data-print="${html(label)}" `);
}
function orderSummary(e,kind){
 const b=kind==="Drinks"?null:e.bookings?.[kind==="CCLG"?"CCG":kind],po=kind==="Drinks"?e.po:kind==="CCLG"?e.cclg:kind==="Linen"?e.linen:kind==="Furniture"?e.furniture:kind==="Ice"?e.ice:null;
 const supplier=kind==="Drinks"?e.drinkSupplier:kind==="Linen"&&!b?.supplierOverridden?(e.bookings?.CCG?.supplier||b?.supplier):b?.supplier;
 const name=b&&bookingLabel(e,kind==="CCLG"?"CCG":kind)==="Not required"&&!po&&!supplier?"Not required":supplier||"Not Assigned";
 const review=po?.status==="Needs review"||!!po?.routingUpdates?.length;
 const sent=kind==="Drinks"?e.drinkOrder==="Order sent"||po?.status==="Issued":b?.status==="Order sent";
 const mail=e.mailStatus?.[kind];
 const iceReview=kind==="Ice"?E.iceAvailabilityReview(e,E.venueFor(state,e)):null;
 const message=review?"Review PO":iceReview&&!iceReview.ordered&&(iceReview.needsOrder||iceReview.needsCheck)?(iceReview.needsOrder?"Ice order required":"Check ice availability"):mail==="Submitted"?"PE":mail||(sent?"PE":E.orderCompletion(e,kind));
 const where=kind==="Drinks"?e.id:e.id+"|"+(kind==="CCLG"?"CCG":kind);
 return `<div class="po-status-cell">${button(message==="—"&&!supplier?"—":name,kind==="Drinks"?"assign-drinks-supplier":"booking",where,"quiet")}${compactStatus(message,kind==="Drinks"?"drinks-package":"booking",where,kind)}</div>`;
}


const pickedRows=()=>Array.from($("screen").querySelectorAll("tr:not([hidden]) [data-rp-id]"));
const selectedRows=()=>pickedRows().filter(n=>n.checked).map(n=>event(n.dataset.rpId)).filter(e=>e&&canEditEvent(e));
function syncPicked(){
 const rows=pickedRows(),count=selectedRows().length,all=$("rp-all");
 if(!all)return;
 all.indeterminate=count>0&&count<rows.length;all.checked=!!count&&count===rows.length;
 $("rp-batch").hidden=!count;$("rp-count").textContent=count+" selected";
 rows.forEach(n=>n.closest("tr").classList.toggle("rp-picked",n.checked));
}
function planSelection(){
 const table=$("screen").querySelector(".compact-weekly");if(!table)return;
 const first=table.querySelector("thead th");
 if(!first||!pickedRows().length)return;
 const input=document.createElement("input");input.type="checkbox";input.id="rp-all";input.setAttribute("aria-label","Select all visible events");first.prepend(input);
 const bar=document.createElement("div");bar.id="rp-batch";bar.hidden=true;
 bar.innerHTML='<strong id="rp-count"></strong>'+(rights.batchFields?.length?button("Edit / assign","rp-assign"):"")+(allowed("plan:manage")?button("Move week","rp-move"):"")+(rights.delete?button("Recycle","rp-bin"):"")+button("Clear ×","rp-clear");
 table.closest(".grid").before(bar);syncPicked();
}
host.addEventListener("change",ev=>{
 if(ev.target.id==="rp-all")for(const n of pickedRows())n.checked=ev.target.checked;
 if(ev.target.matches("#rp-all,[data-rp-id]"))syncPicked();
});
function movePicked(rows,target){
 if(!allowed("plan:manage")||busy||!rows.length||!rows.every(canEditEvent))return;
 if(!target)return form("Move planning week",fields(select("plan","Destination",state.plans.map(p=>[p.id,range(p)]),state.selected))+"<p>Event dates stay unchanged. Review stock and dispatch after moving.</p>",f=>movePicked(rows,byId(state.plans,val(f,"plan"))),{save:"Review move"});
 const changed=rows.filter(e=>e.planId!==target.id);
 if(!changed.length)return say("Already in this planning period.");
 if(!confirm(changed.map(eventLabel).join("\n")+"\nMove "+changed.length+" events to "+range(target)+"? Actual dates stay unchanged. Check stock and dispatch."))return;
 for(const e of changed)E.moveEvent(state,e.id,target.id);
 state.selected=target.id;store("Moved "+changed.length+" events. Event dates unchanged.");
}
async function recyclePicked(rows){
 if(!rights.delete||!rows.length||busy)return;
 const url=e=>removalURL+"/"+encodeURIComponent(e.id),checked=[];
 busy=true;
 try{
  for(const e of rows){
   const p=await api(url(e));
   if(!p.complete||p.blockers.length)throw Error(eventLabel(e)+" · "+p.blockers.join(" · "));
   checked.push({e,p});
  }
  form("Review "+rows.length+" events for recycling","<p>Archive bookings, sheets, designs, orders and accounts for 30 days. Issued and posted history stays. Restored client links must be reissued. Each event is processed separately.</p>"+checked.map(({e,p})=>"<p><b>"+html(eventLabel(e))+"</b> "+html(p.linkWarning)+"</p>").join(""),async()=>{
   if(busy)return;
   busy=true;let done=0,message="";
   try{
    for(const {e,p} of checked){
     const latest=await api(url(e));
     if(latest.revision!==revision||latest.fingerprint!==p.fingerprint||latest.blockers.length||latest.wholeOnly!==p.wholeOnly)throw Error("Event changed. Review the remaining events again.");
     const saved=await api(url(e),{revision:latest.revision,token:latest.token,...removalScope(latest,"event"),confirm:true});
     load(saved,state.selected);done++;
    }
   }catch(err){message=removalError(err)}
   finally{busy=false;close();await renderSelected();say(done+" of "+rows.length+" events recycled. "+message)}
  },{save:"Confirm move to Recycle Bin"});
 }catch(err){say(err.message)}finally{busy=false}
}

function batchAssign(picked){
 const names={floorAgency:"Floor agency",barAgency:"Bar agency",barLead:"Bar team lead",plannerId:"Co-Ordinator",managerId:"Event Manager",teamId:"Staffing agency",drinkSupplier:"Drinks supplier",CCG:"CCLG supplier",Linen:"Linen supplier",Ice:"Ice supplier",Furniture:"Furniture supplier"};
 const fields=rights.batchFields||[];
 if(!fields.length)return;
 const events=picked||visiblePlanEvents(filteredPeriodEvents(viewPeriod())).filter(canEditEvent);
 if(!events.length){say("No editable events in this planning view.");return;}
 const choices=k=>allocationOptions(state,M,k)??(k==="plannerId"?lookup(state.people):k==="managerId"?lookup(state.managers||[]):k==="teamId"?lookup(state.teams):M.contactsFor(state,M.supplierType(k==="drinkSupplier"?"Drinks":k)).map(x=>[x.name,x.name]));
 const initialRevision=revision;
 const eventRows=events.map(e=>'<tr>'+td('<input type="checkbox" name="batchEvent" '+(picked?'checked ':'')+'value="'+html(e.id)+'" aria-label="Select event '+html(e.no)+'">')+td(html(dateText(e.date)))+td(html(e.no))+td(html(E.venueFor(state,e)?.name||""))+td(html(byId(state.people,e.plannerId)?.name||"Unassigned"))+'</tr>').join("");
 const markup='<p>Select events in the current filtered planning view (up to 200), then choose one or more allocations. Blank allocation controls leave the field unchanged.</p><div class="tools"><label><input type="checkbox" id="batch-select-all"> Select all visible events</label></div>'+
 table(["Select","Date","Event No","Venue","Co-Ordinator"],eventRows,"compact-weekly")+
 '<h3>Allocation fields</h3>'+fields.map(k=>select("batch_"+k,names[k],[["","No change"],...choices(k)],"")).join("")+
 '<p class="notice">Fill empty allocations only by default. Confirmed bookings, saved supplier POs and approved events are protected.</p>'+
 (rights.batchOverwrite?'<label><input type="checkbox" name="batchOverwrite"> Replace existing unlocked allocations</label>':"");
 form("Batch Assign · Event Planning",markup,async f=>{
  const eventIds=f.getAll("batchEvent"),allocations=Object.fromEntries(fields.map(k=>[k,val(f,"batch_"+k)]).filter(([,v])=>v));
  if(!eventIds.length||eventIds.length>200||!Object.keys(allocations).length)throw Error("Select 1–200 events and at least one allocation.");
  const input={eventView:!!picked,revision:initialRevision,eventIds,allocations,overwrite:f.has("batchOverwrite")};
  busy=true;
  let result;
  try{result=await api("/api/planning/batch-assign",{...input,action:"preview"});}
  finally{busy=false;}
  if(!$("active-form")||!$("drawer").open)return;
  const preview='<p><strong>'+html(result.changedEvents)+'</strong> events · '+html(result.changedFields)+' field changes · '+html(result.skippedFields)+' skipped. No changes saved yet.</p>'+
    table(["Event","Allocation","Current","Proposed","Result"],result.rows.map(r=>'<tr>'+td(html(r.date+" · "+r.eventNo+" · "+r.venue))+td(html(r.label))+td(html(r.before))+td(html(r.after))+td(html(r.reason||"Will update"))+'</tr>').join(""),"compact-weekly")+
    '<p class="notice">Only rows marked Will update will be saved. No PO, staffing confirmation, approval or email will be submitted.</p>';
  if(!result.changedFields){show("Batch Assign · Preview",preview+'<div class="actions">'+button("Back to selection","batch-assign")+button("Close","close")+'</div>');return;}
  form("Batch Assign · Preview",preview,async ()=>{
   busy=true;
   try{
    const selected=state.selected;
    const saved=await api("/api/planning/batch-assign",{...input,action:"apply",reviewKey:result.reviewKey});
    load(saved,selected);close();await renderSelected();say(saved.changedEvents+" events updated · "+saved.changedFields+" allocation changes. "+(saved.mailOutcomes||[]).map(x=>x.status+" · "+x.message).join(" | "));changes?.postMessage("planning-updated");
   }catch(e){failure(e.message);}
   finally{busy=false;}
  },{save:"Apply "+result.changedFields+" changes",extra:button("Back to selection","batch-assign")});
 },{save:"Preview allocations"});
 $("batch-select-all").addEventListener("change",e=>{
  const checkboxes=[...$("active-form").querySelectorAll('[name="batchEvent"]')];
  checkboxes.forEach((c,i)=>{c.checked=e.target.checked&&i<200;});
 });
}

function staffingWorkspace(){
 if(rights.staffView!==true)return '<p class="notice warning">Your account does not have Staffing access.</p>';
 if(PMode==="year")PMode="month";
 const period=viewPeriod(),list=E.eventList(state,period,true).slice().sort((a,b)=>a.date.localeCompare(b.date)||String(a.id).localeCompare(String(b.id)));
 const matching=list.map(e=>{
  const sheet=staffingProgress?.get(e.id),venue=E.venueFor(state,e)?.name||"Venue not set",title=sheet?.title||e.title||e.eventType||venue;
  const validSessions=(e.sessions||[]).filter(s=>Number(s.pax)>0),saved=Number(sheet?.revision)>0;
  const missing=missingMealServices(e);
  const ready=saved&&validSessions.length>0&&!missing.length,completion=E.staffingCompletion(e),needsReview=/review|stale/i.test(String(e.staffing?.status||""))||/review/i.test(sheet?.sections?.find(s=>s.id==="staffing")?.status||""),done=(completion==="Y"||completion==="PE")&&!needsReview,notRequired=completion==="—";
  const status=notRequired?"Not required":needsReview?"Needs review":done?"Planned":ready?"Ready for planning":staffingProgressError||!staffingProgress?"Sheet status unavailable":!saved?"Awaiting saved Event Sheet":missing.length?"Select service in Event Sheet · "+missing.join(", "):"Guest counts required";
  return {e,venue,title,sheet,validSessions,ready,done,notRequired,status,activity:needsReview?"Staffing review required":e.staffing?.status==="Awaiting confirmation"?"Awaiting agency confirmation":e.staffing?.status==="Confirmed"?"Staffing confirmed":done?"Staffing planned":ready&&!notRequired?"Staffing to plan":""};
 });
 const counts=[["ready","Ready for planning",matching.filter(x=>x.ready&&!x.done&&!x.notRequired).length],["planned","Planned",matching.filter(x=>x.done).length],["waiting","Awaiting inputs",matching.filter(x=>!x.ready&&!x.done&&!x.notRequired).length],["all","All events",matching.length]];
 const q=staffingSearch.toLowerCase();
 const rows=matching.filter(x=>(staffingFilter==="all"||staffingFilter==="ready"&&x.ready&&!x.done&&!x.notRequired||staffingFilter==="planned"&&x.done||staffingFilter==="waiting"&&!x.ready&&!x.done&&!x.notRequired)&&(!q||[x.title,x.venue,x.e.date].some(v=>String(v).toLowerCase().includes(q))));

 return '<div class="bar staffing-period-bar"><h1>Staffing</h1><div class="tools"><select id="plan-mode" aria-label="Staffing period">'+options([["week","Weekly"],["month","Monthly"]],PMode)+'</select>'+(PMode==="month"?'<input type="month" id="active-month" aria-label="Staffing month" value="'+html(month)+'">':'<select id="active-plan" aria-label="Staffing week">'+options(state.plans.map(x=>[x.id,range(x)]),plan().id)+'</select>'+button("‹ Previous","move-week","-1")+button("Next ›","move-week","1"))+button("Refresh","staffing-refresh")+
 '<select id="staffing-status-filter" aria-label="Staffing status">'+options(counts.map(([key,label,count])=>[key,label+" ("+count+")"]),staffingFilter)+'</select><input id="staffing-search" type="search" aria-label="Search staffing events" value="'+html(staffingSearch)+'" placeholder="Event or venue"></div></div>'+
 (staffingProgressError?'<p class="notice warning">Event Sheet readiness could not be verified. Refresh or view all events; no unverified sheet is marked ready.</p>':'')+
 '<div class="ops-staffing-queue"><section class="panel ops-queue-events">'+
 (rows.map(({e,venue,title,validSessions,status,done,notRequired,sheet})=>'<article class="ops-queue-row"><div><small>'+html(dateText(e.date,true))+'</small><h3 style="margin:4px 0">'+html(title)+'</h3><div>'+html(venue)+'</div><small>'+html(validSessions.map(s=>(s.name||"Meal")+" · "+s.pax).join(" / ")||"No guest counts")+'</small><div><strong>'+html(status)+'</strong>'+(sheet?.final?' · Final Event Sheet':'')+'</div></div><div class="tools">'+(!notRequired?button(done?"Review staffing":"Plan staffing","staffing",e.id,"primary"):"")+(canNotifyStaff()&&!notRequired?button("Email","email-staffing",e.id)+button("WhatsApp","whatsapp-staffing",e.id):"")+(cfg.eventTasks?.().event?button("Event Sheet","open-event-sheet",e.id,"quiet"):"")+'</div></article>').join("")||'<p class="muted">No events match this period and status. Select All events to include incomplete sheets.</p>')+'</section>'+
 '</div>';
}
const eventFilters={};
function eventViewSwitch(){
 if(!rights.eventView&&eventView==="register")eventView="planning";
 return '<div class="event-view-toggle" role="group" aria-label="Event Planning view">'+[["planning","▦ Planning View"],...(rights.eventView?[["register","Event View"]]:[]),["folder","▱ Folder View"]].map(([id,label])=>button(label,"event-view",id,eventView===id?"primary":"secondary").replace('data-op=','aria-pressed="'+(eventView===id)+'" data-op=')).join("")+(rights.delete?button("Recycle Bin","removed-events"):"")+'</div>';
}
function chooseFolder(e){
 if(!e)return;
 folderEventId=e.id;
 cfg.onSelectEvent?.({...e,venue:E.venueFor(state,e)?.name||""});
}
function folderView(){return renderEventFolder({folderSearch,folderEventId,folderYear,folderMonth,state,E,chooseFolder,html,button,dateText,cfg,role,editOwn,canCCLG,canEditEvent,nameOf});}
function calendarPanel(es){
 const first=month+"-01",start=weekOf(first);
 const end=E.addDays(new Date(Date.UTC(+month.slice(0,4),+month.slice(5),1)).toISOString().slice(0,10),-1);
 const all=es;
 const title=new Date(first+"T12:00Z").toLocaleDateString("en-GB",{month:"long",year:"numeric",timeZone:"UTC"});
 const days=[];
 for(let d=start;d<=E.addDays(weekOf(end),6);d=E.addDays(d,1)){
  const list=all.filter(e=>e.date===d),inside=d.startsWith(month);
  const labels=list.map(e=>E.venueFor(state,e)?.name||e.title||e.no);
  days.push('<button type="button" class="estate-date" data-op="calendar-week" data-id="'+d+'" title="'+html(d+" · "+labels.join(", "))+'" '+(!inside?'disabled':'')+'><b>'+Number(d.slice(-2))+'</b>'+list.map((e,i)=>'<span>'+html(labels[i])+'</span>'+calendarBadges(e,staffingProgress?.get(e.id),role,statusRow(e,byId(state.plans,e.planId)||plan()),html)).join('')+'</button>');
 }
 const cal='<section class="estate-month"><header>'+button("‹","cal-shift","-1")+'<strong>'+html(title)+'</strong>'+button("›","cal-shift","1")+'</header><div class="estate-days">'+["Mon","Tue","Wed","Thu","Fri","Sat","Sun"].map(x=>'<small>'+x+'</small>').join("")+days.join("")+'</div><footer>'+all.length+' events · '+new Set(all.map(e=>e.venueId).filter(Boolean)).size+' venues · Select a date to view its week</footer></section>';
 return cal;
}
function planViewV2() {
  const groups=PMode==="five"?E.fiveWeekGroups(state.plans,fiveAnchor):[];
  if(PMode==="five"&&!groups.some(w=>w.plans.some(p=>p.id===state.selected))){const first=groups.flatMap(w=>w.plans)[0];if(first)state.selected=first.id;}
  const p=plan(),active=viewPeriod(),periodEvents=filteredPeriodEvents(active),es=visiblePlanEvents(periodEvents);
  const planById=new Map(state.plans.map(x=>[x.id,x])),peopleById=new Map(state.people.map(x=>[x.id,x.name]));
  const monthTotals=new Map();
  if(PMode==="year")for(const e of periodEvents){const key=e.date.slice(0,7),total=monthTotals.get(key)||{count:0,pax:0};total.count++;total.pax+=e.sessions.reduce((a,x)=>a+Number(x.pax||0),0);monthTotals.set(key,total);}
  const heads=["Date / event","Event No","Venue / Co-Ordinator","Co-Ordinator","Meal · PAX · Staff","Shift times","Bar staff","Staff calc","Actual floor hrs","Drinks","CCLG","Linen","Ice","Furniture","Dispatch"];
  if(rights.delete)heads.push("Delete");
  let previousWeek;
  const row=e=>{
    const v=E.venueFor(state,e),other=PMode==="five"?!E.contains(planById.get(e.planId)||p,e.date):e.planId!==p.id,plannerName=peopleById.get(e.plannerId)||"—";
    const result=M.staffCalc(state,e),calcLabel=result.rows.length?(result.incomplete?"Needs input":hour(result.total/60)+" staff hrs"):"Set inputs";
    const actual=e.waiterShifts?.length?result.actual/60:null,staffRec=M.staffingSuggestions(state,e,result);
    const barReview=M.staffingReviewState(e.staffing,staffRec.bar,"bar"),floorReview=M.staffingReviewState(e.staffing,staffRec.floor,"floor");
    const barCount=M.barStaffTotal(e.staffing),bar=(barReview==="pending"?staffRec.bar.count+" suggested":barReview==="missing"?"Needs input":String(barCount));
    const barBadge=["pending","stale"].includes(barReview)?'<span class="sub badge amber">Review required</span>':"";
    const progress=staffingProgress?.get(e.id),menuWarning=progress?.documentPrints?.some(x=>x.status==="Reprint required")?"Reprint event documents":progress?.allergenReprints?.length?"Reprint allergens":progress?.menuChange?"Menu approval pending":"";
    const eventWarning=progress?.sections?.some(s=>s.status==="Needs review")?"Event review":"";
    const eventBadge=cfg.eventTasks?.().event?(menuWarning?flag(menuWarning,"open-event-sheet",e.id):eventWarning?flag(eventWarning,"open-event-sheet",e.id):""):"";
    const dispatchLabel=e.dispatch==="Needs reprint"?"Reprint Unit":e.dispatch==="Needs review"?"Review Unit":E.dispatchCompletion({...e,hasUnit:hasUnitRows(e)});
    const drag=PMode==="five"&&allowed("plan:manage")&&canEditEvent(e)?'<button type="button" draggable="true" data-five-move="'+html(e.id)+'" data-op="move-five-event" data-id="'+html(e.id)+'" class="five-move" aria-label="Move event to another planning week" title="Drag or choose a planning week">'+html(e.no)+'</button>':button(e.no,"event",e.id,"five-move");
    const monday=PMode==="month"||PMode==="year"?weekOf(e.date):"";
    const band=monday&&previousWeek!==monday?"rp-week-start":"";
    previousWeek=monday;
    return `<tr data-plan-row="${html(e.planId)}" class="${band}" data-week-of="${monday}">${td((canEditEvent(e)&& (rights.delete||rights.batchFields?.length||allowed("plan:manage"))?'<input type="checkbox" aria-label="Select event '+html(e.no)+'" data-rp-id="'+html(e.id)+'"> ':"")+html(dateText(e.date))+drag+(other?'<span class="sub">'+(PMode==="five"?"Date outside assigned period":"Other plan")+'</span>':""))}
      ${td(button(e.bookingCode||e.no,"event",e.id,"row-title")+button("Tasks","event",e.id,"quiet")+button("▱ Files","event-folder-open",e.id,"quiet")+eventBadge)}${td(((cfg.eventTasks?.().event||!workspaceMode&&canEditEvent(e))?button(venueLabel(v)||"Not set","open-event-sheet",e.id,"row-title"):`<span class="row-title">${html(venueLabel(v)||"Not set")}</span>`)+`<small class="planner-caption">${html(plannerName)}</small>`)}
      ${td((cfg.eventTasks?.().event||!workspaceMode&&canEditEvent(e))?button(plannerName,"open-event-sheet",e.id,"row-title"):html(plannerName))}${td(`<div class="rp-meals">${floorSummary(e,result)}</div>`)}
      ${td(floorList(e)+flag([floorReview,barReview].includes("stale")?"Review staffing":e.mailStatus?.Staffing==="Submitted"?"PE":e.mailStatus?.Staffing||E.staffingCompletion(e),"staffing",e.id)+button("Edit floor","staffing",e.id,"quiet"))}
       ${td(button(bar,"bar-staffing",e.id,"quiet")+barBadge+staffShiftSummary(e.barShifts||[]))}
      ${td(showCalc?flag(calcLabel,"staff-calc",e.id)+staffShiftSummary(result.shifts):"—","staff-calc-cell")}${td(button(actual==null||actual===""?"—":hour(actual)+" hrs","staff-calc",e.id,"quiet"))}
      ${td(orderSummary(e,"Drinks")+(e.drinksCommercialStatus?'<span class="sub">'+html(e.drinksCommercialStatus.approval+" · "+e.drinksCommercialStatus.payment)+'</span>':""))}${td(orderSummary(e,"CCLG"))}
       ${td(orderSummary(e,"Linen"))}${td(orderSummary(e,"Ice"))}${td(orderSummary(e,"Furniture"))}${td(compactStatus(dispatchLabel,"event-dispatch",e.id,"Dispatch"),"dispatch-mark")}${rights.delete?td(canEditEvent(e)?binButton(e,html):"","bin-cell"):""}</tr>`;
  };
  const filter=e=>(!venueFilter||e.venueId===venueFilter)&&(!plannerFilter||e.plannerId===plannerFilter);
  const visibleColumnCount=(planDetailView==="overview"?11:8)+Number(!!rights.delete);
  const weekRows=groups.map(w=>{
   const visible=w.plans.map(q=>({q,events:visiblePlanEvents(E.eventList(state,q).filter(filter))}));
   const count=visible.reduce((n,x)=>n+x.events.length,0),closed=collapsedWeeks.has(w.start)||(!count&&!expandedEmptyWeeks.has(w.start)),label=range(w);
   const head='<tr class="five-week-heading" '+(visible.length===1?'data-five-drop="'+html(visible[0].q.id)+'" ':'')+'data-week-heading="'+html(w.start)+'"><th colspan="'+visibleColumnCount+'" scope="rowgroup">'+button((closed?"▸ ":"▾ ")+label+" · "+count+" events","toggle-five-week",w.start,"five-week-toggle")+'</th></tr>';
   if(!visible.length)return head+(closed?"":'<tr><td colspan="'+visibleColumnCount+'" class="empty">No separate planning period'+(allowed("plan:manage")?' '+button("New plan","new-five-plan",w.start,"quiet"):"")+'</td></tr>');
   return head+visible.map(({q,events})=>{
    const active=q.id===state.selected;
    const header='<tr class="five-plan-heading'+(active?' selected':'')+'" data-five-drop="'+html(q.id)+'"'+(closed?' hidden':'')+'><th colspan="'+visibleColumnCount+'">'+button(range(q)+(active?" · Selected":" · Select"),"select-five-plan",q.id,"quiet")+(allowed("plan:manage")?" · Drop event here":"")+'</th></tr>';
    const rows=events.map(e=>closed?row(e).replace("<tr ","<tr hidden "):row(e)).join("")||'<tr data-plan-row="'+html(q.id)+'"'+(closed?' hidden':'')+'><td colspan="'+visibleColumnCount+'" class="empty">No events match this planning period.</td></tr>';
    return header+rows;
   }).join("");
  }).join("");
  return `<div class="rp-tools"><div class="bar planning-period-bar rp-toolbar"><h1>Event Planning · ${PMode==="five"?"5 weeks":PMode==="month"?"Monthly":PMode==="year"?"Yearly":"Weekly"}</h1><div class="tools planning-period-toolbar" aria-label="Planning actions">
    ${dateControls("Planning view")}
    ${PMode==="five"?button("‹ Previous","move-five-week","-1")+button("Today","five-today")+button("Next ›","move-five-week","1"):PMode==="week"?button("‹ Previous","move-week","-1")+button("Next ›","move-week","1"):""}
    <details class="rp-more"><summary>More ▾</summary><div>${canReport()?button("View report","tab","Report"):""}${printButton("Print planning sheet","print-planning")}
    ${["Finance","OPM"].includes(role)?button("View staffing rates","finance-rates"):""}
    ${allowed("plan:edit")?button("Upload event sheet","event-sheet")+button("Email staffing plan","email-staffing") :""}</div></details>${rights.intro?button("✉ Email clients","introductions","","primary"):""}${rights.batchFields?.length?button("Batch Assign","batch-assign"):""}${rights.add?button("+ Add event","add-event","","primary"):""}
  </div></div>
  <div class="estate-modes">${["week","month","five","year"].map((v,i)=>button(["Week","Month","5 weeks","Year"][i],"estate-mode",v,PMode===v?"primary":"secondary")).join("")}</div>
  <div class="milestones"><strong>Fri · Staffing</strong><strong>Mon · Drinks</strong><strong>Tue · Unit list</strong>
   <label><input id="show-calc" type="checkbox" ${showCalc?"checked":""}> Staff calculation</label>
   ${PMode==="week"?`<label><input id="browse-days" type="checkbox" ${browse?"checked":""}> By date</label>`:""}
   <label><input id="attention" type="checkbox" ${attention?"checked":""}> Needs attention</label></div>
  <div class="tools planning-view-switch" role="group" aria-label="Planning view">${[["overview","Overview"],["staffing","Staffing Details"],["orders","Orders & Dispatch"]].map(([id,label])=>button(label,"plan-detail",id,planDetailView===id?"primary":"secondary")).join("")}</div>
  <div class="legend supplier-key" aria-label="Status key"><span class="rp-saved">Saved shifts</span><span class="rp-suggested">Suggested shifts</span><span>✓ Saved</span><span>➤ Printed / sent</span><span>△ Review</span><span>◷ Pending</span><span>– Not required</span></div>
   <div class="tools compact-plan-filters">${viewFilters(true)}
  ${PMode==="month"?state.plans.filter(x=>x.start<=active.end&&x.end>=active.start).map(x=>button(dateText(x.start)+" – "+dateText(x.end),"jump-week",x.id)).join(""):""}</div>
  ${PMode==="month"?calendarPanel(es):""}
  <details class="grid-view-options"><summary>Grid view</summary><div class="tools">${select("grid-width","Column width",widths,preferences().width,'id="grid-width" aria-label="Column width"')}${select("grid-spacing","Row spacing",spacings,preferences().spacing,'id="grid-spacing" aria-label="Row spacing"')}${button("Use admin defaults","reset-grid")}</div></details>
  </div>${PMode==="five"?`<p class="five-week-range">${html(range({start:groups[0].start,end:groups[4].end}))} · Print, email and batch actions: ${fiveVisiblePlans().some(q=>q.id===p.id)?html(range(p)):"select a planning period"}</p>`:PMode!=="week"||browse?`<p class="notice">Date view only. Viewing these events together does not move their stock or purchase orders.</p>`:""}
   ${PMode==="year"?`<section class="annual-overview" aria-label="Annual planning overview">${Array.from({length:12},(_,i)=>{const key=year+"-"+String(i+1).padStart(2,"0"),total=monthTotals.get(key)||{count:0,pax:0};return `<div class="annual-month"><strong>${new Intl.DateTimeFormat("en-GB",{month:"short"}).format(new Date(Date.UTC(Number(year),i,1)))}</strong><b>${total.count}</b><span>events</span><small>${hour(total.pax)} guests</small></div>`;}).join("")}</section>`:""}
  ${table(heads,PMode==="five"?weekRows:es.map(row).join("")||empty(role==="Planner"?"No assigned events match this view.":"No events match this view.",visibleColumnCount),"weekly compact-weekly "+planDetailView+"-view"+(PMode==="five"?" five-week-grid":""))}
`;
}
function bookingV2(e,k) {
  const b=e.bookings[k];if(!b)return;
  const type=M.supplierType(k), title=`${k==="CCG"?"CCLG PO":k} · ${eventLabel(e)}`, profile=profileHTML(E.venueFor(state,e));
  const explicit=b.userSet||b.status!=="Not required",current=explicit?b.status:M.bookingDefault(state,e,k);
  const note=k==="Furniture"?"Furniture uses a separate supplier and PO. Dry Hire venues do not provide CCLG or furniture.":k==="Linen"?"Linen uses the assigned CCLG supplier by default but keeps its own PO status. Change supplier to override.":k==="Ice"?"Choose Raga-Unit, Venue provided or an ICE supplier. Unit ice is dispatched without a warehouse stock count.":"Check the venue facilities and select the CCLG supplier.";
  const iceReview=k==="Ice"?E.iceAvailabilityReview(e,E.venueFor(state,e)):null;
  const iceNotice=iceReview?.halls.length?`<p class="notice warning">${html(iceReview.label)} · ${html(iceReview.halls.map(h=>(h.hall||"Unassigned hall")+": "+h.status).join(" | "))}. Enter cubed and crushed ice bags separately in Ice PO; Co-Ordinator reviews any additional charge.</p>`:"";
  const choices=[["","No supplier"],...(k==="Ice"?[["Warehouse / Unit","Raga-Unit"],["Venue provided","Venue provided"]]:[]),...(k==="Linen"?[["__inherit__","Use CCLG supplier (default)"]]:[]),...M.contactsFor(state,type).map(x=>[x.name,x.name])];
  if(b.supplier&&!choices.some(x=>x[0]===b.supplier))choices.push([b.supplier,b.supplier+" (saved)"]);
  if(!canEditEvent(e)){show(title,`<p>${flag(bookingLabel(e,k))} · ${html(b.supplier||"No supplier assigned")}</p>${profile}<p>${html(note)}</p>${iceNotice}`);return;}
  const unitBody=k==="CCG"&&allowed("unit:manage")&&(e.cclg?.finalised||e.cclg?.deliveries?.length)?'<p class="notice">This event’s Unit items come from its saved CCLG PO. Edit the CCLG PO to update the dispatch list.</p>':k==="CCG"&&allowed("unit:manage")?`<h3>CCLG items to send from Unit</h3><div id="ccg-entries">${(e.ccgUnit||[]).map(extraRow).join("")}</div>${button("+ Add Unit item","add-ccg-unit")}`:"";
  form(title,fields(select("status","Booking status",workflowOptions("booking",current),current)+select("supplier","Supplier · "+type,choices,k==="Linen"&&!b.supplierOverridden?"__inherit__":b.supplier)+(k==="Ice"?field("iceQty","Ice bags to dispatch from Unit",b.unitQty||"","number",'min="0" max="100000" step="1"'):""))+
    profile+`<p class="muted">${html(note)}</p>`+iceNotice+unitBody,f=>{
   const status=val(f,"status"),entered=val(f,"supplier"),supplier=k==="Linen"&&entered==="__inherit__"?e.bookings.CCG?.supplier||"":entered;
   const iceQty=k==="Ice"?E.quantity(f.get("iceQty")):0;
   if(k==="Ice"&&supplier==="Warehouse / Unit"&&status!=="Not required"&&!iceQty)throw Error("Enter the quantity of ice bags to send from Unit.");
   if(["Supplier assigned","Order sent","Confirmed"].includes(status)&&!supplier)throw Error("Choose a supplier before marking it assigned, sent or confirmed.");
      Object.assign(b,{status,supplier:status==="Not required"?"":supplier,userSet:true,...(k==="Ice"?{unitQty:status==="Not required"||supplier!=="Warehouse / Unit"?0:iceQty}:{}),...(k==="Linen"?{supplierOverridden:entered!=="__inherit__"}:{})});
   if(k==="CCG"&&e.bookings.Linen&&!e.bookings.Linen.supplierOverridden&&e.bookings.Linen.status!=="Not required")e.bookings.Linen.supplier=b.supplier;
   if(k==="CCG"&&!e.cclg?.finalised&&!e.cclg?.deliveries?.length)e.ccgUnit=readExtraRows(f);
      E.markChange(e,false);store(`${k==="CCG"?"CCLG":k} booking saved.`);
    }, {extra:(k==="CCG"&&canCCLG(e)?button("Build CCLG PO","cclg",e.id):"")+(k==="CCG"&&canCCLG(e)&&e.cclg?.deliveries?.length?button("Review CCLG email","email-cclg",e.id):"")+(k==="Ice"&&canCCLG(e)?button(e.ice?.deliveries?.length?"Open Ice PO":"Build Ice PO","match-cclg",e.id+"|Ice"):"")});
}
const liveBarRoles=["Bar staff","Mixologist"];
const liveShiftRoles=["Floor waiter",...liveBarRoles,...M.specialistRoles.filter(r=>r!=="Kitchen Porter")];
function staffRoleLabel(role){return role==="Floor waiter"?"Floor Staff":role==="Bar staff"?"Bar Staff":role;}
function staffTimeSuggestion(e,role,count){return staffingShiftSuggestion(M,e,role,count,state.staffMatrix);}
// Read-only timing projection; never writes to actual allocations or matrix.
function staffTimingProjection(state,event){
 const t=M.staffingTimingConfig(event.calc||{}),recommendation=M.staffingSuggestions(state,event);
 const count=(role,kind)=>{
  const required=E.staffCount(event.staffing,role);
  return required>0||event.staffing?.countReview?.[kind]?required:recommendation[kind]?.count||0;
 };
 const roles=liveShiftRoles.map(role=>{
  const kind=Object.keys(M.staffingRoles).find(k=>M.staffingRoles[k]===role);
  const n=count(role,kind),shift=staffTimeSuggestion(event,role,n);
  let minutes=null;
  try{if(n>0)minutes=M.actualShift({...shift,count:n}).minutes;}catch{}
  return {role,count:n,start:shift.start,end:shift.end,minutes};
 });
 const time=(v)=>/^([01]\d|2[0-3]):[0-5]\d$/.test(v||"")?Number(v.slice(0,2))*60+Number(v.slice(3)):null;
 const sessions=[["Breakfast",t.breakfastStart,t.breakfastEnd],["Lunch",t.lunchStart,t.lunchEnd],["Reception",t.receptionStart,t.dinnerStart],["Dinner",t.dinnerStart,t.dinnerFinish],["Event",event.arrivalTime,t.eventFinish]].map(([name,start,end])=>{
  const a=time(start),b=time(end),minutes=a==null||b==null||a===b?null:(b-a+1440)%1440;
  const row=recommendation.floor.rows.find(r=>r.session===name||r.name===({Breakfast:"Breakfast",Lunch:"Lunch buffet",Dinner:"Table service"})[name]);
  const staff=row?.staff??null;
  return {name,start:start||"",end:end||"",minutes,staff,labourMinutes:minutes==null||staff==null?null:minutes*staff};
 });
 return {roles,sessions};
}
function batchPlanHTML(state,event){
 let result;try{result=buildEventFloorPlan(state,event,M);}catch(error){return '<p class="notice">'+html(error.message)+'</p>';}
 if(!result.enabled)return "";
 const clock=n=>String(Math.floor(n%1440/60)).padStart(2,"0")+":"+String(n%60).padStart(2,"0")+(n>=1440?" +1d":"");
 return journeyReview(event,result)+'<h4>Suggested floor staff batches</h4>'+
 (result.complete&&result.shifts.length&&!event.waiterShifts?.length?'<button type="button" data-use-floor-batches class="quiet">Use suggested batches</button>':"")+
 (result.shifts.length?table(["Qty","Reporting","Finish","Break (min)","Labour hrs"],result.shifts.map(r=>"<tr>"+[r.count,clock(r.start),clock(r.end),r.breakStart==null?r.breakMinutes:clock(r.breakStart)+" · "+r.breakMinutes,(r.paidMinutes/60).toFixed(2)].map(v=>'<td style="color:#b91c1c">'+html(v)+'</td>').join("")+"</tr>").join("")):"")+
 (result.warnings.length?'<p class="notice">'+html(result.warnings.join(" · "))+'</p>':"")+
 (result.shortages.length?'<p class="notice">'+html(result.shortages.map(r=>clock(r.start)+"–"+clock(r.end)+": "+r.missing+" short").join(" · "))+'</p>':"")+
 (result.shifts.length?'<p>Suggested labour: '+html((result.paidMinutes/60).toFixed(2))+' hrs · Saved shifts unchanged.</p>':"");
}

function staffTimingProjectionHTML(state,event,ratioExpanded=false){
 const projection=staffTimingProjection(state,event);
 const clock=x=>html(x||"Not set"),duration=n=>n==null?"Needs timings":hour(n/60)+" hrs";
 const calc=M.staffCalc(state,event),sessionRows=projection.sessions.filter(r=>r.name!=="Event"&&(r.start||r.end||calc.rows.some(x=>x.session===r.name)));
 const ratios=calc.rows.filter(r=>r.ratioKey);
 const rowHTML=(r,x)=>{
  const value=x?event.calc?.[x.ratioKey]||"":"";
  const available=x?M.sessionStaffRatioOptions(state.staffMatrix,r.name,x.ratioBasis):[];
  const opts=x?[["","Admin default · "+x.ratioDefault],...available.map(v=>[v,v]),...(value&&!available.includes(value)?[[value,value+" · saved"]]:[])]:[];
  const ratio=x?'<select name="'+html(x.ratioKey)+'" aria-label="'+html(r.name+" "+x.ratioBasis+" staffing ratio")+'" style="border:0;background:transparent;color:'+(value?'inherit':'#b91c1c')+';font-weight:'+(value?'700':'400')+'">'+options(opts,value)+'</select>':"—";
  return "<tr>"+td(html(r.name+(x?" · "+x.ratioBasis:"")))+td(clock(r.start))+td(clock(r.end))+td(duration(r.minutes))+
   '<td class="staff-ratio-col" '+(ratioExpanded?"":"hidden")+'>'+html(x?x.ratioQuantity+" "+x.ratioBasis:"—")+'</td><td class="staff-ratio-col" '+(ratioExpanded?"":"hidden")+'>'+ratio+'</td>'+
   '<td style="color:#b91c1c;text-align:right">'+html(x?.staff??"—")+'</td></tr>';
 };
 return '<div class="tools"><button type="button" data-staff-ratios aria-expanded="'+ratioExpanded+'" class="quiet">'+(ratioExpanded?"Hide ratios":"Ratios ▸")+'</button></div>'+
 '<div class="staff-live-table-wrap"><table class="staff-live-table"><thead><tr><th>Session</th><th>Start</th><th>Finish</th><th>Duration</th><th class="staff-ratio-col" '+(ratioExpanded?"":"hidden")+'>Basis</th><th class="staff-ratio-col" '+(ratioExpanded?"":"hidden")+'>Staff ratio</th><th>Suggested staff</th></tr></thead><tbody>'+
 sessionRows.map(r=>{const rows=ratios.filter(x=>x.session===r.name);return rows.length?rows.map(x=>rowHTML(r,x)).join(""):rowHTML(r,null);}).join("")+'</tbody></table></div>'+
 batchPlanHTML(state,event)+
 (calc.missing.length?'<p class="muted">'+html(calc.missing.join(" · "))+'</p>':"")+
 (event.waiterShifts?.length&&ratios.some(x=>event.calc?.[x.ratioKey])?'<p class="muted">Ratio override: review saved shifts against updated staffing suggestions.</p>':"")+

 '<div class="staff-timing-projection">'+projection.roles.filter(r=>r.count>0||["Floor waiter","Bar staff"].includes(r.role)).map(r=>'<span><strong>'+html(staffRoleLabel(r.role))+'</strong> '+clock(r.start)+' – '+clock(r.end)+' · '+(r.count?r.count+" staff · "+(r.minutes==null?"Needs timings":hour(r.minutes/60)+" labour hrs"):"No staff count")+'</span>').join("")+'</div>';
}
function staffShiftRow(shift={},primary=null,status="saved"){
 const canonical=E.canonicalStaffRole(shift.role),shiftRole=liveShiftRoles.includes(canonical)?canonical:"";
 if(!shiftRole)throw Error("Kitchen or unsupported shift must be managed in its own department.");
 const label=staffRoleLabel(shiftRole);
 const breakMinutes=shift.breakMinutes??(shift.breakStart||shift.breakEnd?M.actualShift(shift).breakMinutes:0);
 const input=(key,title,value,type="text",attrs="")=>'<input aria-label="'+html(title)+'" name="allocation'+key+'" type="'+type+'" value="'+html(value??"")+'" '+attrs+'>';
 const hidden=(key,value)=>input(key,key,value,"hidden");
 const finance=!!shift.financeExtraId;
 const roleMarkup=finance?'<strong>'+html(label)+'</strong>'+hidden("Role",shiftRole)+'<small class="sub">'+html(shift.financeStatus||"Finance extra")+'</small>':primary?'<strong>'+html(label)+'</strong>'+hidden("Role",shiftRole):'<small class="muted">Additional shift</small><select name="allocationRole" aria-label="Staff role">'+options(liveShiftRoles.filter(r=>staffGroup(r)===staffGroup(shiftRole)),shiftRole)+'</select>';
 const required=primary?'<input aria-label="'+html(label)+' required" '+(primary.kind?'data-role-count="'+primary.kind+'" ':"")+'data-required-index="'+primary.index+'" type="number" name="staff'+primary.index+'" min="0" max="1000" step="1" value="'+html(primary.required)+'">':'<small class="muted">Split</small>';
 const agency=primary?'<input type="hidden" name="roleAgency'+primary.index+'" value="'+html(primary.agency)+'">':"";
 const actions=finance?(shift.cancelled?'<small>Cancelled</small>':shift.financeChanged&&shift.latest?'<button type="button" data-review-finance-staff="'+html(shift.financeExtraId)+'">Review change</button>':shift.financeChanged?'<button type="button" data-cancel-finance-staff="'+html(shift.financeExtraId)+'">Confirm cancellation</button>':status==="pending"?'<small>Enter shift times</small>':'<small>Linked</small>'):primary?'<button type="button" class="quiet" data-op="staff-use-suggestion" data-staff-apply'+(status==="pending"?"":" hidden")+'>Use suggestion</button><button type="button" class="quiet danger" data-op="staff-clear-shift" data-staff-clear'+(status==="pending"?" hidden":"")+'>Clear shift</button>':button("Remove","remove-entry","","quiet danger");
 return '<tr class="entry shift-row'+(primary?' staff-required-row':'')+'" data-live-shift data-staff-state="'+status+'"'+(primary?' data-staff-primary="'+primary.index+'"':'')+(primary?.hidden?' hidden':'')+'>'+
  td(roleMarkup+hidden("FinanceId",shift.financeExtraId||"")+hidden("FinanceRevision",shift.financeExtraRevision||"")+hidden("Cancelled",shift.cancelled?"1":"")+hidden("CancellationReason",shift.cancellationReason||"")+hidden("Draft",status)+hidden("Label",shift.label||label+" shift")+'<small class="muted staff-row-status" data-staff-row-status>'+ (status==="pending"?"Suggested · not saved":status==="saved"?"Saved shift":"New shift")+'</small>'+(shift.label?'<small class="sub">'+html(shift.label)+'</small>':''))+
  td(input("Count",label+" shift staff",shift.count,"number",'min="0" max="1000" step="1"'+(finance?' readonly':""))+(primary?'<details><summary>Target <span>'+html(primary.required)+'</span></summary>'+required+'</details>':''))+
  td('<select aria-label="'+html(label+" opening")+'" name="allocationStart">'+options(halfHourChoices(shift.start),shift.start)+'</select>')+
  td('<select aria-label="'+html(label+" closing")+'" name="allocationEnd">'+options(halfHourChoices(shift.end),shift.end)+'</select>')+
  td('<select aria-label="'+html(label+" break minutes")+'" name="allocationBreak">'+options(breakMinuteChoices(breakMinutes),breakMinutes)+'</select>' +'<span class="staff-break-window" data-break-window '+(shift.breakStart||shift.breakEnd?"":"hidden")+'>'+input("BreakStart",label+" break start",shift.breakStart||"","time")+input("BreakEnd",label+" break finish",shift.breakEnd||"","time")+'</span>')+
  td('<span data-shift-hours>Not allocated</span>')+td(input("Description",label+" description",shift.description||"","text",'maxlength="240" style="border:0;background:transparent"'))+
  td(agency+'<select name="allocationAgency" aria-label="'+html(label)+' '+(primary?"agency":"shift agency")+'">'+options(agencyChoices(shift.agencyId,shiftRole),shift.agencyId||"")+'</select>')+
  td(actions)+'</tr>';
}
function staffRowRecord(value){
 const role=value("Role"),status=value("Draft");
 if(status==="pending"||status==="cleared")return null;
 if(!["active","saved"].includes(status)||!liveShiftRoles.includes(role))throw Error("Invalid staffing shift.");
 const count=value("Count")===""?NaN:Number(value("Count"));
 if(status==="active"&&!(count>0))throw Error("Enter a positive staff count for the new "+staffRoleLabel(role)+" shift.");
 return {...(value("FinanceId")?{financeExtraId:value("FinanceId"),financeExtraRevision:Number(value("FinanceRevision")),...(value("Cancelled")==="1"?{cancelled:true,cancellationReason:value("CancellationReason")}: {})}:{}),role,label:value("Label").trim()||role+" shift",agencyId:value("Agency"),count,start:value("Start"),end:value("End"),description:value("Description").trim(),breakMinutes:Number(value("Break")||0),...(value("BreakStart")||value("BreakEnd")?{breakStart:value("BreakStart"),breakEnd:value("BreakEnd")}:{})};
}
function readLiveStaffRows(f){
 const fields=["FinanceId","FinanceRevision","Cancelled","CancellationReason","Role","Agency","Label","Description","Count","Start","End","Break","BreakStart","BreakEnd","Draft"];
 const columns=Object.fromEntries(fields.map(k=>[k,f.getAll("allocation"+k)]));
 if(fields.some(k=>columns[k].length!==columns.Role.length))throw Error("Invalid staffing rows.");
 return columns.Role.flatMap((role,i)=>{
  const record=staffRowRecord(k=>String(columns[k][i]??""));
  return record?[record]:[];
 });
}
function staffRowField(row,key){return row.querySelector('[name="allocation'+key+'"]');}
function staffRowState(row,status){
 staffRowField(row,"Draft").value=status;row.dataset.staffState=status;
 const note=row.querySelector("[data-staff-row-status]");if(note)note.textContent=status==="cleared"?"Cleared · not saved":status==="pending"?"Suggested · not saved":status==="saved"?"Saved shift":"New / edited shift";
 const apply=row.querySelector("[data-staff-apply]"),clear=row.querySelector("[data-staff-clear]");
 if(apply)apply.hidden=!["pending","cleared"].includes(status);if(clear)clear.hidden=["pending","cleared"].includes(status);
}
function shiftConfig(e,f){return {...e.calc,...Object.fromEntries(Object.keys(globalThis.WeeklyImport.eventTimes).filter(k=>f.elements[k]).map(k=>[k,f.elements[k].value]))};}
function updatePendingStaffRows(frm,e){
 for(const row of frm.querySelectorAll("[data-staff-primary]")){
  if(staffRowField(row,"Draft").value!=="pending")continue;
  const i=row.dataset.staffPrimary,required=frm.elements["staff"+i]?.value??"",role=staffRowField(row,"Role").value,kind=Object.keys(M.staffingRoles).find(k=>M.staffingRoles[k]===role);
  const count=required===""&&kind?M.staffingSuggestions(state,{...e,sessions:e.sessions||[]})[kind]?.count:required;
  const suggestion=staffTimeSuggestion(e,role,count);
  for(const [key,v] of Object.entries({Count:suggestion.count,Start:suggestion.start,End:suggestion.end,Break:suggestion.breakMinutes})){const f=staffRowField(row,key);if(f.options&&v&&!Array.from(f.options).some(o=>o.value==v))f.add(new Option(v,v));f.value=v;}
  if(row.dataset.agencyEdited!=="yes")staffRowField(row,"Agency").value=frm.elements["roleAgency"+i]?.value||"";
 }
}


function staffCalcPanel(e,{legacy=false}={}){
  if(rights.staffView===false)return eventDetails(e);
  const s=e.staffing,c=M.staffingTimingConfig(e.calc||{}),p=E.venueFor(state,e),eventTimes=globalThis.WeeklyImport.eventTimes;
  const title="Staffing Planner · "+eventLabel(e),roles=E.staffRoles(s),timingFields=Object.entries(eventTimes).filter(([key])=>key!=="canapeStart").map(([key,label])=>[key,key==="receptionStart"?"Reception / Canapé starts":label]);
  const wine=M.wineStaffingSuggestion(state,e);
  const wineHint=wine.required?'<p class="notice'+(wine.count==null||wine.assigned<wine.count?' warning':'')+'">Wine table service · '+html(String(wine.pax))+' guests · '+html(String(E.staffCount(s,"Wine waiter")))+' wine waiters assigned. '+(wine.count==null?"Configure wine waiter ratio and Dinner PAX in Admin calculation settings.":html(String(wine.count))+" suggested · "+html(String(wine.ratio))+" guests per waiter. "+(wine.assigned<wine.count?"Review shortfall before service.":"Allocation meets configured ratio."))+'</p>':"";
  const header=`<div id="staff-calc-result" tabindex="-1" aria-live="polite"><strong>${html(p?.name||"Venue not set")}</strong> · ${html(dateText(e.date,true))} · ${html(e.sessions.map(row=>row.name+" "+row.pax+" guests").join(" / "))}</div>`+wineHint;
  const times=timingFields.filter(([key])=>key==="arrivalTime"?e.arrivalTime:c[key]).map(([key,label])=>`<span><strong>${html(label)}</strong> ${html((key==="arrivalTime"?e.arrivalTime:c[key])==="00:00"&&key==="eventFinish"?"00:00 next day":key==="arrivalTime"?e.arrivalTime:c[key])}</span>`).join("");
  const timingSummary=times?`<div class="legend">${times}</div>`:"";
  const suggestionMarkup=(preview,_staged={},onlyKind="")=>{
    const {floor:floorValues,bar:barValues}=staffingSessionSuggestions(M,e,preview);
    return onlyKind?html((onlyKind==="floor"?floorValues:barValues).join(" / ")):'<p>Floor B / L / D: '+html(floorValues.join(" / "))+' · Bar B / L / D: '+html(barValues.join(" / "))+'</p>';
  };
  const shiftTable=rows=>table(["Shift","Staff","Shift times","Break (min)","Hours","Description"],rows.map(x=>`<tr>${td(html(x.label))}${td(x.count)}${td(html(x.start+"–"+x.end))}${td(M.actualShift(x).breakMinutes)}${td(hour(M.actualShift(x).minutes/60))}${td(html(x.description||""))}</tr>`).join("")||empty("No shifts recorded.",6));
  if(!canEditEvent(e)||rights.staffEdit===false){
    const rates=role==="Finance"?table(["Agency contact","Role","Hourly rate","Single shift","Double shift"],
     state.staffRecords.filter(x=>x.id===s.managerId||Object.values(s.assignments||{}).includes(x.id)||s.teamId&&(x.agencyId===s.teamId||x.agency&&M.norm(x.agency)===M.norm(agencyName(s))))
      .map(x=>`<tr>${td(html(x.name))}${td(html(x.role))}${td(displayMoney(x.rate))}${td(displayMoney(x.singleShiftRate))}${td(displayMoney(x.doubleShiftRate))}</tr>`).join("")||empty("No applicable rates are recorded.",5)):"";
    show(title,header+timingSummary+'<p class="notice">Read-only staffing view: your account cannot edit staffing for this event.</p>'+rates+`<p>${flag(s.status)} · ${html(agencyName(s)||"No staffing agency assigned")}</p>`+
      table(["Role","Required","Floor Staff/Agency"],roles.filter(k=>E.staffCount(s,k)||roleAgency(s,k)).map(k=>`<tr>${td(html(k))}${td(E.staffCount(s,k))}${td(html(nameOf(state.teams,roleAgency(s,k)||s.teamId)))}</tr>`).join("")||empty("No staffing roles recorded for this event.",3))+
      suggestionMarkup(M.staffingSuggestions(state,e))+"<h3>Floor Staff shifts</h3>"+shiftTable(e.waiterShifts||[])+"<h3>Bar Staff shifts</h3>"+shiftTable(e.barShifts||[])+"<h3>Other and kitchen hourly shifts</h3>"+shiftTable(e.specialShifts||[])+"<h3>Chef pay shifts</h3>"+table(["Agency","Chef","Staff","Pay shift"],(s.chefAssignments||[]).map(x=>"<tr>"+td(html(nameOf(state.teams,x.agencyId||s.teamId)))+td(html(x.name||"—"))+td(x.count)+td(html(x.shift))+"</tr>").join("")||empty("No chef shifts recorded.",4)));
    return;
  }

  let batchDraftApplied=false;

  const counterMeals=(e.floorBasis||[]).filter(x=>x.pax&&M.usesCounterStaffing(x));
  const configFrom=f=>{
   const inputs={...e.calc?.counterInputs};
   counterMeals.forEach((x,i)=>{
    const count=Number(f.get("counterCount"+i)),team=Number(f.get("counterTeam"+i));
    if(!count&&!team)delete inputs[x.session];
    else inputs[x.session]={...(count?{count}:{}),...(team?{team}:{})};
   });
   return M.staffingTimingConfig({...e.calc,counterInputs:inputs});
  };
  const matrix=M.cleanStaffMatrix(state.staffMatrix);
  const balance=candidate=>M.staffCalc(state,candidate).rows.filter(x=>x.counter).map(x=>{
   const p=x.counter;
   return "<tr>"+[x.session,x.liveStation?"—":p.base,p.duty+" included",x.liveStation?"—":p.opening,x.liveStation?"—":p.closing,p.staff,x.timingMissing?"Confirm service timings":p.counters<p.suggested?"Check capacity · "+p.suggested+" suggested":"—"].map(y=>td(html(String(y)))).join("")+"</tr>";
  }).join("");
  const counterTools=counterMeals.length?'<section class="panel"><h3>Buffet, thali &amp; Live Station teams</h3><p>Leave blank to use Event Sheet counters and Admin defaults. Live Stations use staff per counter, not per item.</p>'+
   table(["Meal","Guests","Counters","Staff per counter"],counterMeals.map((x,i)=>{
    const v=c.counterInputs?.[x.session]||{};
    const input=(key,value,placeholder,max)=>'<input type="number" name="'+key+i+'" min="1" max="'+max+'" step="1" aria-label="'+html(x.session+" "+key)+'" placeholder="'+placeholder+'" value="'+html(String(value??""))+'">';
    return "<tr>"+td(html(x.session))+td(x.pax)+td(input("counterCount",v.count,x.counters||(M.basisCounterKind(x)==="live"?1:Math.ceil(x.pax/matrix.counterGuests)),1000))+td(input("counterTeam",v.team,M.basisCounterKind(x)==="live"?matrix.liveStationTeam:matrix.counterTeam,100))+"</tr>";
   }).join(""))+'<div data-counter-preview aria-live="polite">'+table(["Meal","Ratio","Counters","Open","Close","Total","Capacity"],balance(e))+"</div></section>":"";


  const renderAdvice=(frm,candidate,actual)=>{
   for(const row of frm.querySelectorAll("[data-staff-calculated]"))row.remove();
   const preview=M.staffingSuggestions(state,candidate);
   for(const primary of actual.filter(r=>r.hasAttribute("data-staff-primary"))){
    const role=staffRowField(primary,"Role").value,key=Object.keys(M.staffingRoles).find(k=>M.staffingRoles[k]===role);
    const wine=role==="Wine waiter"?M.wineStaffingSuggestion(state,candidate):null;
    if(!key&&!wine?.required)continue;
    const rec=key?preview[key]:wine,known=Math.max(0,...(rec.rows||[]).map(x=>x.staff)),n=rec.count??(known||null),target=E.staffCount(candidate.staffing,role);
    let warning=rec.missing?.length?"Check floor plan / service: "+rec.missing.join(" · "):n==null?key==="bar"?"Review bar service, package and guest counts":"Calculation pending":"";
    if(n!=null&&(target>0||candidate.staffing.countReview?.[key])&&target<n)warning+=(warning?" · ":"")+"Target below calculation";
    let batches=[],blocked=rec.count==null;if(key==="floor"&&!blocked)try{const plan=buildEventFloorPlan(state,candidate,M);if(plan.enabled){if(plan.complete)batches=editableFloorBatches(plan);else{blocked=true;warning+=(warning?" · ":"")+(plan.warnings.join(" · ")||"Review batch coverage");}}}catch{blocked=true;warning+=(warning?" · ":"")+"Review proposed shift timings";}
    if(batches.length&&(target>0||candidate.staffing.countReview?.floor)&&target<batches.reduce((sum,b)=>sum+b.count,0)&&!warning.includes("Target below"))warning+=(warning?" · ":"")+"Target below batch total";
    const shiftRows=batches.length?batches:[blocked?{}:staffTimeSuggestion(candidate,role,n)];
    const matching=actual.filter(r=>staffRowField(r,"Role").value===role&&!staffRowField(r,"FinanceId").value);
    let anchor=primary;
    shiftRows.forEach((shift,i)=>{
   let hours="—";if(shift.count&&shift.start&&shift.end)try{hours=hour(M.actualShift(shift).minutes/60);}catch{}
   const qty=batches.length?shift.count:n==null?"—":(rec.count==null?"≥":"")+n,per=key==="floor"?" · B/L/D "+staffingSessionSuggestions(M,candidate,preview).floor.join("/"):"";
   const hint="Calculated "+qty+per+(warning?" · "+warning:"");
   const details=warning&&i===0?'<span title="'+html(warning)+'" aria-label="'+html(warning)+'"> ⚠</span>':"";
   const tip=rec.missing?.length?' title="'+html(rec.missing.join(" · "))+'"':"";
   if(matching[i])anchor=matching[i];
     anchor.insertAdjacentHTML("afterend",'<tr class="staff-calc-row" data-staff-calculated'+tip+'><td>'+html(batches.length?"Calc batch "+(i+1):"Calculated")+'</td><td><span data-staff-suggestion="'+html(key||role)+'" title="'+html(hint)+'">'+html(qty)+'</span>'+details+'</td>'+[shift.start||"—",shift.end||"—",shift.breakMinutes??"—",hours].map(v=>td(html(v))).join("")+'<td colspan="3"></td></tr>');
     anchor=anchor.nextElementSibling;
    });
   }
  };
  form(title,header+counterTools+staffingControls(e)+
   '<div data-mileage></div><details data-travel><summary>Shift hours & transport estimate</summary><p>One pickup route per agency and time. Arrival includes 30 minutes before shift. Seats estimate only. Use Vehicle travel for agreed costs.</p><div data-waves></div></details>' ,async f=>{
   if($("staff-chef-editor")?.hasUnsavedStaffing?.())throw Error("Save Kitchen Staffing before saving Operations staffing.");
   const actual=readLiveStaffRows(f);actual.forEach(M.actualShift);
   const linkedStaff=actual.filter(r=>r.financeExtraId),standard=actual.filter(r=>!r.financeExtraId);
   const floor=standard.filter(r=>r.role==="Floor waiter"),bar=standard.filter(r=>liveBarRoles.includes(r.role)),specialties=standard.filter(r=>M.specialistRoles.includes(r.role));
   if([floor,bar,specialties].some(rows=>rows.length>50))throw Error("Up to 50 actual shifts per staffing group are supported.");
   const calc=configFrom(f);
   if(batchDraftApplied){
   const live=buildEventFloorPlan(state,{...e,calc},M);
       validateEditableFloorBatches(floor,live,M.cleanBatchSettings(state.staffMatrix.batchSettings),f.has("batchRestConfirmed"));
   if(floor.reduce((n,r)=>n+r.count,0)!==E.quantity(val(f,"staff"+roles.indexOf("Floor waiter"))))throw Error("Floor staff total must match the allocated batch counts.");
      }
   const countReview={...s.countReview},counts=Object.fromEntries(roles.map((k,i)=>[k,["Chef","Event Manager"].includes(k)?E.staffCount(s,k):E.quantity(val(f,"staff"+i))]));
      for(const [kind,key] of Object.entries(M.staffingRoles)){
   const raw=val(f,"staff"+roles.indexOf(key));
   if(raw==="")delete countReview[kind];else countReview[kind]={source:"manual"};
      }
   const managerAssignments=f.getAll("additionalManagerId").map((managerId,i)=>{const id=String(f.getAll("managerFinanceId")[i]||"");return {managerId:String(managerId),managerShift:String(f.getAll("additionalManagerShift")[i]||"Single"),...(id?{financeExtraId:id,financeExtraRevision:Number(f.getAll("managerFinanceRevision")[i])}:{})};}).filter(m=>m.managerId);
   const managerIds=[val(f,"manager"),...managerAssignments.map(m=>m.managerId)].filter(Boolean);
   if(new Set(managerIds).size!==managerIds.length)throw Error("The same Event Manager cannot be assigned twice.");
   const current=event(e.id);if(!current)throw Error("Event is no longer available. Reopen Staffing Planner.");
   const trips=mileage();
       current.calc=calc;current.financeStaffShifts=linkedStaff;current.waiterShifts=floor;current.barShifts=bar;current.specialShifts=[...specialties,...(current.specialShifts||[]).filter(x=>x.role==="Kitchen Porter")];
   const chefAssignments=s.chefAssignments||[];
      for(const k of ["Chef","Kitchen Porter"])counts[k]=E.staffCount(s,k);
      counts["Event Manager"]=(val(f,"manager")?1:0)+managerAssignments.filter(m=>!m.financeExtraId).length||(!s.managerId&&!(s.managerAssignments||[]).length?E.staffCount(s,"Event Manager"):0);
   const roleAgencies=Object.fromEntries(roles.flatMap((k,i)=>f.has("roleAgency"+i)?[[k,val(f,"roleAgency"+i)]]:[]));
      current.staffing={...s,journeys:trips.rows,...(role==="OPM"&&f.has("plannerPayShift")?{plannerPay:{useAssigned:!val(f,"staffingPlanner"),plannerId:val(f,"staffingPlanner")||current.plannerId,shift:val(f,"plannerPayShift")}}:{}),teamId:val(f,"agency"),managerId:val(f,"manager"),managerShift:val(f,"managerShift"),managerAssignments,chefAssignments,status:val(f,"status"),counts,countReview,roleAgencies:{...s.roleAgencies,...roleAgencies},assignments:{...s.assignments}};
   if(!legacy)return store("Staffing updated.");
      $("staff-calc-result").textContent="Calculating and saving…";
   if(await store("Staffing updated.",false)){staffCalcPanel(event(e.id),{legacy});const out=$("staff-calc-result");out.prepend(Object.assign(document.createElement("p"),{textContent:"Calculation saved."}));out.focus();}
    },{save:legacy?"Calculate and save":"Save staffing",extra:`<button type="button" data-sheet-preview="${html(e.id)}">Event Sheet preview</button>`+button("Upload event sheet","event-sheet",e.id)+(canNotifyStaff()?button("Email saved staffing","email-staffing",e.id)+button("WhatsApp saved staffing","whatsapp-staffing",e.id):"")});
  const frm=$("active-form");frm.dataset.staffEventId=e.id;bindStaffingControls(frm);refreshStaffLabour(frm);
  const outside=E.venueFor(state,e)?.transportArea==="outside";
  const mileage=outside?mountTravel(frm.querySelector("[data-mileage]"),state,e):()=>({rows:e.staffing?.journeys||[]});
  const travel=frm.querySelector("[data-travel]"),out=travel.querySelector("[data-waves]"),rates=new Map();
  travel.hidden=!outside;
  function travelEstimate(){
   if(!travel.open)return;
   try{
    const result=M.shiftTransport(readLiveStaffRows(new FormData(frm)));
    const time=n=>{const t=(n+1440)%1440;return String(Math.floor(t/60)).padStart(2,"0")+":"+String(t%60).padStart(2,"0")+(n<0?" −1":n>=1440?" +1":"");};
    out.innerHTML="<p>"+result.posts+" shift posts · "+result.peak+" peak before breaks · "+(result.minutes/60).toFixed(2)+" net hours</p>"+
     table(["Agency","Movement","Staff","Own travel","Seats","Vehicles"],result.waves.map((w,i)=>{
   const field=(label,k)=>td('<input type="number" aria-label="'+label+' '+i+'" style="width:6em" step="'+(k===2?'0.01':'1')+'" min="'+(k===1?'1':'0')+'" value="'+(rates.get(w.key)?.[k]??(k===0?0:k===1?byId(state.teams,w.agency)?.vehicleSeats||5:''))+'">');
   return '<tr data-wave="'+i+'">'+td(html(nameOf(state.teams,w.agency)||"Unassigned"))+td(w.direction+" "+time(w.time))+td(w.count)+field("Self travellers",0)+field("Seats",1)+td("—")+"</tr>";
     }).join(""))+'<p aria-live="polite"></p>';
    const price=()=>{
   let total=0,ready=true;const bundles=new Map();
     for(const tr of out.querySelectorAll("[data-wave]")){
   const w=result.waves[tr.dataset.wave],fields=[...tr.querySelectorAll("input")],values=fields.map(f=>f.value);
      rates.set(w.key,values);
   const [own,seats]=values.map(Number),n=own===w.count&&values[0]!==""?0:values[0]!==""&&Number.isInteger(own)&&own>=0&&own<w.count&&Number.isInteger(seats)&&seats>0?Math.ceil((w.count-own)/seats):null;
      const line=bundles.get(w.agency)||{Arrive:0,Leave:0,people:0};
      line[w.direction]+=n||0;if(w.direction==="Arrive")line.people+=w.count-own;
      bundles.set(w.agency,line);
      tr.cells[5].textContent=n??"—";ready&&=n!==null&&!!w.agency;total+=n||0;
     }
     let vehicle=0,paid=0,priced=true,known=true;
     for(const [id,row] of bundles){
      const team=byId(state.teams,id),runs=Math.max(row.Arrive,row.Leave);
      if(runs&&team?.vehiclePence==null)priced=false;else vehicle+=runs*(team?.vehiclePence||0);
      const pay=staffTravel(E.venueFor(state,e),agencyAtDate(team,e.date),row.people);
      if(pay==null)known=false;else paid+=pay;
     }
     const gbp=p=>"£"+(p/100).toFixed(2);
     out.lastElementChild.textContent=!result.posts?"Enter shift times first.":ready?total+" one-way vehicle movements · Return fares "+(priced?gbp(vehicle):"pending")+" · One-way staff pay "+(known?gbp(paid):"pending")+(known&&priced?" · Combined "+gbp(vehicle+paid):""):"Confirm agency, passengers and seats for every trip.";
    };
    out.oninput=price;price();
   }catch(err){out.textContent=err.message;}
  }
  travel.ontoggle=travelEstimate;
  frm.addEventListener("change",ev=>{if(!travel.contains(ev.target))travelEstimate();});
   const refresh=()=>{
   const draft=new FormData(frm),countReview={...e.staffing.countReview};
     for(const [kind,key] of Object.entries(M.staffingRoles)){
   if(val(draft,"staff"+roles.indexOf(key))==="")delete countReview[kind];else countReview[kind]={source:"manual"};
     }
   const candidate={...e,calc:configFrom(draft),staffing:{...e.staffing,countReview,counts:Object.fromEntries(roles.map((k,i)=>[k,["Chef","Event Manager"].includes(k)?E.staffCount(e.staffing,k):E.quantity(val(draft,"staff"+i))]))}};
   const view=frm.querySelector("[data-counter-preview]");
   if(view)view.innerHTML=table(["Meal","Ratio","Counters","Open","Close","Total","Capacity"],balance(candidate));
   const control=frm.querySelector("[data-floor-inline-control]");if(control){try{const batch=buildEventFloorPlan(state,candidate,M);const available=batch.enabled&&batch.complete&&batch.shifts.length&&!e.waiterShifts?.length&&!batchDraftApplied;control.hidden=!available;if(available)control.querySelector("[data-floor-inline-note]").textContent=batch.shifts.length+" suggested shifts";}catch{control.hidden=true;}}
     frm.refreshStaffAdvice=()=>{const actual=[...frm.querySelectorAll("[data-live-shift]:not([hidden])")];renderAdvice(frm,candidate,actual);dayAdvice(frm,candidate,M,state,actual);};
     updatePendingStaffRows(frm,candidate);refreshStaffLabour(frm);
   };
   const onEdit=ev=>{
   const target=ev.target,row=target.closest("[data-live-shift]");
   if(target.hasAttribute("data-add-other-role")&&target.value){
   const chosen=target.value,i=roles.indexOf(chosen),primary=frm.querySelector('[data-staff-primary="'+i+'"]');
   if(primary?.hidden){primary.hidden=false;staffRowField(primary,"Count").focus();}
      else if(primary&&["active","saved"].includes(staffRowField(primary,"Draft").value)){
       $("staff-allocation-other")?.insertAdjacentHTML("beforeend",staffShiftRow({...staffTimeSuggestion(e,chosen,""),role:chosen,agencyId:frm.elements["roleAgency"+i]?.value||""},null,"active"));
      }else if(primary)staffRowField(primary,"Count").focus();
      target.value="";refreshStaffLabour(frm);return;
     }
   if(row&&target.name==="allocationAgency"){row.dataset.agencyEdited="yes";const i=row.dataset.staffPrimary;if(i!==undefined&&frm.elements["roleAgency"+i])frm.elements["roleAgency"+i].value=target.value;}
   if(row&&target.name==="allocationRole"){
   const agency=staffRowField(row,"Agency"),selected=agency.value;
      agency.innerHTML=options(agencyChoices("",target.value),selected);
   if(!agency.value)agency.value="";row.dataset.agencyEdited="yes";
     }
   if(row&&target.name==="allocationCount"&&row.dataset.staffPrimary!==undefined){const demand=frm.elements["staff"+row.dataset.staffPrimary];if(demand&&demand.value==="")demand.value=target.value;}
   if(row&&/^allocation(?:Count|Start|End|Break|BreakStart|BreakEnd|Description|Agency|Role)$/.test(target.name||"")){
   const draft=staffRowField(row,"Draft").value;
   if(["pending","cleared"].includes(draft)&&/^allocation(?:Count|Start|End|Break|BreakStart|BreakEnd)$/.test(target.name)){
   const i=row.dataset.staffPrimary,demand=frm.elements["staff"+i];if(demand&&demand.value==="")demand.value=row.dataset.peak||staffRowField(row,"Count").value;staffRowState(row,"active");
      }else if(draft==="saved"){row.dataset.staffState="active";const note=row.querySelector("[data-staff-row-status]");if(note)note.textContent="Edited · not saved";}
     }
   if(/^counter/.test(target.name||"")&&!target.checkValidity())return;
   if(/^(counter|staffRatio)/.test(target.name||"")||target.hasAttribute("data-required-index")||/^roleAgency\d+$/.test(target.name||"")||["tableService","lunchBuffet","guestsPerTable","tables",...timingFields.map(([k])=>k)].includes(target.name))refresh();
   if(row&&target.name==="allocationBreak"){
   const window=row.querySelector("[data-break-window]");
   if(batchDraftApplied&&Number(target.value)>0)window.hidden=false;
   if(Number(target.value)===0){staffRowField(row,"BreakStart").value="";staffRowField(row,"BreakEnd").value="";window.hidden=true;}
     }
     refreshStaffLabour(frm);
   };
   frm.addEventListener("click",ev=>{
    if(ev.target.closest("[data-use-floor-batches]")){
     ev.stopPropagation();
     try{
   const draft=new FormData(frm),existing=readLiveStaffRows(draft).filter(r=>r.role==="Floor waiter"&&!r.financeExtraId);
   if(existing.length||e.waiterShifts?.length)throw Error("Existing floor shifts are protected. Review the current allocations manually.");
   const result=buildEventFloorPlan(state,{...e,calc:configFrom(draft)},M),batches=editableFloorBatches(result);
   const i=roles.indexOf("Floor waiter"),primary=frm.querySelector('[data-staff-primary="'+i+'"]'),target=$("staff-allocation-floor");
   if(!primary||!target)throw Error("Floor allocation table unavailable.");
   const required=frm.elements["staff"+i],total=batches.reduce((n,r)=>n+r.count,0);
   if(required.value!==""&&Number(required.value)!==total)throw Error("Existing floor staff count differs from the suggested batch total. Review the required count first.");
   const agency=frm.elements["roleAgency"+i]?.value||"";
   const values={Count:batches[0].count,Start:batches[0].start,End:batches[0].end,Break:batches[0].breakMinutes,Description:batches[0].description||"",BreakStart:batches[0].breakStart||"",BreakEnd:batches[0].breakEnd||"",Label:batches[0].label,Agency:agency};
      for(const [k,v] of Object.entries(values))staffRowField(primary,k).value=v;
      primary.querySelector("[data-break-window]").hidden=!batches[0].breakStart;
      staffRowState(primary,"active");required.value=total;
      for(const r of batches.slice(1))target.insertAdjacentHTML("beforeend",staffShiftRow({...r,agencyId:agency},null,"active"));
      batchDraftApplied=true;
   const review=document.createElement("label");review.innerHTML='<input type="checkbox" name="batchRestConfirmed"> Confirm staff rest and availability';target.closest("table").parentElement.insertAdjacentElement("afterend",review);
      ev.target.closest("[data-floor-inline-control]").hidden=true;
      refreshStaffLabour(frm);primary.scrollIntoView({block:"nearest"});
     }catch(error){say(error.message);}
     return;
    }
    const cancel=ev.target.closest("[data-cancel-finance-staff]");
    if(cancel){const row=cancel.closest("[data-live-shift]"),prior=(e.financeStaffShifts||[]).find(x=>x.financeExtraId===cancel.dataset.cancelFinanceStaff);if(!row||!prior)return;const reason=window.prompt("Confirm cancellation reason");if(!reason?.trim()||reason.trim().length>300)return;for(const [key,value] of Object.entries({Role:prior.role,Count:prior.count,Start:prior.start,End:prior.end,Break:prior.breakMinutes||0,BreakStart:prior.breakStart||"",BreakEnd:prior.breakEnd||"",Description:prior.description||"",Label:prior.label,Agency:prior.agencyId||"",Cancelled:"1",CancellationReason:reason.trim()}))staffRowField(row,key).value=value;staffRowState(row,"saved");cancel.disabled=true;refreshStaffLabour(frm);return;}
    const review=ev.target.closest("[data-review-finance-staff]");
    if(review){const row=review.closest("[data-live-shift]"),x=(e.financeExtraDemand||[]).find(x=>x.extraId===review.dataset.reviewFinanceStaff);if(!row||!x)return;
   if(x.key.slice(6)!==staffRowField(row,"Role").value){say("Role changed; review the existing allocation separately.");return;}
     staffRowField(row,"Count").value=x.quantity;staffRowField(row,"FinanceRevision").value=x.revision;staffRowState(row,"active");review.disabled=true;refreshStaffLabour(frm);return;}

   });
   frm.addEventListener("input",onEdit);frm.addEventListener("change",onEdit);refresh();
 }
function refreshStaffLabour(frm){
 if(!frm)return;
 const shown=$("staff-live-totals");if(!shown)return;frm.refreshStaffAdvice?.();
 let floor=0,bar=0,other=0,extras=0,incomplete=false;
 for(const row of frm.querySelectorAll("[data-live-shift]")){
  const t=row.querySelector("summary span");if(t)t.textContent=row.querySelector("[data-required-index]").value;
  const out=row.querySelector("[data-shift-hours]");
  try{
   const record=staffRowRecord(k=>staffRowField(row,k).value);
   if(!record){const count=Number(staffRowField(row,"Count").value),start=staffRowField(row,"Start").value,end=staffRowField(row,"End").value;if(staffRowField(row,"Draft").value==="pending"&&count>0&&start&&end){try{out.textContent=hour(M.actualShift({count,start,end,breakMinutes:Number(staffRowField(row,"Break").value||0)}).minutes/60)+" suggested";}catch{out.textContent="Check timing";}}else out.textContent="Not allocated";continue;}
   if(record.cancelled){out.textContent="Cancelled";continue;}
   const r=M.actualShift(record),hours=r.minutes/60;out.textContent=hour(hours);
   if(record.financeExtraId)extras+=hours;
   else if(record.role==="Floor waiter")floor+=hours;
   else if(staffGroup(record.role)==="bar")bar+=hours;
   else other+=hours;
  }catch{out.textContent="Check shift";incomplete=true;}
 }
 shown.textContent=hour(floor)+" / "+hour(bar)+" / "+hour(floor+bar)+" / "+hour(other)+" / "+hour(extras)+" hrs"+(incomplete?" · incomplete row":"");
}
function assignDrinksSupplier(e){
  if(!canEditEvent(e))return show("Drinks supplier · "+eventLabel(e),"<p>"+html(e.drinkSupplier||"Not assigned")+"</p>");
  const choices=[["","Unassigned"],...M.contactsFor(state,"DRINKS").map(x=>[x.name,x.name])];
  if(e.drinkSupplier&&!choices.some(x=>x[0]===e.drinkSupplier))choices.push([e.drinkSupplier,e.drinkSupplier+" (saved)"]);
  form("Drinks supplier · "+eventLabel(e),fields(select("supplier","Drinks supplier",choices,e.drinkSupplier)),f=>{
   const next=val(f,"supplier");
   if(["Order sent","Confirmed"].includes(e.drinkOrder)&&next!==e.drinkSupplier)throw Error("Review the issued order before changing its supplier.");
   e.drinkSupplier=next;E.markChange(e,false);store("Drinks supplier saved.");
  },{extra:button("Review drinks packages","drinks-package",e.id)});
}
function drinkPackages(e) {
  if(workspaceMode&&cfg.eventTasks?.().packages&&canEditEvent(e)){close();void cfg.onEventTask?.("packages",e).catch(error=>say(error.message));return;}
  if(e.approvedDrinksPackages){
   const actions=(cfg.eventTasks?.().packages&&canEditEvent(e)?button("Review approved package","event-task",e.id+"|packages"):"")+((role==="OPM"||editOwn(e))&&cfg.plannerPO?button(e.po?"Open Drinks PO":"Create Drinks PO","po",e.id):"");
   show("Drinks · "+eventLabel(e),'<p class="notice">Approved selections are managed in Drinks Packages; the older package editor cannot overwrite approved selections.</p>'+table(["Session","Approved package"],eventPackageRows(e).map(s=>"<tr>"+td(html(s.session))+td(html(s.label))+"</tr>").join(""))+'<div class="actions">'+actions+'</div>');
   return;
  }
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
  form(title,text+actions+(cfg.eventTasks?.().packages&&canEditEvent(e)?'<div class="actions">'+button("Choose / approve drinks package","event-task",e.id+"|packages")+'</div>':"")+
    table(["Session","Drinks package","Alcohol Package"],slots.map((k,i)=>`<tr>${td(html(k))}${td(k==="Reception"?"Choose recipes in Build PO":`<select name="pkg${i}" aria-label="${html(k)} drinks">${options(levels,selected(k).base)}</select>`)}
     ${td(`<input name="alc${i}" aria-label="${html(k)} alcohol" type="checkbox" ${selected(k).alcohol?"checked":""}>`)}</tr>`).join(""))+
    fields(select("supplier","Drinks supplier",[["","Unassigned"],...M.contactsFor(state,"DRINKS").map(x=>[x.name,x.name]),...(e.drinkSupplier&&!M.contactsFor(state,"DRINKS").some(x=>x.name===e.drinkSupplier)?[[e.drinkSupplier,e.drinkSupplier+" (saved)"]]:[])],e.drinkSupplier)+
      select("order","Order status",workflowOptions("order",e.drinkOrder||"To order"),e.drinkOrder||"To order"))+
    (allowed("unit:manage")?`<h3>Additional warehouse accessories</h3><p class="muted">Add thalis, katoris, ramekins, jugs and other items for the Blue Zone Unit list.</p><div id="extra-entries">${e.extras.map(extraRow).join("")}</div>${button("+ Add accessory","add-extra")}`:"")+
    '<p class="muted">Choose the packages, then save and open Build PO with the event details and selections filled in. Breakfast and Lunch share a package. Choose individual drinks and service options in Build PO. Opening the builder does not save or send a PO. Supplier and order status are planning records only.</p>',async(f,submitter)=>{
   const order=val(f,"order"),supplier=val(f,"supplier");
   if(["Order sent","Confirmed"].includes(order)&&!supplier)throw Error("Choose a drinks supplier before marking the order sent or confirmed.");
      e.drinkPackages=Object.fromEntries(slots.map((k,i)=>[k,{base:k==="Reception"?"No drinks":val(f,"pkg"+i),alcohol:f.has("alc"+i)}]));
      e.drinkSupplier=supplier;e.drinkOrder=order;
   if(allowed("unit:manage")){
   const extras=readExtraRows(f);
   if(JSON.stringify(extras)!==JSON.stringify(e.extras)){e.extras=extras;E.markChange(e,false);}
      }
   const saved=await store("Packages saved.");
   if(saved&&!deleted&&submitter?.dataset.saveOnly!=="1")po(event(e.id),{applyLatest:true});
    },{save:deleted?"Save packages":"Save packages & open Build PO",extra:deleted?"":'<button type="submit" data-save-only="1">Save packages only</button>'});
}
function eventSheetPanel(preferred) {
  if(!canEditEvent(preferred))return;
  const W=globalThis.WeeklyImport;
  show("Upload event sheet",'<p>Choose the Co-Ordinator’s Word event sheet to update an existing event.</p>'+
    fields(field("event-sheet-file","Word event sheet","","file",'id="event-sheet-file" accept=".docx"'))+
    '<div id="event-sheet-review" aria-live="polite"></div>');
  const file=$("event-sheet-file"),view=$("event-sheet-review");
  let request=0;
  file.addEventListener("change",async()=>{
    const id=++request, selected=file.files[0];
    view.textContent=selected?"Reading the event sheet…":"";
    if(!selected)return;
    try{
   const sheet=await W.loadEventSheet(selected);
   if(id!==request||!view.isConnected)return;
   const matches=W.eventSheetMatches(state,sheet).filter(canEditEvent);
   const about='<p><strong>'+html(sheet.venue)+'</strong> · '+html(dateText(sheet.date,true))+
        (sheet.reference?' · Ref '+html(sheet.reference):'')+'</p>';
   if(!matches.length){
        view.innerHTML=about+'<p class="notice warning">No existing entry matches this venue, date and event reference if supplied. Check the event details in Event Planning and upload the sheet again.</p>';
        return;
      }
   const matchingChoice=matches.find(e=>e.id===preferred?.id)?.id||(!preferred&&matches.length===1?matches[0].id:"");
      view.innerHTML=about+fields(select("sheet-event","Existing event to update",[["","Choose the event"],...matches.map(e=>[e.id,eventLabel(e)+(e.title?" · "+e.title:"")])],matchingChoice,'id="event-sheet-target"'))+
        '<div id="event-sheet-changes"></div>';
   const target=$("event-sheet-target"),changes=$("event-sheet-changes");
   const update=()=>{
   const chosen=event(target.value);
   if(!chosen){changes.textContent="Choose the existing event to review the suggested changes.";return;}
   const proposals=W.eventSheetFields(chosen,sheet);
   if(!proposals.length){changes.textContent="This sheet has no staffing or session details to apply.";return;}
   const rows=proposals.map(p=>{
   const same=String(p.current)===String(p.value);
   const fill=p.kind==="shifts"
            ?html(p.value.map(s=>s.count+" staff · "+s.start+"–"+s.end+" · "+s.breakMinutes+" min break").join(" / "))
            :p.kind==="choice"?`<select name="${html(p.id)}" aria-label="${html(p.label)}">${options(["Yes","No"],p.value)}</select>`
            :`<input name="${html(p.id)}" aria-label="${html(p.label)}" type="${p.kind}" value="${html(p.value)}" ${p.kind==="number"?'min="0" step="1"':p.kind==="text"?'maxlength="65"':""}>`;
   return `<tr>${td(`<input type="checkbox" name="apply" value="${html(p.id)}" aria-label="Apply ${html(p.label)}" ${p.current===""&&p.value!==""&&!p.review&&!same?"checked":""}>`)}
            ${td(html(p.label))}${td(html(p.current===""?"—":p.current))}${td(fill)}</tr>`;
        }).join("");
        changes.innerHTML='<form id="event-sheet-merge"><p>Review the extracted values. Select any saved value you want to replace.</p>'+
          table(["Apply","Field","Current","From event sheet"],rows)+
          '<p id="event-sheet-error" class="notice warning" role="alert" hidden></p>'+
          '<div class="actions"><button type="submit" class="primary">Apply to this event</button>'+button("Cancel","close")+'</div></form>';
   const form=$("event-sheet-merge");
        form.addEventListener("submit",async ev=>{
          ev.preventDefault();
   if(busy)return;
   const error=$("event-sheet-error");
          error.hidden=true;
          try{
   const current=event(target.value);
   if(!current||!W.eventSheetMatches(state,sheet).some(e=>e.id===current.id))
              throw Error("Choose the matching event again.");
   const formData=new FormData(form),approved=Object.fromEntries(formData.getAll("apply").map(k=>[k,val(formData,k)]));
   const merged=W.mergeEventSheet(current,sheet,approved);
   if(!merged.changed)throw Error("Select at least one change to apply.");
            state.events[state.events.indexOf(current)]=merged.event;
            state.selected=merged.event.planId;
   if(await store("Event sheet merged into "+eventLabel(merged.event)+".")){
              staffCalcPanel(event(merged.event.id));
            }
          }catch(err){error.textContent=err.message;error.hidden=false;}
        });
      };
      target.addEventListener("change",update);
      update();
    }catch(error){if(id===request&&view.isConnected)view.textContent=error.message;}
  });
}
function importPanel(){
 if(rights.eventView&&rights.edit)openBookings({show,field,$,M,state,select,renderImport});
}
function renderImport(rows){
  const supplyFields=[["drinkSupplier","Drinks supplier","DRINKS"],["ccgSupplier","CCLG supplier","CCLG"],["iceSupplier","Ice supplier","ICE"],["linenSupplier","Linen supplier","LINEN"]];
  const node=$("import-preview");
  rows=[...rows].sort((a,b)=>(a.date||"9999").localeCompare(b.date||"9999")||a.row-b.row);
  if(!rows.length){node.textContent="The worksheet contains no event rows.";return;}
  if(rows.length>300){node.textContent="Select a smaller export (300 event rows maximum per review).";return;}
  node.innerHTML=`<form id="import-form"><p class="notice">${rows.length} rows to review. Every row starts at <strong>Skip</strong>. No bookings change until you apply the rows you approve.</p>
   ${select("import-plan","Plan for new events",[["auto","Automatically by event date"],...state.plans.map(p=>[p.id,range(p)])],"auto")}
   ${rows.map((r,i)=>`<section class="panel import-row" data-import-row="${i}"><h3>Row ${r.row} · ${html(r.ref||r.venueText||"Booking")}</h3>
    ${r.notices.length?`<p class="notice warning">${html(r.notices.join(" · "))}</p>`:""}
    ${r.venueSuggestions.length?`<p class="muted">Venue suggestions: ${html(r.venueSuggestions.join(", "))}</p>`:""}
    ${r.plannerText?`<p class="muted">Original Co-Ordinator: ${html(r.plannerText)}${r.plannerSuggestions.length?" · Suggested: "+html(r.plannerSuggestions.join(", ")):""}</p>`:""}
    ${fields(field("source-venue","Source venue",r.venueText)+
     select("venue","Match venue",[["","Choose"],...lookup(state.venues.filter(v=>!v.archived&&(!v.temporary||v.registered))),["__new__","Add to venue master"],["__once__","One-time venue"]],r.venueId)+
     field("date","Event date · original "+r.dateRaw,r.date,"date")+field("hall","Hall",r.hall)+
     select("planner","Co-Ordinator",[["","Unassigned"],...lookup(state.people)],r.plannerId)+
     field("title","Client / event name",r.title)+field("arrivalTime","Event arrival time",r.arrivalTime,"time")+
     select("drinkPackage","Dinner drinks package",[["","Unchanged"],...M.importPackages],r.drinkPackage)+
     supplyFields.map(([key,label,type])=>select(key,label,[["","Unchanged"],...M.contactsFor(state,type).map(x=>[x.name,x.name])],r[key])).join("")+Object.entries(r.counts).map(([k,v])=>field(k,k+" guests",v===null?"":v)).join("")+
     select("action","Decision",[["skip","Skip"],["add","Add confirmed event"],["merge","Merge into existing event"]],"skip"))}
    <p class="import-cycle muted"></p><p class="import-candidates muted"></p><label class="form-field">Existing event to merge<select name="target"></select></label>
    <label><input type="checkbox" name="separate"> I confirmed this is a separate booking if a match appears</label></section>`).join("")}
   <p id="import-error" class="notice warning" role="alert" hidden></p><div class="actions"><button type="submit" class="primary">Review changes</button>${button("Cancel","close")}</div></form>`;
  const get=(box,k)=>box.querySelector(`[name="${k}"]`)?.value.trim()||"";
  const record=(box)=>{const r=rows[Number(box.dataset.importRow)];return {...r,venueText:get(box,"source-venue"),venueId:get(box,"venue"),date:get(box,"date"),
    hall:get(box,"hall"),plannerId:get(box,"planner"),title:get(box,"title"),arrivalTime:get(box,"arrivalTime"),drinkPackage:get(box,"drinkPackage"),
    ...Object.fromEntries(supplyFields.map(([key])=>[key,get(box,key)])),counts:Object.fromEntries(Object.keys(r.counts).map(k=>[k,M.pax(get(box,k))])),
    action:get(box,"action"),target:get(box,"target"),separate:box.querySelector('[name="separate"]').checked};};
  const reflect=box=>{
    const row=record(box),matches=M.duplicateCandidates(state,row);
    box.querySelector("select[name=target]").innerHTML=options([["","Choose existing event"],...matches.map(x=>[x.e.id,eventLabel(x.e)+" · "+dateText(x.e.date)+" · "+x.reason])],row.target);
    duplicateHints(box,row,matches,rows,M);
    const assigned=E.planForDate(state.plans,row.date);
    box.querySelector(".import-cycle").textContent=E.parseDay(row.date)?("Planning cycle · "+range(assigned||E.autoRange(E.periodRange("Mon–Sun",row.date).start,[row.date]))):"Planning cycle pending a valid date";
    box.querySelector(".import-candidates").textContent=matches.length?"Possible matches: "+matches.map(x=>eventLabel(x.e)+" ("+x.reason+")").join(" / "):"No match found with the current values.";
  };
  const boxes=[...node.querySelectorAll(".import-row")];
  boxes.forEach(box=>{reflect(box);box.addEventListener("change",ev=>{reflect(box);});});
  $("import-form").addEventListener("submit",async ev=>{
    ev.preventDefault();
    if(busy)return;
    try{
   const requested=boxes.map(record);
   if(requested.some(x=>x.action!=="skip"&&!x.venueId))throw Error("Match a saved venue, choose Add to venue master, or choose One-time venue.");
   const submit=ev.currentTarget.querySelector('button[type="submit"]');
   if(submit.disabled)return;
      submit.disabled=true;
      try{
      const proposed=M.applyImport(state,requested,new FormData($("import-form")).get("import-plan"),uid);
      if(!reviewBookings(state,requested,proposed,E,$("import-form"),html,rights))return;
   if(requested.some(row=>row.action!=="skip"&&row.venueId==="__new__")){
   const path="/api/admin/studio/master/venue";
   let doc=await api(path);
       for(const row of requested.filter(r=>r.action!=="skip"&&r.venueId==="__new__")){
   const match=()=>doc.rows.find(v=>M.norm(v[doc.headers.indexOf("name")])===M.norm(row.venueText));
   if(!match()){await api(path,{operation:"add",expectedRevision:doc.revision,values:{name:row.venueText,hall_name:row.hall||""}});doc=await api(path);}
   const record=match();if(!record)throw Error("Could not verify the saved venue.");
        row.venueId=String(record[doc.headers.indexOf("id")]);
   if(!byId(state.venues,row.venueId))state.venues.push({id:row.venueId,name:row.venueText,halls:row.hall?[row.hall]:[],hire:"",facilities:{}});
       }
      }
   const r=M.applyImport(state,requested,new FormData($("import-form")).get("import-plan"),uid);
   if(!r.changed)throw Error("No rows approved. Choose Add or Merge for the rows you want to apply.");
      state=r.state;state.plans.sort((a,b)=>a.start.localeCompare(b.start));await store(`Import applied · ${r.created} added, ${r.merged} merged.`);
      }finally{submit.disabled=false;}
    }catch(err){const n=$("import-error");n.textContent=err.message;n.hidden=false;}
  });
}
function register(kind){
  if(kind==="Users"){
    return `<h1>Planning access</h1><p class="notice">Legacy Co-Ordinator access profiles: Co-Ordinator with PO access, or Co-Ordinator restricted to Planning. Planning-only accounts can edit their assigned events but cannot access purchase orders. Use Master Settings → Roles & Permissions to configure the two Co-Ordinator profiles.</p>`+
      table(["Account","Existing role","Planning access"],state.users.map(x=>`<tr>${td(html(x.username))}${td(html(x.role))}${td(x.role==="Standard user"?`<select aria-label="Planning role for ${html(x.username)}" data-member="${html(x.id)}">${options([["","Co-Ordinator · Planning + PO"],["GM","Director · Planning only"],["Planner","Co-Ordinator · Planning only (no PO)"]],x.planning_role)}</select>`:x.role==="Admin"?"Operations Manager":"No planning access")}</tr>`).join(""));
  }
  if(kind==="Staff"){
    const audit=state.staffingDirectoryAudit||{missingAgencies:[],missingManagers:[],legacy:[]};
    const unresolved=[...(audit.missingAgencies||[]).map(x=>["Agency",x]),...(audit.missingManagers||[]).map(x=>["Event Manager",x])];
    const auditMarkup=unresolved.length?'<div class="notice warning"><strong>Directory mapping needs review.</strong> Saved allocations reference missing IDs. Do not recreate agencies with new IDs. '+table(["Type","Saved ID","References","Examples"],unresolved.map(([kind,x])=>"<tr>"+[kind,x.id,x.references,x.examples.join(", ")].map(v=>td(html(v))).join("")+"</tr>").join(""))+"</div>":"";
    const legacy=(audit.legacy||[]).filter(x=>!x.resolved);
    const legacyMarkup=legacy.length?'<details><summary>Unmapped legacy agency contacts ('+legacy.length+')</summary>'+table(["Saved contact","Role","Saved agency","Agency ID"],legacy.map(x=>"<tr>"+[x.name,x.role,x.agency,x.agencyId].map(v=>td(html(v))).join("")+"</tr>").join(""))+"</details>":"";
    return auditMarkup+legacyMarkup+'<div id="inline-staff-directory"></div>';

  }
  const data=state.suppliers,info=["Supplier routing",["Supplier","Planning types"],x=>[x.name,x.types?.join(" · ")||x.type||"Not assigned"]];
  return `<div class="bar"><h1>${info[0]}</h1>${""}</div>`+
    table([...info[1],"Actions"],data.map(x=>`<tr>${info[2](x).map(v=>td(html(v))).join("")}${td(x.id!=="warehouse-unit"?button("Set planning type","edit-register",kind+"|"+x.id):"Fixed source")}</tr>`).join("")||empty("No records.",info[1].length+1));
}

function registerEdit(kind,id){
  if(!allowed("plan:manage"))return;
  if(["Contact","KitchenContact","ManagerContact","Staff","Manager","Agency"].includes(kind)){tab="Staff";close();render();return;}

    const master=byId(state.suppliers,id),x=byId(state.supplierProfiles,id)||{id:master?.id||uid("record-"),name:master?.name||"",type:master?.type||"DRINKS"};
    form("Planning supplier",fields(field("name","Name",x.name,"text",'required maxlength="90"')+
      `<fieldset><legend>Supplier planning types</legend>${M.TYPES.map(t=>`<label><input type="checkbox" name="supplierType" value="${html(t)}" ${(x.types||[x.type]).includes(t)?"checked":""}> ${html(t)}</label>`).join("")}</fieldset>`),f=>{
   const types=[...new Set(f.getAll("supplierType").filter(t=>M.TYPES.includes(t)))];
   if(!types.length)throw Error("Select at least one supplier planning type.");
      Object.assign(x,{name:val(f,"name"),type:types[0],types});
   if(!byId(state.supplierProfiles,x.id))state.supplierProfiles.push(x);
      store("Planning supplier saved.");
    });return;

}

function printShortages(){
  if(!allowed("unit:manage"))return;
  const p=plan(), rows=E.shortageRows(E.weeklyAllocation(state,p));
  if(!rows.length){say("No Unit shortages for this period.");return;}
  $("print-area").innerHTML=`<section class="print-page"><h2>Order to Unit · shortages</h2><p>${html(range(p))} · Ragasaan internal review. Counts not entered are not treated as zero.</p>${table(["Item","Warehouse needs","In stock","Quantity to order"],rows.map(r=>`<tr>${td(html(r.item.name))}${td(html(labelQty(r.unit,r.item)))}${td(r.stock===null?"Not counted":html(labelQty(r.stock,r.item)))}${td(r.stock===null?"Count stock before ordering":html(labelQty(r.topup,r.item)))}</tr>`).join(""))}</section>`;
  window.print();
}
function printWeeklyPO(only=null){
  if(!allowed("unit:manage"))return;
  const p=plan(), es=E.eventList(state,p).filter(e=>(!only||e.id===only.id)&&e.po?.lines?.length);
  if(!es.length){say("No saved Drinks POs in the selected planning period.");return;}
  $("print-area").innerHTML=es.map(e=>{
    const lines=e.po.lines, by=Object.groupBy(lines,x=>x.source||"Supplier");
    const printRows=rows=>Object.entries(Object.groupBy(rows,x=>E.stockCategory(x.item.category))).map(([group,items])=>
      `<tr class="section"><td colspan="3">${html(group)}</td></tr>`+
      items.map(x=>`<tr>${td(html(x.item.name))}${td(html(x.qty),"num")}${td(html(units(x.item)))}</tr>`).join("")).join("");
    return `<section class="print-page"><h2>${html(eventLabel(e))}</h2><p>${html(dateText(e.date,true))} · ${html(e.po.number)} · Revision ${e.po.revision} · ${html(e.po.status)}</p><p>Weekly internal copy. Use the linked PO for supplier-ready documents.</p>${Object.entries(by).map(([source,rows])=>`<h3>${html(source==="Unit"||source==="warehouse-alc"?"Raga-Unit":source==="Supplier"?"Champers":source)}</h3>${table(["Item","Qty","Unit"],printRows(rows))}`).join("")}</section>`;
  }).join("");
  window.print();
}
let poSlideKind="Drinks";
let poQueueSearch="",poQueueStatus="ready",poQueueKind=["CCLG","Linen","Furniture","Ice"].includes(tab)?tab:"all";
function poQueueReadiness(e,venue){
 const missing=[];
 if(!venue?.name||!e.venueId)missing.push("Venue");
 if(!(e.sessions||[]).some(s=>Number(s.pax)>0))missing.push("Guest counts");
 return {ready:missing.length===0,missing};
}
function poQueueTypes(e){
 const kinds=[["Drinks",e.po,e.po?.status||"Not created"],...["CCLG","Linen","Furniture","Ice"].map(kind=>{const order=e[kind.toLowerCase()];return [kind,order,order?.finalised?"Ready":order?"Draft":"Not created"];})];
 return kinds.filter(([kind])=>poQueueKind==="all"||kind===poQueueKind);
}
function poList(){
 if(PMode==="year")PMode="month";
 const period=viewPeriod(),events=E.eventList(state,period,true).filter(e=>role==="OPM"||editOwn(e));
 const rows=events.map(e=>{const venue=E.venueFor(state,e),{ready,missing}=poQueueReadiness(e,venue),types=poQueueTypes(e),pending=types.some(x=>x[2]==="Not created"),review=types.some(x=>["Draft","Needs review","Deleted"].includes(x[2]));return {e,venue,ready,missing,types,pending,review};});
 const q=poQueueSearch.toLowerCase(),matches=rows.filter(x=>(poQueueStatus==="all"||poQueueStatus==="ready"&&x.ready&&x.pending||poQueueStatus==="review"&&x.review||poQueueStatus==="waiting"&&!x.ready&&x.pending||poQueueStatus==="saved"&&!x.pending&&!x.review)&&(!q||[x.e.title,x.e.eventType,x.venue?.name].some(v=>String(v||"").toLowerCase().includes(q))));
 const control=select("queue-kind","PO type",[["all","All PO types"],...["Drinks","CCLG","Linen","Furniture","Ice"].map(x=>[x,x])],poQueueKind,'id="po-queue-kind"');
 const counts=[["ready","Ready to create",rows.filter(x=>x.ready&&x.pending).length],["review","Draft / review",rows.filter(x=>x.review).length],["waiting","Awaiting inputs",rows.filter(x=>!x.ready&&x.pending).length],["saved","Saved POs",rows.filter(x=>!x.pending&&!x.review).length],["all","All events",rows.length]];
 const slideKinds=poQueueKind==="all"?["Drinks","CCLG","Linen","Furniture","Ice"]:[poQueueKind];
 if(!slideKinds.includes(poSlideKind))poSlideKind=slideKinds[0];


 const cards=matches.map(({e,venue,ready,missing,types})=>{
  const title=e.title||e.eventType||venue?.name||"Event";
  const actions=types.map(([kind,order,status])=>{
   const allowed=kind==="Drinks"?cfg.plannerPO&&((role==="OPM"||editOwn(e))):canCCLG(e);
   const actionable=allowed&&(order||ready)&&status!=="Deleted";
   const label=order?"Open "+kind+" PO":"Create "+kind+" PO";
   const action=actionable?(kind==="Drinks"?button(label,"po",e.id,"secondary"):button(label,"match-cclg",e.id+"|"+kind,"secondary")):"";
   const progress=poProgress(status);
   return '<div class="po-navigator-section"><strong>'+html(kind)+'</strong> <span data-progress-state="'+html(progress.state)+'" class="po-progress-label" title="PO milestone: not created 0%, saved draft 50%, ready / final 100%">'+html(progress.percent===null?progress.label:progress.percent+"% · "+progress.label)+'</span> '+action+(kind==="Drinks"&&!order&&ready&&cfg.eventTasks?.().packages&&canEditEvent(e)?button("Review packages","event-task",e.id+"|packages","quiet"):"")+'</div>';
  }).join("");
  return '<article class="ops-po-queue-row compact-po-event"><div class="compact-po-meta"><small>'+html(dateText(e.date,true))+' · '+html(e.no||"")+'</small><strong>'+html(title)+' · '+html(venue?.name||"Venue not set")+'</strong><small>'+html((e.sessions||[]).map(s=>s.name+" · "+s.pax).join(" / "))+'</small><small>'+html(ready?"Planning inputs ready":"Awaiting "+missing.join(", "))+'</small></div><div class="compact-po-actions">'+actions+'</div></article>';
 }).join("");
 const independent=cfg.createCCLG||cfg.createDrinks?'<details class="standalone-po-menu"><summary>+ Standalone PO</summary><div class="tools">'+(cfg.createDrinks?button("Drinks","new-standalone-drinks","","primary"):"")+(cfg.createCCLG&&cfg.standaloneCCLG?["CCLG","Linen","Furniture","Ice"].map(kind=>button(kind,"new-cclg",kind)).join(""):"")+'</div></details>':"";
 return '<div class="bar compact-po-title"><h1>Purchase Orders</h1>'+independent+'<div class="tools"><select id="plan-mode" aria-label="PO period">'+options([["week","Weekly"],["month","Monthly"]],PMode)+'</select>'+(PMode==="month"?'<label>Month <input type="month" id="active-month" value="'+html(month)+'"></label>':'<select id="active-plan" aria-label="PO week">'+options(state.plans.map(x=>[x.id,range(x)]),plan().id)+'</select>'+button("‹ Previous","move-week","-1")+button("Next ›","move-week","1"))+button("Refresh","po-queue-refresh")+'</div></div>'+
 '<p class="muted">Ready means venue and guest counts are available; it does not mean every PO type is required or approved. Review package approval, quantities, routing and supplier checks in the existing calculators.</p>'+
 '<div class="tools">'+counts.map(([key,label,count])=>button(label+" ("+count+")","po-queue-status",key,poQueueStatus===key?"primary":"secondary")).join("")+'</div>'+
 '<div class="tools">'+control+'<label>Search <input type="search" id="po-queue-search" value="'+html(poQueueSearch)+'" placeholder="Event or venue"></label></div>'+
 '<div class="ops-po-queue compact-po-queue"><section class="panel ops-queue-events"><h2>Available events · '+matches.length+'</h2>'+(cards||'<p class="muted">No events match. Choose another period or status.</p>')+'</section></div>';
}
async function loadStandalone(){
 if(!cfg.standaloneCCLG)return;
 try{standaloneOrders=(await api("/api/planning/cclg")).orders;standaloneError="";}
 catch(e){standaloneOrders=[];standaloneError=e.message;}
 if(!lifecycle.signal.aborted&&["CCLG","Linen","Furniture","Ice","Order history"].includes(tab))render();
}
function openEventOrder(e,kind="CCLG"){
 if(!canCCLG(e))return;
 const key=kind==="Linen"?"linen":kind==="Furniture"?"furniture":kind==="Ice"?"ice":"cclg";
 const duplicate=duplicateCCLGCategories(e,kind);
 if(duplicate.length&&!window.confirm("This event already has "+duplicate.join(" and ").toLowerCase()+" on another PO. Review quantities to avoid ordering twice. Continue?"))return;
 Promise.all([import("./cclg-ui.mjs"),kind==="CCLG"?api("/api/ops/supplier-catalogue").catch(()=>null):Promise.resolve(null)]).then(([{openCCLG},supplierCatalogue])=>openCCLG({kind,supplierCatalogue,event:{...e,cclg:e[key]},venue:E.venueFor(state,e),products:state.glassProducts||[],equipmentProducts:state.equipmentProducts||[],suppliers:state.suppliers,locations:state.cclgRoutes,unitInventory:state.unitInventory||{},productLinks:state.cclgProducts||{},formulaRules:state.cclgRules,show,host:$,save:async order=>{
  const current=event(e.id);if(!current)throw Error("Event no longer available. Reopen the PO.");
  const before=JSON.stringify(current[key]?.routingUpdates||[]);current[key]=order;
  const ok=await store(kind+" PO saved for "+eventLabel(current),false);
  if(!ok)return false;
  const saved=event(e.id)?.[key];
  if(!saved)throw Error("Save response did not contain the order. Check Order History before retrying.");
  if(before!==JSON.stringify(saved.routingUpdates||[]))say(kind+" routing changed after save. Tell Operations to replace affected lists and review supplier updates.");
  return {order:saved};
 },reviewEmail:()=>reviewPlanningMail("cclg",[event(e.id)||e],false,kind),close})).catch(err=>failure(err.message));
}
function openStandalone(existing=null,kind=tab==="Linen"?"Linen":tab==="Furniture"?"Furniture":tab==="Ice"?"Ice":"CCLG"){
 const make=async(event,venue)=>{
  let savedId=existing?.id,savedRevision=existing?.revision;
  const [{openCCLG},supplierCatalogue]=await Promise.all([import("./cclg-ui.mjs"),kind==="CCLG"?api("/api/ops/supplier-catalogue").catch(()=>null):Promise.resolve(null)]);
  openCCLG({kind,supplierCatalogue,event,venue,products:state.glassProducts||[],equipmentProducts:state.equipmentProducts||[],suppliers:state.suppliers,locations:state.cclgRoutes,unitInventory:state.unitInventory||{},productLinks:state.cclgProducts||{},formulaRules:state.cclgRules,standalone:true,show,host:$,close,
   save:async order=>{
    const id=savedId;
    const saved=await api("/api/planning/cclg"+(id?"/"+encodeURIComponent(id):""),{kind,expectedRevision:savedRevision,
      title:event.title,venue:venue.name,date:event.date,deliveryAddress:event.deliveryAddress,contactId:event.contactId,sessions:event.sessions,cclg:order},id?"PATCH":"POST");
    savedId=saved.id;savedRevision=saved.revision;
    await loadStandalone();say(saved.routingUpdates?.length?kind+" routing changed. Tell Operations to reprint or review supplier updates.":"Standalone "+kind+" PO saved.");
    return {order:{...order,routingUpdates:saved.routingUpdates||[]},number:({Linen:"LIN-",Furniture:"FUR-",Ice:"ICE-",CCLG:"CCLG-"}[kind])+savedId.slice(0,8).toUpperCase()};
   },reviewEmail:cfg.editCCLG?()=>savedId&&reviewPlanningMail("cclg",[{id:savedId}],true,kind):null});
 };
 if(existing){
  if(!cfg.editCCLG)return;
  const venue=state.venues.find(v=>M.norm(v.name)===M.norm(existing.venue))||{name:existing.venue};
  return make({...existing,date:existing.event_date,no:({Linen:"LIN-",Furniture:"FUR-",Ice:"ICE-",CCLG:"CCLG-"}[kind]||"CCLG-")+existing.id.slice(0,8).toUpperCase()},venue);
 }
 if(!cfg.createCCLG)return;
 const meals=ruleSessions;
 const known=select("venueId","Saved venue",[["","Enter another venue"],...lookup(state.venues)],"");
 form("New "+kind+" PO",fields(known+field("venue","Other venue","","text",'maxlength="150"')+field("title","Event name","","text",'maxlength="100"')+
  field("date","Event date","","date","required")+select("contactId","Contact on the day",[["","Not selected"],...lookup(state.people)],"")+
  field("address","Delivery address","","text",'maxlength="350"'))+
  "<h3>Sessions</h3><p>Leave guest counts blank to use the sessions from a matched Planning event.</p>"+fields(meals.map((name,i)=>
   field("pax"+i,name+" guests","","number",'min="0" max="100000" step="1"')+
   field("hall"+i,name+" hall","","text",'maxlength="65"')).join("")),async f=>{
    const useVenue=byId(state.venues,val(f,"venueId"))||state.venues.find(v=>M.norm(v.name)===M.norm(val(f,"venue")));
    const venue=useVenue||{name:val(f,"venue")},date=val(f,"date");
    if(!venue.name)throw Error("Select or enter a venue.");
    const selectedContact=byId(state.people,val(f,"contactId"));
    const sessions=meals.flatMap((name,i)=>val(f,"pax"+i)===""?[]:[{name,pax:Number(val(f,"pax"+i)),hall:val(f,"hall"+i)}]);
    const matches=state.events.filter(e=>e.date===date&&e.venueId===venue.id&&canCCLG(e));
    const makeDraft=()=>{
   const match=matches.length===1?matches[0]:null,available=sessions.length?sessions:match?.sessions||[];
   if(!available.length){say("Enter a guest count for at least one session.");return;}
   return make({waiterShifts:match?.waiterShifts,title:val(f,"title")||match?.title||venue.name,date,deliveryAddress:val(f,"address")||venue.address||"",dayName:selectedContact?.name||"",contactId:selectedContact?.id||"",no:"New",sessions:available},venue);
    };
    if(matches.length){
   const current=$("active-form"),first=current.querySelector(".actions"),focus=first?.querySelector("[type=submit]");
   if(focus)focus.disabled=true;
   const choose=matches.map(e=>button("Use Planning event · "+e.no+(e.title?" · "+e.title:""),"match-cclg",e.id+"|"+kind)).join("");
   const panel=document.createElement("div");panel.className="notice";panel.innerHTML='<p>Matching Event Planning event'+(matches.length>1?"s":"")+'. Use an event to link and track the PO, or keep a separate order.</p><div class="tools">'+choose+'<button type="button" data-keep-standalone>Keep standalone</button><button type="button" data-keep-editing>Keep editing</button></div>';
     current.prepend(panel);
     panel.querySelector("[data-keep-editing]").onclick=()=>{panel.remove();if(focus)focus.disabled=false;};
     panel.querySelector("[data-keep-standalone]").onclick=()=>Promise.resolve(makeDraft()).catch(e=>failure(e.message));
     panel.querySelector("button")?.focus();
     return;
    }
    await makeDraft();
   },{save:"Continue to calculation"});
}
function cclgList(){
 if(workspaceMode&&tab!=="Order history")return poList();
 const p=plan(),history=tab==="Order history",kind=history?archiveKind:tab==="Linen"?"Linen":tab==="Furniture"?"Furniture":tab==="Ice"?"Ice":"CCLG",key=kind==="Linen"?"linen":kind==="Furniture"?"furniture":kind==="Ice"?"ice":"cclg";
 const list=(history?state.events.filter(e=>e[key]):E.eventList(state,p)).filter(e=>!history||!archiveVenue||M.norm(E.venueFor(state,e)?.name)===archiveVenue);
 const orders=(standaloneOrders||[]).filter(o=>(o.kind||"CCLG")===kind&&(!history||!archiveVenue||M.norm(o.venue)===archiveVenue));
 const independent=cfg.standaloneCCLG?'<section class="panel"><h2>Standalone '+kind+' orders</h2>'+
  (standaloneError?'<p class="notice warning">'+html(standaloneError)+'</p>':"")+
  table(["Date","Event","Venue","Actions"],orders.map(o=>"<tr>"+td(html(dateText(o.event_date)))+
   td(html(o.title))+td(html(o.venue))+td(cfg.editCCLG?button("Open order","open-standalone-cclg",o.id)+button("Review email","email-standalone-cclg",o.id+"|"+kind):"View only")+"</tr>").join("")||
   empty(standaloneOrders?"No standalone orders match.":"Loading standalone orders…",4))+"</section>":"";
 const venues=[...new Set([...state.venues.map(v=>v.name),...(standaloneOrders||[]).map(o=>o.venue)].filter(Boolean))].sort();
 const filters=history?`<div class="tools compact-plan-filters">${select("archive-kind","PO type",["Drinks","CCLG","Linen","Furniture","Ice"],archiveKind,'id="ops-archive-kind"')}${select("archive-venue","Venue",[["","All venues"],...venues.map(v=>[M.norm(v),v])],archiveVenue,'id="ops-archive-venue"')}</div>`:"";
 return `<div class="bar"><h1>${history?"Stored Purchase Orders":"Build "+kind+" PO"}</h1><div class="tools">${!history&&cfg.createCCLG?button("New "+kind+" PO","new-cclg",kind,"primary"):""}${button("Open Event Planning","tab","Plan")}</div></div>`+
 filters+independent+`<section class="panel"><h2>Linked Event Planning orders</h2>${history?"":"<p>"+html(range(p))+"</p>"}`+
 table(["Date","Event / venue",kind+" status","Actions"],list.map(e=>`<tr>
 ${td(html(dateText(e.date)))}${td(html(eventLabel(e)))}
 ${td(flag(e[key]?.finalised||e[key]?.deliveries?.length?"Ready":e[key]?"Draft":"Not created"))}
 ${td(canCCLG(e)?button(e[key]?"Edit "+kind+" PO":"Build "+kind+" PO","match-cclg",e.id+"|"+kind)+(e[key]?.deliveries?.length?button("Review email","email-event-po",e.id+"|"+kind):""):"Not permitted")}
 </tr>`).join("")||empty("No linked "+kind+" orders match this view.",4))+"</section>";
}
const widths=["Fit","Standard","Wide"], spacings=["Compact","Standard","Roomy"];
const preferences=()=>({width:widths.includes(localView?.width)?localView.width:state.gridDefaults?.width||"Standard",spacing:spacings.includes(localView?.spacing)?localView.spacing:state.gridDefaults?.spacing||"Standard"});
function statusSettings(){
 return '<section class="panel"><h2>Workflow statuses</h2>'+Object.keys(E.workflows).map(group=>
  '<h3>'+html(group[0].toUpperCase()+group.slice(1))+'</h3>'+table(["Status","Colour","Enabled","Default",""],E.workflowRows(state.workflow,group).map(r=>
  '<tr>'+td(html(r.label))+td(html(r.color))+td(r.enabled?"Yes":"No")+td(r.initial?"Yes":"—")+td(button("Edit","edit-status",group+"|"+r.id))+'</tr>').join(""))+
  button("Add status","edit-status",group)).join("")+'</section>';
}
function editStatus(group,id){
 const rows=E.workflowRows(state.workflow,group),r=rows.find(x=>x.id===id)||{id:uid("status-"),label:"",color:"blue",enabled:true,next:[]};
 form("Edit "+group+" status",fields(field("label","Status name",r.label,"text",'maxlength="60" required')+select("color","Badge colour",E.tones,r.color)+field("position","Display order",id?rows.indexOf(r)+1:rows.length+1,"number",'min="1" required'))+
 `<label><input name="enabled" type="checkbox" ${r.enabled?"checked":""}> Enabled</label><label><input name="initial" type="checkbox" ${r.initial?"checked":""}> Default for new records</label><fieldset><legend>Allowed next statuses (empty allows all)</legend>${rows.filter(x=>x.id!==id).map(x=>`<label><input type="checkbox" name="next" value="${html(x.id)}" ${r.next.includes(x.id)?"checked":""}> ${html(x.label)}</label>`).join("")}</fieldset>`,f=>{
  const entry={...r,label:val(f,"label"),color:val(f,"color"),enabled:f.has("enabled"),initial:f.has("initial"),next:f.getAll("next")};
  if(entry.initial&&!entry.enabled)throw Error("Enable the default status.");
  const list=rows.filter(x=>x.id!==r.id).map(x=>entry.initial?{...x,initial:false}:x);
  list.splice(Math.max(0,Number(val(f,"position"))-1),0,entry);
  if(!list.some(x=>x.enabled))throw Error("Keep at least one enabled status.");
  state.workflow={...state.workflow,[group]:list};return store("Workflow status saved.");
 });
}
function gridSettings(){
  return `<section class="panel"><h2>Planning Sheet grid</h2><p class="muted">Set the default width and row spacing. Staff can override these on their own screen.</p><form id="grid-settings" class="tools">${select("width","Default column width",widths,state.gridDefaults?.width, 'aria-label="Default column width"')}${select("spacing","Default row spacing",spacings,state.gridDefaults?.spacing, 'aria-label="Default row spacing"')}<button class="primary">Save grid defaults</button></form></section>`;
}

let staffMatrixRevision=0,staffMatrixTab="requirements";
const staffMatrixSessions=["Breakfast","Lunch","Reception","Dinner"];
const staffAnchorLabel={arrival:"Event arrival",firstService:"First service / arrival",reception:"Reception / canapé",barOpen:"Bar opening",barClose:"Bar close",dessert:"Dessert end",eventFinish:"Event finish",lastService:"Last service / finish"};
function staffBandRow(b,index){
 return '<tr data-staff-band><td data-band-range>'+html(index+1)+'</td><td><input aria-label="Maximum guests" data-band-max type="number" min="1" max="100000" step="1" required value="'+html(b.max)+'"></td><td><input aria-label="Bar staff count" data-band-count type="number" min="1" max="1000" step="1" required value="'+html(b.count)+'"></td><td><button type="button" data-band-remove>Remove</button></td></tr>';
}
function matrixSettings(){
 if(!allowed("plan:manage"))return "";
 staffMatrixRevision=revision;
 const m=M.cleanStaffMatrix(state.staffMatrix),batch=M.cleanBatchSettings(m.batchSettings||{});
 const roles=[...new Set(M.ROLES)];
 const num=(key,value=m[key],step=key.endsWith("Ratio")?".01":"1")=>'<input name="'+html(key)+'" aria-label="'+html(key)+'" type="number" min="0" step="'+step+'" required value="'+html(value)+'">';
 const blank=()=>td('<small>Manual review</small>');
 const shared=(key,label)=>'<tr>'+td(html(label))+'<td colspan="4">'+num(key)+' <small>Shared table-service rule across supported sessions</small></td></tr>';
 const qty=(key,label)=>'<small>'+html(label)+'</small><strong data-staff-qty="'+html(key)+'"></strong>';
 const grid=table(["Staff role / service",...staffMatrixSessions],
 '<tr class="section"><td colspan="5">Floor staffing</td></tr>'+
 '<tr>'+td("Minimum floor staff")+'<td colspan="4">'+num("minimumFloorStaff")+' <small>Per active meal; shared across non-overlapping sessions</small></td></tr>'+
 '<tr>'+td("Buffet waiters")+td(num("breakfastGuests")+qty("Breakfast","PAX ÷ ratio"))+td(num("lunchGuests")+qty("Lunch buffet","PAX ÷ ratio"))+blank()+blank()+'</tr>'+
 shared("regularNearRatio","Regular · near-table staff / table")+shared("regularFarRatio","Regular · far-table staff / table")+shared("premiumRatio","Premium · staff / table")+
 '<tr>'+td("Table service · selected venue tier")+'<td colspan="4">'+qty("Table service","Shared table rule · test result")+'</td></tr>'+
 '<tr class="section"><td colspan="5">Bar and specialist staffing</td></tr>'+
 roles.filter(r=>r!=="Floor waiter").map(role=>'<tr>'+td(html(role))+staffMatrixSessions.map(session=>td(role==="Bar staff"&&["Reception","Dinner"].includes(session)?qty("Bar staff","Evening peak PAX · guest bands"):'<small>Manual allocation</small>')).join("")+'</tr>').join(""),"compact-matrix");
 const ratioTable=table(["Selectable ratios",...staffMatrixSessions],["guests","tables"].map(basis=>'<tr>'+td(basis==="guests"?"Staff : guests":"Staff : tables")+staffMatrixSessions.map(session=>{const key=M.staffRatioKey(session,basis);return td('<input name="'+html(key)+'" value="'+html(M.sessionStaffRatioOptions(m,session,basis).join(", "))+'" aria-label="'+html(session+" "+basis+" ratios")+'" required>');}).join("")+'</tr>').join(""),"compact-matrix");
 const timingKeys=[["Breakfast labour minutes / staff","breakfastMinutes"],["Lunch labour minutes / staff","lunchMinutes"],["Table service minutes / staff","dinnerServiceMinutes"],["Regular setup minutes / table","regularSetupMinutes"],["Premium setup minutes / table","premiumSetupMinutes"],["Regular clearance minutes / table","regularClearMinutes"],["Premium clearance minutes / table","premiumClearMinutes"]];
 const timingRows=roles.map(role=>{
  const saved=m.timingRules?.[role],r=saved||{start:"firstService",end:"lastService",startOffset:0,endOffset:0,maxMinutes:0};
  const selectAnchor=(key)=>'<select data-timing-field="'+key+'" aria-label="'+html(role+" "+key)+'">'+options(M.staffTimingAnchors.map(x=>[x,staffAnchorLabel[x]]),r[key])+'</select>';
  const offset=key=>'<input data-timing-field="'+key+'" aria-label="'+html(role+" "+key)+'" type="number" min="'+(key==="maxMinutes"?0:-720)+'" max="'+(key==="maxMinutes"?1440:720)+'" step="30" value="'+html(r[key])+'">';
  return '<tr data-staff-timing="'+html(role)+'">'+td(html(role))+td('<label><input type="checkbox" data-timing-enabled '+(saved?"checked":"")+'> Override</label>')+td(selectAnchor("start"))+td(offset("startOffset"))+td(selectAnchor("end"))+td(offset("endOffset"))+td(offset("maxMinutes"))+'</tr>';
 }).join("");
 const timing=table(["Role","Custom rule","Opening anchor","Offset min","Closing anchor","Offset min","Max min (0 = none)"],timingRows,"compact-matrix")+
 '<h3>Labour allowances</h3>'+table(["Rule","Minutes"],timingKeys.map(([label,key])=>'<tr>'+td(html(label))+td(num(key))+'</tr>').join(""),"compact-matrix");
 const bands=M.staffBarBands(m);
 const bandTable='<div class="grid"><table class="compact-matrix"><thead><tr><th>Guest band</th><th>Up to PAX</th><th>Staff</th><th>Action</th></tr></thead><tbody id="staff-band-body">'+bands.map(staffBandRow).join("")+'</tbody></table></div><button type="button" data-band-add>Add guest band</button><p class="muted">Above the last band, add one person per started group of '+num("barStepGuests")+' guests. Counts must be positive and limits increasing.</p>';
 const transportText=rows=>rows.map(r=>String(Math.floor(r.time/60)).padStart(2,"0")+":"+String(r.time%60).padStart(2,"0")+"="+r.capacity).join(", ");
 const batchRows=[["High Tea guests per floor waiter","teaGuests"],["Minimum shift span (minutes)","minSpan"],["Opening team capacity","openingStaff"],["Setup staff-minutes / buffet guest","guestSetupMinutes"],["Clearance staff-minutes / buffet guest","guestClosingMinutes"],["Short break (minutes)","minimumBreak"],["Maximum continuous minutes","maxContinuous"],["Maximum shift span (minutes)","maxSpan"],["Maximum paid minutes","maxPaid"]];
 const transport=select("batchPreference","Combine shifts", [["journeys","Fewer journeys"],["balanced","Balanced"],["hours","Fewer hours"]],batch.preference||"balanced")+'<label><input type="checkbox" name="batchEnabled" '+(batch.enabled?"checked":"")+'> Enable floor batch suggestions</label>'+table(["Rule","Value"],batchRows.map(([label,key])=>'<tr>'+td(html(label))+td('<input type="number" min="0" step="any" name="batch'+key+'" value="'+html(batch[key]??"")+'">')+'</tr>').join(""))+table(["Transport","Time=capacity (24:30 means next day)"],["arrivals","departures"].map(key=>'<tr>'+td(html(key))+td('<input name="batch'+key+'" value="'+html(transportText(batch[key]))+'">')+'</tr>').join(""));
 const counterGrid='<h3>Dinner buffet, thali &amp; Live Station</h3><p>Counter staff are included in the floor total. A manual count replaces the suggested number of counters.</p>'+table(["Rule","Default"],[["Guests per counter","counterGuests"],["Staff per counter","counterTeam"],["Live Station staff per counter","liveStationTeam"],["Floor support per extra counter","extraCounterSupport"],["Fixed setup minutes","counterSetupMinutes"],["Fixed clearance minutes","counterClearMinutes"]].map(([label,key])=>"<tr>"+td(label)+td(num(key))+"</tr>").join(""),"compact-matrix");
 const panels=[["requirements","Staff requirements",grid+counterGrid+"<h3>Session ratio choices</h3>"+ratioTable],["timing","Shift & timing",'<p class="muted">Unchecked roles retain their existing timing behaviour. Custom rules affect suggestions only; missing anchors require review. Offsets and limits use 30-minute steps.</p>'+timing],["bands","Bar staffing",bandTable],["transport","Transport & breaks",transport]];
 return '<h2>Staffing calculation matrix</h2><form id="matrix-settings"><div class="tools compact-plan-filters">'+panels.map(([id,label])=>'<button type="button" data-staff-matrix-tab="'+id+'" aria-pressed="'+(staffMatrixTab===id)+'" class="'+(staffMatrixTab===id?"primary":"secondary")+'">'+label+'</button>').join("")+'</div><div class="tools formula-fields"><label>Test guest count <input name="sampleGuests" type="number" min="1" max="100000" value="200" required></label><label>Counters <input name="sampleCounters" type="number" min="1" max="1000" placeholder="Auto"></label><label>Tables <input name="sampleTables" type="number" min="1" max="10000" value="20" required></label><label>Venue tier <select name="sampleTier"><option>Regular</option><option>Premium</option></select></label></div>'+panels.map(([id,label,body])=>'<section class="staff-formula-panel" data-staff-matrix-panel="'+id+'" '+(staffMatrixTab===id?"":"hidden")+'>'+body+'</section>').join("")+'<div id="staff-matrix-preview" aria-live="polite"></div><div class="actions"><button class="primary">Save all formula changes</button></div><p class="muted">Configuration changes do not rewrite saved staffing allocations. Roles without existing automatic headcount rules remain manual.</p></form>';
}
function readStaffMatrix(form){
 const data=new FormData(form),raw=Object.fromEntries(data),ratioOptions={},timingRules={};
 for(const session of staffMatrixSessions)for(const basis of ["guests","tables"]){const key=M.staffRatioKey(session,basis);ratioOptions[key]=String(raw[key]||"").split(",").map(v=>v.trim()).filter(Boolean);}
 const slots=key=>String(raw["batch"+key]||"").split(",").map(v=>v.trim()).filter(Boolean).map(v=>{const m=/^([0-9]{1,2}):([0-5][0-9])=([0-9]+)$/.exec(v);if(!m)throw Error("Use HH:MM=capacity for transport");return {time:Number(m[1])*60+Number(m[2]),capacity:Number(m[3])};});
 const batchSettings={preference:raw.batchPreference,teaGuests:raw.batchteaGuests,minSpan:raw.batchminSpan,enabled:data.has("batchEnabled"),arrivals:slots("arrivals"),departures:slots("departures")};
 for(const key of ["openingStaff","guestSetupMinutes","guestClosingMinutes","minimumBreak","maxContinuous","maxSpan","maxPaid"])batchSettings[key]=raw["batch"+key];
 const barBands=M.cleanBarBands([...form.querySelectorAll("[data-staff-band]")].map(r=>({max:Number(r.querySelector("[data-band-max]").value),count:Number(r.querySelector("[data-band-count]").value)})));
 for(const row of form.querySelectorAll("[data-staff-timing]"))if(row.querySelector("[data-timing-enabled]").checked)timingRules[row.dataset.staffTiming]=Object.fromEntries([...row.querySelectorAll("[data-timing-field]")].map(i=>[i.dataset.timingField,i.type==="number"?Number(i.value):i.value]));
 const [first,second]=barBands;
 return M.cleanStaffMatrix({...state.staffMatrix,...raw,barFirstGuests:first.max,barFirstCount:first.count,barSecondGuests:second.max,barSecondCount:second.count,barBands,timingRules,ratioOptions,batchSettings});
}
function compareStaffMatrix(){
 const form=$("matrix-settings"),output=$("staff-matrix-preview");if(!form||!output)return;
 try{
  const raw=Object.fromEntries(new FormData(form)),sample={guests:raw.sampleGuests,tables:raw.sampleTables,band:raw.sampleTier};
  const before=M.previewStaffMatrix(state.staffMatrix,sample),after=M.previewStaffMatrix(readStaffMatrix(form),sample);
  for(const el of form.querySelectorAll("[data-staff-qty]")){const key=el.dataset.staffQty,n=key==="Bar staff"?after.bar:after.rows.find(r=>r.name===key)?.staff;el.textContent=n==null?"Manual review":n+" staff";}
  const qty=row=>row?row.staff+" staff · "+(row.minutes/60).toFixed(2)+" labour hrs":"—";
  const rows=after.rows.map(r=>"<tr>"+td(html(r.name))+td(html(qty(before.rows.find(b=>b.name===r.name))))+td(html(qty(r)))+td(html(r.formula))+"</tr>").join("");
  const bar=n=>n==null?"Manual review":n+" staff";
  const trial=rawMatrix=>{const matrix=M.cleanStaffMatrix(rawMatrix),p=M.counterPlan(Number(sample.guests),Math.ceil(sample.guests/matrix.lunchGuests),raw.sampleCounters,null,matrix);return p.staff+" total · "+p.opening+" open / "+p.closing+" close";};
  const check="<tr>"+td("Dinner buffet")+td(trial(state.staffMatrix))+td(trial(readStaffMatrix(form)))+td("Includes counter team")+"</tr>";
  output.innerHTML=check&&table(["Live test","Saved","Proposed","Basis"],rows+check+"<tr>"+td("Bar staffing")+td(html(bar(before.bar)))+td(html(bar(after.bar)))+td("Guest band")+"</tr>","compact-matrix");
  const bandRows=[...form.querySelectorAll("[data-staff-band]")];let prev=0;for(const row of bandRows){const max=Number(row.querySelector("[data-band-max]").value);row.querySelector("[data-band-range]").textContent=(prev+1)+"–"+max;prev=max;}
 }catch(e){output.textContent=e.message;}
}
async function saveStaffMatrix(form){
 if(busy||!allowed("plan:manage"))return;
 try{const matrix=readStaffMatrix(form);busy=true;const result=await api("/api/planning/staff-formulas",{revision:staffMatrixRevision,matrix});state.staffMatrix=result.matrix;stable.staffMatrix=E.clone(result.matrix);revision=result.revision;render();say("Staff calculation matrix saved. Existing allocations unchanged.");changes?.postMessage("planning-updated");}catch(e){failure(e.message);}finally{busy=false;}
}
host.addEventListener("click",ev=>{
 const t=ev.target.closest("button"),form=t?.closest("#matrix-settings");if(!form||busy)return;
 if(t.dataset.staffMatrixTab){staffMatrixTab=t.dataset.staffMatrixTab;for(const panel of form.querySelectorAll("[data-staff-matrix-panel]"))panel.hidden=panel.dataset.staffMatrixPanel!==staffMatrixTab;for(const btn of form.querySelectorAll("[data-staff-matrix-tab]")){const active=btn.dataset.staffMatrixTab===staffMatrixTab;btn.className=active?"primary":"secondary";btn.setAttribute("aria-pressed",String(active));}}
 else if(t.hasAttribute("data-band-add")){const body=$("staff-band-body"),last=body.lastElementChild;if(body.children.length>=30)return;body.insertAdjacentHTML("beforeend",staffBandRow({max:Math.min(100000,Number(last.querySelector("[data-band-max]").value)+100),count:Number(last.querySelector("[data-band-count]").value)},body.children.length));compareStaffMatrix();}
 else if(t.hasAttribute("data-band-remove")){const row=t.closest("[data-staff-band]");if(row.parentElement.children.length<=2)return say("Keep at least two bar bands.");row.remove();compareStaffMatrix();}
});
const formulaScope={style:"Buffet",search:"",category:"",qtyFilter:"all",display:"qty",scale:"guests",period:"main",course:"",type:"Steel",pax:200,tables:20,optional:false};
let formulaEdits=new Map(),formulaBaseRevision=null;
function effectiveMatrixRules(){
 const merged={...state.cclgRules};
 for(const [key,raw] of formulaEdits){const parsed=parseMatrixFormula(raw);if(parsed)merged[key]=parsed;else delete merged[key];}
 return cleanCCLGRules(merged);
}
function matrixContext(style,session){
 const type=style.startsWith("Thali:")?style.slice(6):null;
 return [{name:session,pax:formulaScope.pax},{style:type?"Buffet":style,tables:formulaScope.tables,thali:!!type,thaliType:type||"Steel",katori:defaultKatoriPerThali(type),dessert:formulaScope.optional,coffee:formulaScope.optional,lassi:formulaScope.optional,qty:{}}];
}
function matrixValue(key,rules){
 const [style,session,course,id]=key.split("|"),[meal,settings]=matrixContext(style,session);
 return cclgQuantity(id,meal,settings,rules,course||null);
}
const compactMatrixStyle=`<style>
#cclg-compact{width:100%;min-width:0;box-sizing:border-box}
#cclg-compact :is(.tools,.actions){display:flex;align-items:center;flex-wrap:wrap;gap:4px 8px;margin:4px 0;padding:0}
#cclg-compact label{display:inline-flex;align-items:center;gap:4px;margin:0;font-size:12px;min-width:0}
#cclg-compact :is(input,button,select){box-sizing:border-box;min-width:0!important;min-height:0!important;height:26px;padding:2px 5px!important;font-size:12px!important;margin:0}
#cclg-compact .tools :is(input,select){width:auto;max-width:145px}
#cclg-compact .tools input[type=number]{width:70px}
#cclg-compact #cclg-matrix-scroll{display:block;width:100%;max-height:none!important;overflow:visible!important}
#cclg-matrix-scroll table{width:100%!important;table-layout:fixed;min-width:0!important}
#cclg-compact #cclg-matrix-scroll :is(td,th){width:auto!important;min-width:0!important;padding:2px 4px!important;font-size:12px!important;white-space:normal!important;overflow-wrap:anywhere;line-height:1.2;vertical-align:middle}
#cclg-compact #cclg-matrix-scroll th:first-child{width:27%!important}
#cclg-compact tr[hidden]{display:none!important}
#cclg-compact td>input{display:inline-block!important;width:calc(100% - 44px)!important;max-width:100%!important;height:24px}
#cclg-compact td>.matrix-rule-builder{display:inline-block!important;width:38px;height:24px;margin-left:3px}
#cclg-compact :is([data-display=qty],[data-display=both]) td>.matrix-cell,
#cclg-compact [data-display=formula] td>[data-matrix-result],
#cclg-compact :is([data-display=qty],[data-display=formula]) .matrix-basis{display:none!important}
#cclg-compact .matrix-basis{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:11px}
#cclg-compact .matrix-builder-fields{min-width:0!important}
#cclg-compact .matrix-builder-fields :is(input,select){max-width:100%}
#cclg-compact td[data-changed=true]{background:#fef1b6!important}
#cclg-compact .actions{font-size:12px}
#cclg-compact .actions span:first-of-type{font-weight:bold}
@media(max-width:650px){#cclg-compact td>input{width:100%!important}#cclg-compact td>.matrix-rule-builder{margin:1px 0}}
</style>`;
function fitMatrix(area,move=0,reveal=null){
 const box=area.closest("#cclg-compact"),body=area.querySelector("tbody");
 const rows=Array.from(body.rows),filter=formulaScope.qtyFilter;
 const current=reveal?.closest("tr");
 const matches=rows.filter(row=>{
  const positive=Array.from(row.querySelectorAll("[data-matrix-result],output")).some(el=>Number(el.value)>0);
  return filter==="all"||positive===(filter==="yes")||row===current||!!row.querySelector("input:invalid");
 });
 const counter=box.querySelector("[data-range]");
 counter.textContent=matches.length?"1–"+matches.length+" of "+matches.length:"No matching items";
 for(const row of rows)row.hidden=false;
 const height=Math.max(1,...rows.map(row=>row.getBoundingClientRect().height));
 const available=window.innerHeight-body.getBoundingClientRect().top-box.querySelector(".actions").getBoundingClientRect().height-38;
 const size=Math.max(1,Math.floor(available/height));
 const target=matches.indexOf(current);
 const last=Math.max(0,Math.ceil(matches.length/size)-1);
 const page=Math.max(0,Math.min(last,target>=0?Math.floor(target/size):Number(area.dataset.page||0)+move));
 area.dataset.page=page;
 const start=page*size,visible=new Set(matches.slice(start,start+size));
 for(const row of rows)row.hidden=!visible.has(row);
 if(matches.length)counter.textContent=(start+1)+"–"+(start+visible.size)+" of "+matches.length;
 box.querySelector("[data-step='-1']").disabled=!page;
 box.querySelector("[data-step='1']").disabled=page===last;
}
host.addEventListener("click",ev=>{
 const step=ev.target.closest("#cclg-compact [data-step]");
 if(step)fitMatrix($("cclg-matrix-scroll"),Number(step.dataset.step));
});
host.addEventListener("focusout",ev=>{
 if(!ev.target.closest("#cclg-matrix-scroll")||formulaScope.qtyFilter==="all")return;
 requestAnimationFrame(()=>{
  const area=$("cclg-matrix-scroll");
  if(area)fitMatrix(area,0,area.contains(document.activeElement)?document.activeElement:null);
 });
});
window.addEventListener("resize",()=>{
 const area=$("cclg-matrix-scroll");
 if(area)fitMatrix(area,0,area.contains(document.activeElement)?document.activeElement:null);
},{signal:lifecycle.signal});
function cclgFormulaSettings(){
 if(!allowed("plan:manage"))return "";
 const columns=matrixColumns(formulaScope),all=Object.entries(cclgItems).filter(([,r])=>r[0]!=="Ice"),cats=[...new Set(all.map(([,r])=>r[0]))];
 const rows=all.filter(([id,r])=>(!formulaScope.category||r[0]===formulaScope.category)&&[id,r[1],r[0]].join(" ").toLowerCase().includes(formulaScope.search.toLowerCase()));
 if(formulaScope.style==="Thali")rows.sort(([a],[b])=>Number(["THALI","KATORI"].includes(b))-Number(["THALI","KATORI"].includes(a)));
 const saved=state.cclgRules||{};
 const body=rows.map(([id,r])=>'<tr><th scope="row" title="'+html(r[0]+" · "+id)+'">'+html(r[1])+'</th>'+columns.map(col=>{
  const key=cclgRuleKey(col.style,col.session,col.course,id),value=formulaEdits.has(key)?formulaEdits.get(key):matrixFormulaText(saved[key]),base=matrixValue(key,{...saved,[key]:undefined});
  if(id==="BOWLFORK")return '<td>Manual on PO</td>';
  if(col.style.startsWith("Thali:")&&!["THALI","KATORI"].includes(id))return '<td><output data-inherited="'+html(key)+'"></output> · Buffet</td>';
  return '<td><input type="number" min="0" max="1000000" step="1" data-matrix-result="'+html(key)+'" aria-label="'+html(r[1]+" "+col.label+" quantity")+'"><input class="matrix-cell" data-matrix-key="'+html(key)+'" aria-label="'+html(r[1]+" "+col.label)+'" value="'+html(value)+'" placeholder="'+html(base.basis.replace(/^Built-in · /,""))+'"><button type="button" class="matrix-rule-builder" data-matrix-build title="Build rule" aria-label="Build rule for '+html(r[1]+" "+col.label)+'">Rule</button><small class="matrix-basis">'+html(saved[key]?"D1 override":"Inherited · "+base.basis)+'</small></td>';
 }).join("")+'</tr>').join("");
 return compactMatrixStyle+'<section id="cclg-compact"><div class="tools compact-plan-filters"><strong>CCLG formula matrix</strong>'+[...Object.keys(cclgRules),"Thali"].map(style=>button(style,"cclg-matrix-style",style,style===formulaScope.style?"primary":"secondary")).join("")+'</div><div class="tools compact-plan-filters">'+
 '<label>Search <input data-matrix-control="search" value="'+html(formulaScope.search)+'" placeholder="Item or code"></label>'+select("matrix-category","Category",[["","All categories"],...cats],formulaScope.category,'data-matrix-control="category"')+
 select("matrix-qty","Qty",[["all","All"],["yes","Yes"],["no","No"]],formulaScope.qtyFilter,'data-matrix-control="qtyFilter" title="Yes means a positive quantity in any displayed meal"')+
 matrixFilters(formulaScope,select)+'<label>Test PAX <input type="number" min="0" max="10000" data-matrix-control="pax" value="'+formulaScope.pax+'"></label><label>Tables <input type="number" min="0" max="10000" data-matrix-control="tables" value="'+formulaScope.tables+'"></label>'+select("matrix-display","Display",[["both","Quantity and explanation"],["formula","Advanced formulas"],["qty","Quantity only"]],formulaScope.display,'data-matrix-control="display"')+
 '<label><input type="checkbox" data-matrix-control="optional" '+(formulaScope.optional?"checked":"")+'> Optional inputs</label><details><summary>Help</summary>Qty Yes includes any positive displayed meal. Thali inherits Buffet for other items. Enter the quantity needed for the guest or table count above. Clear it to restore the default. Whole-meal rules take priority over course quantities. Choose Advanced formulas to edit the calculation directly. Saved orders stay unchanged. Quantities are individual items before pack rounding.</details></div>'+
 '<div id="cclg-matrix-scroll" class="grid cclg-matrix-scroll" data-display="'+html(formulaScope.display)+'"><table class="cclg-matrix-table"><thead><tr><th>Item</th>'+columns.map(col=>'<th>'+html(col.label)+'</th>').join("")+'</tr></thead><tbody>'+body+'</tbody></table></div>'+
 '<div class="actions"><button type="button" data-step="-1">Previous</button><span data-range aria-live="polite"></span><button type="button" data-step="1">Next</button>'+button("Reset unsaved edits","cclg-matrix-discard")+button("Save all formula changes","cclg-matrix-save","","primary")+'<span id="cclg-matrix-status" role="status"></span></div></section>';
}

mountMatrixEditor(host,formulaScope,{plateCount:key=>matrixValue(key,effectiveMatrixRules()).quantity});
function plainEquipment(basis){
 const raw=String(basis).replace(/^Built-in · /,"").trim();
 const m=/^(GST|TBL)(?:([+/*X-])(\d+)(%)?)?$/.exec(raw.replace(/\s/g,""));
 if(!m)return raw==="Built-in service rules"?"Based on meal and service options":raw.replaceAll("GST","Guests").replaceAll("TBL","Tables");
 const unit=m[1]==="GST"?"guests":"tables",n=m[3];
 if(!n)return "One per "+unit.slice(0,-1);
 if(m[4])return (m[2]==="/"?n:Number(100)+(m[2]==="+"?1:-1)*Number(n))+"% of "+unit+", rounded up";
 return m[2]==="/"?"One per "+n+" "+unit+", rounded up":m[2]==="+"?"One per "+unit.slice(0,-1)+" plus "+n+" extra":n+" per "+unit.slice(0,-1);
}
function compareFormula(){
 const area=$("cclg-matrix-scroll"),status=$("cclg-matrix-status");if(!area||!status)return;
 let rules;
 try{rules=effectiveMatrixRules();}catch(e){status.textContent=e.message;fitMatrix(area,0,area.contains(document.activeElement)?document.activeElement:null);return;}
 for(const input of area.querySelectorAll("[data-matrix-key]")){
  const key=input.dataset.matrixKey;
  try{input.setCustomValidity("");const result=matrixValue(key,rules),out=input.parentElement.querySelector("[data-matrix-result]");if(out!==document.activeElement){out.value=String(result.quantity);out.setCustomValidity("");}const words=plainEquipment(result.basis);out.title=words;input.parentElement.querySelector(".matrix-basis").textContent=words+" → "+result.quantity+" needed";input.parentElement.dataset.changed=String(formulaEdits.has(key));}
  catch(e){input.setCustomValidity(e.message);}
 }
 for(const out of area.querySelectorAll("[data-inherited]"))out.value=matrixValue(out.dataset.inherited,rules).quantity;
 if(!area.querySelector("input:invalid"))status.textContent=formulaEdits.size+" unsaved formula changes.";
 fitMatrix(area,0,area.contains(document.activeElement)?document.activeElement:null);
}
async function saveFormulaMatrix(){
 if(busy||!allowed("plan:manage")||!formulaEdits.size)return;
 const invalid=$("cclg-matrix-scroll")?.querySelector("input:invalid");if(invalid){fitMatrix($("cclg-matrix-scroll"),0,invalid);invalid.reportValidity();return;}
 try{
  const rules=effectiveMatrixRules();busy=true;
  const saved=await api("/api/planning/cclg-formulas",{revision:formulaBaseRevision??revision,rules});
  state.cclgRules=saved.rules;stable.cclgRules=E.clone(saved.rules);revision=saved.revision;formulaEdits.clear();formulaBaseRevision=null;render();say("CCLG formulas saved. Existing POs unchanged.");changes?.postMessage("planning-updated");
 }catch(e){failure(e.message);}finally{busy=false;}
}
async function renderSelected(id=refreshId){if(tab==="Staffing"&&rights.staffView===true||tab==="Plan"&&cfg.eventTasks?.().event)await refreshStaffingProgress();if(id===refreshId&&!lifecycle.signal.aborted)render();}
function resizePlanningColumns(){
 const grid=$("screen").querySelector("table.weekly");if(!grid)return;
 const sizes=localView.columns||{};
 for(const th of grid.querySelectorAll("thead th")){
  const label=th.textContent;
  const setWidth=w=>{const size=Math.max(55,Math.min(500,Math.round(w)));th.style.minWidth=size+"px";return size;};
  if(Number.isFinite(sizes[label]))setWidth(sizes[label]);
  const grip=document.createElement("button");grip.type="button";grip.className="column-grip";grip.setAttribute("aria-label","Resize "+label);grip.title="Drag to resize or use left and right arrow keys";th.append(grip);
  const saveSize=w=>{localView.columns={...localView.columns,[label]:setWidth(w)};try{localStorage.setItem(localKey,JSON.stringify(localView));}catch{}};
  grip.onkeydown=ev=>{if(!["ArrowLeft","ArrowRight"].includes(ev.key))return;ev.preventDefault();saveSize(th.getBoundingClientRect().width+(ev.key==="ArrowLeft"?-12:12));};
  grip.onpointerdown=ev=>{if(ev.button!==0)return;ev.preventDefault();const x=ev.clientX,w=th.getBoundingClientRect().width;grip.setPointerCapture(ev.pointerId);
   grip.onpointermove=e=>setWidth(w+e.clientX-x);
   grip.onpointerup=e=>{saveSize(w+e.clientX-x);grip.onpointermove=null;};
   grip.onlostpointercapture=()=>{grip.onpointermove=null;};
  };
 }
}
function render() {
  if(tab==="Plan")PMode=planningViewMode;else if(PMode==="five")PMode="week";
  const menus=[["Plan","Event Planning"],...(canReport()?[["Report","Reports"]]:[]),...(allowed("unit:manage")?[["Build","Drinks PO"],["CCLG","CCLG PO"],["Linen","Linen PO"],["Furniture","Furniture PO"],["Ice","Ice PO"],["Stored","Stored POs"],["Stock","Stock & orders"],["Dispatch","From Unit"],["Recipes","Recipe Book"],["Admin","Admin Settings"]]:[])];
  if(!embedded&&!menus.some(x=>x[0]===tab))tab="Plan";
  $("navigation").innerHTML=(embedded?[]:menus).map(([id,label])=>`<button data-op="tab" data-id="${id}" aria-current="${tab===id?"page":"false"}">${html(label)}</button>`).join("");
  const view=preferences();$("screen").dataset.gridWidth=view.width;$("screen").dataset.gridSpacing=view.spacing;
  $("screen").innerHTML=tab==="Plan"?eventViewSwitch()+(eventView==="folder"?folderView():eventView==="register"?'<section id="event-register"></section>':planViewV2()):tab==="Staffing"?staffingWorkspace():tab==="Report"?reportView():tab==="Stock"?stockNavigation()+stockView():tab==="Dispatch"?stockNavigation()+dispatchView():tab==="Venues"?venueView():tab==="Build"?poList():["CCLG","Linen","Furniture","Ice","Order history"].includes(tab)?cclgList():tab==="Grid"?gridSettings():tab==="Workflow"?statusSettings():tab==="Matrix"?matrixSettings():tab==="CCLG formulas"?cclgFormulaSettings():register(tab);
  if(tab==="Plan"&&rights.eventView&&eventView==="register")eventRegister($("event-register"),eventFilters,{state,E,M,rights,html,button,td,table,form,show,say,dateText,api,removalURL,batchAssign,canEditEvent,roleAgency,month,render,revision,store,importPanel,setBusy:v=>busy=v,done:async saved=>{load(saved,state.selected);close();await renderSelected();changes?.postMessage("planning-updated");}});
  cfg.onEventPlanningView?.(tab==="Plan"?eventView:"");
   if(tab==="Plan"&&eventView==="planning"){planSelection();resizePlanningColumns();}

  if(tab==="Staff"){
   const root=$("inline-staff-directory"),active=()=>!!root?.isConnected&&tab==="Staff"&&!lifecycle.signal.aborted;
   void import("./staff-profile-ui.mjs").then(m=>{if(active())return m.mountStaffProfiles({root,active,title:"Agencies & independent staff",call:(path,method="GET",input)=>api(path,method==="GET"?undefined:input,method),onSaved:async()=>{refreshNeeded=true;changes?.postMessage("staff-directory-saved");const selected=state.selected,prior=revision;try{const latest=await api();if(active()&&!busy&&revision===prior){load(latest,selected);refreshNeeded=false;}else if(!lifecycle.signal.aborted)void refreshPlanning(selected);}catch{/* Keep the saved directory visible; reload planning on the next refresh. */}}});}).catch(e=>{if(active())root.textContent=e.message;});
  }
  if(tab==="CCLG formulas"){compareFormula();requestAnimationFrame(()=>{const area=$("cclg-matrix-scroll");if(area)fitMatrix(area);});}
  if(tab==="Matrix")compareStaffMatrix();
}
host.addEventListener("dragstart",ev=>{const b=ev.target.closest("[data-five-move]");if(!b||tab!=="Plan"||PMode!=="five"||!allowed("plan:manage")||busy)return;ev.dataTransfer.setData("application/x-raga-event",b.dataset.fiveMove);ev.dataTransfer.effectAllowed="move";});
host.addEventListener("dragover",ev=>{if(tab!=="Plan"||PMode!=="five"||!allowed("plan:manage")||!ev.target.closest("[data-five-drop]")||!Array.from(ev.dataTransfer.types).includes("application/x-raga-event"))return;ev.preventDefault();ev.dataTransfer.dropEffect="move";ev.target.closest("[data-five-drop]").classList.add("rp-over");});
host.addEventListener("dragleave",ev=>ev.target.closest("[data-five-drop]")?.classList.remove("rp-over"));
host.addEventListener("drop",ev=>{ev.target.closest("[data-five-drop]")?.classList.remove("rp-over");const target=ev.target.closest("[data-five-drop]");if(!target||tab!=="Plan"||PMode!=="five"||!allowed("plan:manage")||busy)return;const e=event(ev.dataTransfer.getData("application/x-raga-event"));if(!e)return;ev.preventDefault();moveToFivePlan(e,byId(state.plans,target.dataset.fiveDrop));});
host.addEventListener("click",ev=>{
  const b=ev.target.closest("[data-op]");if(!b||busy)return;
  const op=b.dataset.op, [id,sub]=String(b.dataset.id||"").split("|"), e=event(id);
  switch(op){
   case "po-document-mode":if(DOCUMENT_VIEWS.includes(id)){writeDocumentView(cfg.getProfile?.(),"po",id);render();}break;
   case "po-document-step":{const kinds=poQueueKind==="all"?["Drinks","CCLG","Linen","Furniture","Ice"]:[poQueueKind];const next=kinds[kinds.indexOf(poSlideKind)+Number(id)];if(next){poSlideKind=next;render();}break;}
   case "event-view":if(["planning","folder"].includes(id)||id==="register"&&rights.eventView){setEventView(id);render();}break;
   case "event-folder-open":if(e){folderSearch="";folderYear=e.date.slice(0,4);folderMonth=e.date.slice(5,7);chooseFolder(e);setEventView("folder");render();}break;
   case "event-folder-select":if(e){chooseFolder(e);render();}break;
   case "event-folder-reset":folderYear="";folderMonth="";folderSearch="";folderEventId="";render();break;
    case "event-folder-search":folderSearch=$("event-folder-search")?.value||"";render();$("event-folder-search")?.focus();break;
    case "po-queue-refresh":void refreshPlanning();break;
   case "po-queue-status":if(["all","ready","review","waiting","saved"].includes(id)){poQueueStatus=id;render();}break;
   case "new-standalone-drinks":if(cfg.createDrinks)cfg.onStandaloneDrinks?.();break;
   case "staffing-refresh":void refreshPlanning();break;
    case "staffing-filter":if(["ready","planned","waiting","all"].includes(id)){staffingFilter=id;render();}break;
    case "estate-mode":$("plan-mode").value=id;$("plan-mode").dispatchEvent(new Event("change",{bubbles:true}));break;
   case "calendar-week":{
    const target=$("screen").querySelector('[data-week-of="'+weekOf(id)+'"]');
    if(target){target.scrollIntoView({block:"center"});target.tabIndex=-1;target.focus({preventScroll:true});}
    else say("No events match this week.");
    break;
   }
   case "cal-shift":month=new Date(Date.UTC(+month.slice(0,4),+month.slice(5)-1+Number(id),1)).toISOString().slice(0,7);year=month.slice(0,4);render();break;
   case "plan-detail":if(["overview","staffing","orders"].includes(id)){planDetailView=id;render();}break;
    case "move-week":{const i=state.plans.findIndex(x=>x.id===state.selected),next=state.plans[i+Number(id)];if(next){state.selected=next.id;month=next.start.slice(0,7);year=month.slice(0,4);render();}break;}
   case "move-five-week":fiveAnchor=E.addDays(fiveAnchor,7*Number(id));render();break;
   case "five-today":fiveAnchor=E.periodRange("Mon–Sun",today()).start;collapsedWeeks.clear();expandedEmptyWeeks.clear();render();break;
   case "toggle-five-week":{const control=$("screen").querySelectorAll("[data-week-heading] button");const current=[...control].find(b=>b.dataset.id===id);if(current?.textContent.trim().startsWith("▸")){collapsedWeeks.delete(id);expandedEmptyWeeks.add(id);}else{collapsedWeeks.add(id);expandedEmptyWeeks.delete(id);}render();break;}
   case "select-five-plan":if(fiveVisiblePlans().some(p=>p.id===id)){state.selected=id;render();}break;
   case "move-five-event":if(e)selectedRows().includes(e)?movePicked(selectedRows()):move(e);break;
   case "new-five-plan":if(allowed("plan:manage"))newFivePlan(id);break;
   case "jump-week":if(byId(state.plans,id)){state.selected=id;month=plan().start.slice(0,7);year=month.slice(0,4);PMode="week";if(tab==="Plan")planningViewMode="week";render();}break;
   case "cclg-matrix-style":if(formulaScope.style!==id)formulaScope.scale=id==="Thali"?"plates":formulaScope.scale==="plates"?"guests":formulaScope.scale;formulaScope.style=id;formulaScope.category="";render();break;
   case "cclg-matrix-discard":formulaEdits.clear();formulaBaseRevision=null;render();break;
   case "cclg-matrix-save":void saveFormulaMatrix();break;
   case "tab":if(id==="Report"&&!canReport())return;if(!["Plan","Report"].includes(id)&&!(["CCLG","Linen","Furniture","Ice"].includes(id)&&allowCCLGTab())&&!allowed("unit:manage"))return;if(["Stored","Recipes","Admin"].includes(id)){location.href="/?workspace="+id.toLowerCase();return;}tab=id;render();say();cfg.onPlanningTab?.(id);if(["CCLG","Linen","Furniture","Ice"].includes(id))loadStandalone();break;
   case "close":close();break;
   case "edit-status":if(allowed("plan:manage")&&Object.hasOwn(E.workflows,id))editStatus(id,sub);break;
   case "reset-grid":localView={};try{localStorage.removeItem(localKey);}catch{}render();$("screen").querySelector(".grid-view-options").open=true;break;
   case "edit-plan":editPlan(plan());break;case "new-plan":editPlan();break;
   case "share":share();break;case "add-event":if(rights.add!==false)editEvent();break;
   case "introductions":void import("./introductions-ui.mjs").then(m=>m.openMail(api,plan().id,range(plan()),rights.intro,html)).catch(e=>failure(e.message));break;
   case "rp-assign":batchAssign(selectedRows());break;
   case "rp-move":movePicked(selectedRows());break;
   case "rp-bin":void recyclePicked(selectedRows());break;
   case "rp-clear":pickedRows().forEach(n=>n.checked=false);syncPicked();break;
   case "batch-assign":batchAssign();break;
   case "email-staffing":if(e)reviewPlanningMail("staffing",[e]);else emailStaffingPlan();break;
   case "whatsapp-staffing":reviewPlanningWhatsApp("staffing",e?[e]:filteredPeriodEvents(viewPeriod()));break;
   case "finance-rates":viewFinanceRates();break;
   case "new-cclg":openStandalone(null,id==="Linen"?"Linen":id==="Furniture"?"Furniture":id==="Ice"?"Ice":"CCLG");break;
   case "match-cclg":if(e)openEventOrder(e,sub==="Linen"?"Linen":sub==="Furniture"?"Furniture":sub==="Ice"?"Ice":"CCLG");break;
   case "email-event-po":if(e)reviewPlanningMail("cclg",[e],false,sub==="Linen"?"Linen":sub==="Furniture"?"Furniture":sub==="Ice"?"Ice":"CCLG");break;
   case "open-standalone-cclg":if(cfg.editCCLG)api("/api/planning/cclg/"+encodeURIComponent(id)).then(({order})=>openStandalone(order,order.kind||"CCLG")).catch(err=>failure(err.message));break;
   case "email-standalone-cclg":if(cfg.editCCLG)reviewPlanningMail("cclg",[{id}],true,sub==="Linen"?"Linen":sub==="Furniture"?"Furniture":sub==="Ice"?"Ice":"CCLG");break;
   case "email-cclg":if(e)reviewPlanningMail("cclg",[e]);break;
   case "cclg":if(e)openEventOrder(e);break;
   case "sample-print-studio":if(e&&cfg.eventTasks?.().event)void import("./menu-linked-library.mjs").then(m=>m.openEventThreeSample(e)).catch(err=>say(err.message));break;
   case "menu-studio":if(e)sendEventToMenuStudio(e);break;
   case "event":if(e)eventDetails(e);break;
   case "edit-event":if(e)editEvent(e);break;
   case "add-session":$("session-entries")?.insertAdjacentHTML("beforeend",sessionRow());break;
   case "add-extra":$("extra-entries")?.insertAdjacentHTML("beforeend",extraRow());break;
    case "add-event-manager":if(e&&canEditEvent(e))$("additional-event-managers")?.insertAdjacentHTML("beforeend",additionalManagerRow({managerShift:defaultPayShift(e)}));break;
    case "add-chef":{ // Open the canonical Kitchen Staffing record, never legacy chefAssignments.
   const panel=$("staff-chef-editor");if(!panel||!e||role!=="OPM"||!canEditEvent(e))break;
   if(!panel.hidden){panel.querySelector('[data-add-kitchen-chef]')?.click();break;}
     panel.hidden=false;const id=e.id;const active=()=>panel.isConnected&&$("drawer").open&&$("active-form")?.dataset.staffEventId===id;
     void import("./department-staffing-ui.mjs").then(m=>{if(active())return m.mountDepartmentStaffing({host:panel,eventId:id,mode:"kitchen",call:(path,method,body)=>api(path,body,method),active,addChefOnOpen:true});}).catch(err=>{if(active())panel.textContent=err.message;});break;
    }
    case "staff-use-suggestion":{
   const row=b.closest("[data-live-shift]"),frm=$("active-form");if(!row||!frm)break;
   if(staffRowField(row,"Draft").value==="cleared"){
      staffRowState(row,"pending");
   const active=state.events.find(x=>x.id===frm.dataset.staffEventId);
   if(active){
   const calc=shiftConfig(active,frm);
       updatePendingStaffRows(frm,{...active,calc});
      }
     }
   const i=row.dataset.staffPrimary,demand=frm.elements["staff"+i];if(demand&&demand.value==="")demand.value=row.dataset.peak||staffRowField(row,"Count").value;staffRowState(row,"active");refreshStaffLabour(frm);staffRowField(row,"Count").focus();break;
    }
    case "staff-clear-shift":{
   const row=b.closest("[data-staff-primary]"),frm=$("active-form");if(!row||!frm)break;
   if(!confirm("Clear this primary shift from the draft? Required headcount and other shifts stay unchanged. Save staffing to confirm."))break;
     for(const k of ["Count","Start","End","Break","BreakStart","BreakEnd"])staffRowField(row,k).value="";
     staffRowState(row,"cleared");refreshStaffLabour(frm);break;
    }
    case "add-staff-shift":{
   if(!e||!canEditEvent(e)||rights.staffEdit===false||!["floor","bar","kitchen"].includes(sub))break;
   const frm=$("active-form"),targetRole=sub==="bar"?"Bar staff":sub==="kitchen"?"Kitchen Porter":"Floor waiter";
   const i=E.staffRoles(e.staffing).indexOf(targetRole),primary=frm?.querySelector('[data-staff-primary="'+i+'"]');
   if(primary&&["pending","cleared"].includes(staffRowField(primary,"Draft").value)){
   if(staffRowField(primary,"Draft").value==="cleared"){
       staffRowState(primary,"pending");
   const calc=shiftConfig(e,frm);
       updatePendingStaffRows(frm,{...e,calc});
      }
   const demand=frm.elements["staff"+i];if(demand&&demand.value==="")demand.value=primary.dataset.peak||staffRowField(primary,"Count").value;staffRowState(primary,"active");refreshStaffLabour(frm);staffRowField(primary,"Count").focus();break;
     }
   const target="staff-allocation-"+sub;
   if(!frm||$(target)?.querySelectorAll("[data-live-shift]").length>=149){failure("This event can hold up to 150 actual staffing rows.");break;}
   const config=shiftConfig(e,frm);
   const row=(sub==="floor"&&frm.floorNext)||(sub==="bar"&&frm.barNext)||staffTimeSuggestion({...e,calc:config},targetRole,"");
     $(target)?.insertAdjacentHTML("beforeend",staffShiftRow({...row,role:targetRole,agencyId:frm.elements["roleAgency"+i]?.value||""},null,"active"));
     $(target)?.lastElementChild?.querySelector('[name="allocationCount"]')?.focus();refreshStaffLabour(frm);break;
    }

case "remove-entry":{const node=b.closest(".entry"),wasShift=node?.classList.contains("shift-row");node?.remove();if(wasShift)refreshStaffLabour($("active-form"));break;}
   case "move":if(e)move(e);break;
   case "remove":if(e&&rights.delete&&canEditEvent(e))void reviewEventRemoval(e);break;
   case "removed-events":if(rights.delete)void removedEvents();break;
   case "restore-event":if(rights.delete)void restoreRemovedEvent(id);break;
   case "bar-staffing":case "staffing":if(e&&rights.staffView!==false){cfg.onSelectEvent?.(e);staffCalcPanel(e);}break;
   case "booking":if(e)bookingV2(e,sub);break;
   case "import":importPanel();break;
   case "open-event-sheet":if(e&&(cfg.eventTasks?.().event||!workspaceMode&&canEditEvent(e))){if(cfg.onEventTask){close();void cfg.onEventTask("event",e).catch(error=>say(error.message));}else location.href="/?workspace=event-sheet&planningEvent="+encodeURIComponent(e.id);}break;
   case "event-task":if(e&&cfg.onEventTask){close();void cfg.onEventTask(sub,e).catch(error=>say(error.message));}break;
   case "event-sheet":eventSheetPanel(e);break;
   case "staff-calc":if(e)staffCalcPanel(e,{legacy:true});break;
   case "assign-drinks-supplier":if(e)assignDrinksSupplier(e);break;
   case "drinks-package":if(e)drinkPackages(e);break;
   case "add-ccg-unit":$("ccg-entries")?.insertAdjacentHTML("beforeend",extraRow());break;
   case "add-register":registerEdit(id);break;
   case "remove-staff":{
    if(!allowed("plan:manage"))break;
    const person=byId(state.staffRecords,id);if(!person)break;
    const restore=person.active===false;
    if(!confirm((restore?"Restore ":"Deactivate ")+person.name+"? Existing allocations remain unchanged."))break;
    person.active=restore;
    store(restore?"Staff contact restored.":"Staff contact deactivated.",true,true);break;
   }
   case "edit-register":registerEdit(id,sub);break;
   case "po":if(e)po(e);break;
   case "unit-confirm":if(e&&allowed("unit:manage")&&e.po?.status==="Draft"){
     e.readyRevision=e.po.revision;e.readyStamp=e.inputStamp;E.markChange(e,false);
     store("PO revision confirmed for the Blue Zone Unit list.");}break;
   case "event-dispatch":{
    if(e){
   if(!allowed("unit:manage")){show("Blue Zone · "+eventLabel(e),`<p>${flag(e.dispatch)}</p><p>Unit dispatch is managed by the Operations Manager.</p>`);break;}
   const p=byId(state.plans,e.planId);
      show("Blue Zone · "+eventLabel(e),`<p>${flag(e.dispatch)}</p>${matrix([e],dispatchRows(p),false,true)}<div class="actions">${allowed("unit:manage")?printButton("Print this event","print-event",e.id):""}</div>`);
    }break;
   }
   case "prepare":{
    if(!allowed("unit:manage"))return;
    const rows=dispatchRows();
    for(const x of E.eventList(state,plan()))if(rows.some(r=>r.by[x.id])&&x.dispatch!=="Printed"){x.dispatch="Prepared";x.printFingerprint=x.dispatchFingerprint;}
    store(rows.length?"Unit sheets prepared. Inventory counts are optional; review only recorded shortages before loading.":"No ready items to prepare.");break;
   }
   case "printed":if(e&&allowed("unit:manage")){
    if(!["Prepared","Printed"].includes(e.dispatch)){say("Prepare this unit sheet first.");return;}
    e.dispatch="Printed";store("Event marked printed.");}break;
   case "report-reset-dates":reportFrom=reportTo="";render();break;
   case "report-catalogue":if(canReport()){reportOpened=false;reportGroup="";reportService="";render();}break;
   case "report-view":if(tab==="Report"&&selectReport(id)){reportOpened=true;render();}break;
   case "report-print":if(tab==="Report"&&selectReport(id)){if(!reportOpened){reportGroup="";reportService="";}printPlanning();}break;
   case "print-planning":printPlanning();break;
   case "print-stock-requirements":if(allowed("unit:manage"))printStockRequirements();break;
   case "print-shortages":printShortages();break;case "print-weekly-po":printWeeklyPO();break;
   case "print-matrix":print("matrix");break;case "print-all":print("all");break;case "print-event":if(e)print("event",e);break;
   case "open-venue-profiles":{const link=document.getElementById("open-venues");if(link&&!link.hidden)link.click();else say("Open Venue Profiles from the main navigation.");break;}
   case "stock-recommend":if(allowed("unit:manage"))suggestStock();break;
   case "allocate-stock":if(e)allocateStock(e);break;
   case "use-stock-match":if(e){const match=E.stockMatch(state,plan()).find(x=>x.event.id===e.id&&x.scope===sub);if(match)allocateStock(e,match.changes);}break;
   case "print-stock-po":if(e)printWeeklyPO(e);break;
   case "alcohol-stock":if(allowed("unit:manage"))alcoholStock();break;
   case "print-alcohol-stock":if(allowed("unit:manage"))printAlcoholStock();break;

  }
});
host.addEventListener("input",ev=>{const t=ev.target;if(t.dataset.matrixKey){if(formulaBaseRevision===null)formulaBaseRevision=revision;const key=t.dataset.matrixKey;if(t.value===matrixFormulaText(state.cclgRules?.[key]))formulaEdits.delete(key);else formulaEdits.set(key,t.value);try{parseMatrixFormula(t.value);t.setCustomValidity("");}catch(e){t.setCustomValidity(e.message);}if(!formulaEdits.size)formulaBaseRevision=null;compareFormula();}if(t.closest("#matrix-settings"))compareStaffMatrix();});
 host.addEventListener("change",ev=>{if(ev.target.closest("#matrix-settings"))compareStaffMatrix();});
host.addEventListener("change",ev=>{
  if(tab==="Plan"&&eventView==="folder"&&["event-folder-year","event-folder-month"].includes(ev.target.id)){
   if(ev.target.id==="event-folder-year")folderYear=ev.target.value;else folderMonth=ev.target.value;
   render();$(ev.target.id)?.focus();return;
  }
  if(["extraItem","extraTypeSku"].includes(ev.target?.name))syncExtraType(ev.target.closest(".unit-extra-row"),ev.target.name==="extraItem");
 const type=ev.target.dataset.matrixControl;if(!type)return;
 formulaScope[type]=["pax","tables"].includes(type)?Math.max(0,Math.min(10000,Number(ev.target.value)||0)):type==="optional"?ev.target.checked:ev.target.value;
 render();
});
host.addEventListener("submit",ev=>{
  const f=ev.target;
  if(!["matrix-settings","grid-settings"].includes(f.id))return;
  ev.preventDefault();if(busy)return;
  const data=new FormData(f);
  if(!allowed("plan:manage"))return;
  if(f.id==="matrix-settings"){void saveStaffMatrix(f);}
  else{state.gridDefaults={width:val(data,"width"),spacing:val(data,"spacing")};store("Planning grid defaults saved.");}
});
host.addEventListener("change",async ev=>{
  const t=ev.target;if(busy)return;
  if(t.dataset.member&&allowed("plan:manage")){
    busy=true;const current=state.selected;
    try{await api("/api/planning/access",{userId:t.dataset.member,role:t.value});load(await api(),current);render();say("Account access updated.");}
    catch(e){render();say(e.message);}finally{busy=false;}
  }
  else if(t.id==="po-slide-kind"){poSlideKind=t.value;render();}
  else if(t.id==="po-queue-kind"){poQueueKind=t.value;render();}
  else if(t.id==="po-queue-search"){poQueueSearch=t.value;render();}
  else if(t.id==="staffing-status-filter"&&["ready","planned","waiting","all"].includes(t.value)){staffingFilter=t.value;render();$("staffing-status-filter")?.focus();}
  else if(t.id==="staffing-search"){staffingSearch=t.value;render();}
  else if(t.id==="active-plan"&&byId(state.plans,t.value)){reportFrom=reportTo="";state.selected=t.value;stable.selected=t.value;month=plan().start.slice(0,7);year=month.slice(0,4);render();}
  else if(t.id==="ops-archive-venue"){archiveVenue=t.value;render();}
  else if(t.id==="ops-archive-kind"){if(t.value==="Drinks")cfg.onDrinksHistory?.();else{archiveKind=t.value;render();}}
  else if(t.id==="plan-venue-filter"){venueFilter=t.value;render();}
  else if(t.id==="plan-planner-filter"){plannerFilter=t.value;render();}
  else if(t.id==="report-kind"&&canReport()&&reportViews().some(([value])=>value===t.value)){reportKind=t.value;reportGroup="";render();}
  else if(t.id==="report-service"){reportService=t.value;reportGroup="";render();}
  else if(t.id==="report-group"){reportGroup=t.value;render();}
  else if(["report-from","report-to"].includes(t.id)){
   const current=reportData().active;
   if(!t.value)reportFrom=reportTo="";
   else if(t.id==="report-from"){reportFrom=t.value;reportTo=current.end<t.value?t.value:current.end;}
   else {reportTo=t.value;reportFrom=current.start>t.value?t.value:current.start;}
   render();
  }
  else if(t.id==="report-event-type"){reportEventType=t.value;reportGroup="";render();}
  else if(t.id==="report-status"){reportStatus=t.value;reportGroup="";render();}
  else if(t.id==="plan-mode"){reportFrom=reportTo="";PMode=t.value;if(tab==="Plan"){planningViewMode=PMode;localView.planningMode=PMode;try{localStorage.setItem(localKey,JSON.stringify(localView));}catch{}}if(PMode==="month"&&month.slice(0,4)!==year)month=year+month.slice(4);render();}
  else if(t.id==="active-month"&&/^\d{4}-\d{2}$/.test(t.value)){reportFrom=reportTo="";month=t.value;year=t.value.slice(0,4);render();}
  else if(t.id==="active-year"&&/^\d{4}$/.test(t.value)&&Number(t.value)>=2000&&Number(t.value)<=2100){reportFrom=reportTo="";year=t.value;render();}
  else if(t.id==="grid-width"||t.id==="grid-spacing"){
    localView={...localView,[t.id==="grid-width"?"width":"spacing"]:t.value};
    try{localStorage.setItem(localKey,JSON.stringify(localView));}catch{}
    const view=preferences();$("screen").dataset.gridWidth=view.width;$("screen").dataset.gridSpacing=view.spacing;
  }
  else if(t.id==="show-calc"){showCalc=t.checked;render();}
  else if(t.id==="browse-days"){browse=t.checked;render();}
  else if(t.id==="attention"){attention=t.checked;render();}
  else if(t.dataset.stock&&allowed("unit:manage")){
    const p=plan(),stock=state.stock[p.id]||={};
    if(t.value==="")delete stock[t.dataset.stock];else stock[t.dataset.stock]=E.quantity(t.value);
    const affected=E.weeklyAllocation(state,p,{readyOnly:true}).find(r=>r.item.id===t.dataset.stock);
    if(affected)for(const e of E.eventList(state,p))if(affected.by[e.id])E.markChange(e,false);
    const alcoholOpen=$("drawer").open&&$("drawer-title").textContent.startsWith("Alcohol inventory");
    store("Warehouse count updated.",!alcoholOpen).then(ok=>{if(ok&&alcoholOpen)alcoholStock();});
  }
});
await renderSelected();
if(["CCLG","Linen","Furniture","Ice","Order history"].includes(tab))await loadStandalone();
if(!embedded&&href.searchParams.get("returned")==="generated")say("Supplier documents generated. Order sent is still recorded separately.");
if(!embedded&&href.searchParams.get("returned")==="saved")say("Purchase order saved. Planning statuses refreshed.");
return {
 dispose(){lifecycle.abort();changes?.close();close();},
 startOrder(kind){if(cfg.createCCLG)openStandalone(null,kind);},
 startEvent(){if(tab==="Plan"&&rights.add)editEvent();},
 async selectEvent(id){close();await refreshPlanning();const e=event(id);if(!e){say("Event is no longer accessible.");return;}if(byId(state.plans,e.planId)){state.selected=e.planId;PMode="week";month=e.date.slice(0,7);year=month.slice(0,4);if(eventView==="folder"){folderSearch="";folderYear=e.date.slice(0,4);folderMonth=e.date.slice(5,7);chooseFolder(e);}render();}if(eventView!=="folder")eventDetails(e);},
 async openEventAction(id,task){
  close();await refreshPlanning();const e=event(id);if(!e)throw Error("Event is no longer accessible.");

  if(tab==="Plan"&&eventView==="folder"){
   folderSearch="";folderYear=e.date.slice(0,4);folderMonth=e.date.slice(5,7);
   chooseFolder(e);render();
  }
  if(task==="staffing"&&rights.staffView!==false){staffCalcPanel(e);return;}
  if(task==="drinks-po"&&(role==="OPM"||editOwn(e))&&cfg.plannerPO){po(e);return;}
  const kinds={cclg:"CCLG",linen:"Linen",furniture:"Furniture",ice:"Ice"};
  if(Object.hasOwn(kinds,task)&&canEditEvent(e)&&canCCLG(e)){openEventOrder(e,kinds[task]);return;}
  if(task==="edit-event"&&canEditEvent(e)){editEvent(e);return;}
  if(task==="upload-event"&&canEditEvent(e)){eventSheetPanel(e);return;}
  if(task==="move-event"&&allowed("plan:manage")){move(e);return;}
  if(task==="remove-event"&&rights.delete&&canEditEvent(e)){
   await reviewEventRemoval(e);return;
  }
  throw Error("This event action is not permitted for your account.");
 },
 async show(section){
  if(!allowed("unit:manage"))throw Error("Your role cannot open Planning administration.");
  close();tab=adminPanels[section]||"Staff";await refreshPlanning();await renderSelected();
 },
 async openTab(next,selectedPlan){
  const allowedTabs=["Plan","Staffing","Report","Build","CCLG","Linen","Furniture","Ice","Order history","Stock","Dispatch","Admin","Venues","Staff","Suppliers","Users","Matrix","Grid"];
  if(!allowedTabs.includes(next))throw Error("Unknown Planning view.");
  if(next==="Report"&&!canReport())throw Error("Your account does not have Reports access.");
  if(next==="Staffing"&&rights.staffView!==true)throw Error("Your account does not have Staffing access.");
  if(next==="Build"&&!cfg.plannerPO)throw Error("Your account does not have Purchase Orders access.");
  if(!["Plan","Report","Staffing"].includes(next)&&!(next==="Build"&&cfg.plannerPO)&&!(["CCLG","Linen","Furniture","Ice","Order history"].includes(next)&&allowCCLGTab())&&!allowed("unit:manage"))throw Error("Your role cannot open this Planning view.");
  close();if($("drawer").open)return;if(next==="Build")poQueueKind="all";else if(["CCLG","Linen","Furniture","Ice"].includes(next))poQueueKind=next;if(next==="Staffing"&&PMode==="year")PMode="month";if(next==="Order history"&&cfg.historyKind)archiveKind=cfg.historyKind();tab=next;if(!await refreshPlanning(selectedPlan||state.selected,true))return;if(["CCLG","Linen","Furniture","Ice","Order history"].includes(next))await loadStandalone();say();
 },
 async refresh(selectedPlan,returned){
  close();await refreshPlanning(selectedPlan||state.selected);
  if(returned==="saved")say("Purchase order saved. Planning statuses refreshed.");
  else if(returned==="generated")say("Supplier documents generated. Order sent is still recorded separately.");
 }
};
}
if(location.pathname.endsWith("/planning.html"))mountPlanning();


