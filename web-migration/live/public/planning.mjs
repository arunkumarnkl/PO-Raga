import "./planning-engine.mjs";
import "./planning-method.mjs";
import "./planning-import.mjs";
import {items as cclgItems,rules as cclgRules,ruleSessions,ruleCourses,cclgRuleKey,cclgQuantity,explainCCLGRule,cleanCCLGRules,isCCLGCoveredFacility,isDryHire} from "./cclg-engine.mjs";
import {REPORT_VIEWS,SUPPLIER_SERVICES,groupPlanningEvents} from "./planning-report.mjs";
import {catalogue as drinksCatalogue,softPackageModes,softOptions,tierFor,selectionGroups,normalisePackageEntry,selectionProgress,softEntitlementFor,packageProductSuggestions,tableDrinkCategories} from "./drinks-package-rules.mjs";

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
const lookup = list => list.map(x => [x.id,x.name]);
let state, role, rights, revision, csrf, stable, busy=false, tab = cfg.initialTab||"Plan", attention = false, browse = false;
const href=new URL(location.href);
const adminPanels={venues:"Venues",staffing:"Staff",vendors:"Suppliers",users:"Users",staffmatrix:"Matrix",cclgformulas:"CCLG formulas",grid:"Grid"};
const localKey="raga-planning-view";
let localView={};try{localView=JSON.parse(localStorage.getItem(localKey)||"{}");}catch{}
let venueFilters={},standaloneOrders=null,standaloneError="",archiveKind="CCLG",archiveVenue="";
let packageSection="soft",packageEventId="",packageSession="Dinner",softPreviewBase="",alcoholPreviewTier=null;

let packageInvites=[],invitesFor="",inviteBusy=false,inviteError="",latestShareLink="";
async function loadPackageInvites(){
 if(!packageEventId||inviteBusy)return;
 const id=packageEventId;inviteBusy=true;inviteError="";
 try{
  const j=await api("/api/planning/package-invite?eventId="+encodeURIComponent(id),undefined,"GET");
  if(packageEventId===id){packageInvites=j.invitations||[];invitesFor=id;}
 }catch(e){if(packageEventId===id){inviteError=e.message;invitesFor=id;}}
 finally{inviteBusy=false;if(tab==="Packages"&&packageEventId===id)render();}
}
async function createPackageInvite(){
 const e=event(packageEventId);
 if(!e||!canEditEvent(e))return;
 form("Send drinks package for selection",
  fields(field("recipient","Client email address","","email",'required maxlength="180"')+
   select("delivery","Delivery",[["email","Send through configured Gmail"],["link","Generate shareable link only"]],"email"))+
  '<p class="muted">The client can submit selections for planner review. Link expiry follows the event finish time. Existing active links must be revoked before issuing a replacement.</p>',
  async f=>{
   const j=await api("/api/planning/package-invite",{eventId:e.id,recipient:val(f,"recipient"),sendEmail:val(f,"delivery")==="email"},"POST");
   latestShareLink=j.link;invitesFor="";
   show(j.emailed?"Invitation email sent":"Private link generated",
    '<p>'+html(j.emailed?"Gmail accepted the client invitation.":j.sendError||"Copy and send this link to the intended client.")+'</p>'+
    '<textarea readonly rows="3" style="width:100%">'+html(j.link)+'</textarea>'+
    '<div class="actions">'+button("Copy selection link","copy-package-link")+'</div>');
   loadPackageInvites();
  },{save:"Generate invitation"});
}
function reviewPackageInvite(id){
 const e=event(packageEventId),invite=packageInvites.find(x=>x.id===id);
 if(!e||!invite||invite.status!=="pending_review"||!canEditEvent(e))return;
 const rows=Object.entries(invite.proposed||{}).map(([session,selected])=>{
  const current=e.drinkPackages?.[session]||{};
  const format=value=>Object.entries(value.selected||{}).map(([cat,items])=>cat+": "+items.join(", "))
   .concat((value.cocktails||[]).map(x=>"Cocktail: "+x),(value.mocktails||[]).map(x=>"Mocktail: "+x)).join("; ")||"None";
  return '<tr><td>'+html(session)+'</td><td>'+html(format(current))+'</td><td>'+html(format(selected))+'</td></tr>';
 }).join("");
 form("Client drinks approval · "+eventLabel(e),
  '<p>Client: '+html(invite.recipient_email)+' · Proposal #'+html(invite.proposal_version)+'</p>'+
  '<div style="overflow-x:auto"><table><thead><tr><th>Session</th><th>Existing</th><th>Requested</th></tr></thead><tbody>'+rows+'</tbody></table></div>'+
  fields(select("decision","Review decision",[["approve","Approve and sync to Event Sheet / PO review"],["reject","Reject / request revision"]],"approve")+
   field("note","Review note","","text",'maxlength="600"')),
  async f=>{
   const decision=val(f,"decision");
   const j=await api("/api/planning/package-invite",{eventId:e.id,inviteId:id,proposalVersion:invite.proposal_version,
    revision,action:decision,note:val(f,"note")},"PATCH");
   const selected=state.selected;load(await api(),selected);invitesFor="";close();render();loadPackageInvites();
   say(j.status==="approved"?"Selections approved for the Event Sheet. Open the linked Drinks PO to review the recalculation.":"Client selections returned for revision.");
  },{save:"Record decision"});
}
function revokePackageInvite(id){
 const e=event(packageEventId);
 if(!e||!canEditEvent(e)||!window.confirm("Revoke this private link? The client will need a new invitation."))return;
 api("/api/planning/package-invite",{eventId:e.id,inviteId:id},"DELETE").then(()=>{
  invitesFor="";latestShareLink="";loadPackageInvites();say("Client link revoked.");
 }).catch(error=>say(error.message));
}

let specialEventId="",specialStatus="All";
let packageProducts=[],packageProductsLoaded=false,packageProductsLoading=false,packageProductsError="";
async function loadPackageProducts(){
 if(packageProductsLoading)return;
 packageProductsLoading=true;packageProductsError="";
 try{const result=await api("/api/planning/drink-products");packageProducts=result.products||[];packageProductsLoaded=true;}
 catch(e){packageProductsError=e.message;packageProductsLoaded=true;}
 finally{packageProductsLoading=false;if(tab==="Packages")render();}
}
function packageProductOptions(group,label,chosen=""){
 const candidates=packageProductSuggestions(label,group,packageProducts);
 const items=[...candidates.candidates];
 if(chosen&&!items.some(p=>p.id===chosen)){
  const previous=packageProducts.find(p=>p.id===chosen);
  if(previous)items.unshift(previous);
 }
 return {match:candidates,options:'<option value="">Not mapped</option>'+items.map(p=>'<option value="'+html(p.id)+'"'+(String(chosen||candidates.productId)===String(p.id)?' selected':'')+'>'+html(p.name)+' · #'+html(p.id)+'</option>').join("")};
}
function tableDrinkEditorRow(row={},index=0){
 const sessionChoices=packageSession==="Breakfast + Lunch"?["Breakfast","Lunch"]:[packageSession];
 const id=row.id||uid("tad-"),product=packageProducts.find(p=>p.id===row.productId);
 const categories=tableDrinkCategories;
 const productList=packageProducts.filter(p=>categories.includes(p.category));
 return '<div class="package-table-row" data-table-drink-row>'+
  '<input type="hidden" name="tableRowId" value="'+html(id)+'">'+
  select("tableSession","Meal",sessionChoices.map(x=>[x,x]),row.session||sessionChoices[0])+
  select("tableProductId","Product ID (match Products)",[["","Unmapped — needs review"],...productList.map(p=>[p.id,p.name+" · #"+p.id+" · "+p.category])],row.productId||"")+
  select("tableCategory","Category",categories.map(c=>[c,c]),product?.category||row.category||"Soft Drinks")+
  field("tableName","Drink name",product?.name||row.name||"","text",'maxlength="120" placeholder="Drink choice"')+
  select("tableUnit","Per-table unit",[["bottle","Bottle"],["can","Can"],["jug","Jug (manual review)"],["unit","Other (manual review)"]],row.unit||"bottle")+
  field("tablePerTable","Qty / table",row.quantityPerTable||1,"number",'min="1" max="1000" step="1" required')+
  field("tableCount","Tables (optional)",row.tableCount??"","number",'min="1" max="5000" step="1"')+
  field("tableReplenishment","Replenishment",row.replenishment??(row.unit==="can"?0:2),"number",'min="0" max="1000" step="1" required')+
  field("tableHall","Hall",row.hall||"","text",'maxlength="65"')+
  field("tableNote","Operational note (required)",row.note||"","text",'maxlength="240" required placeholder="Where and when to place; instructions"')+
  button("Remove","remove-table-drink",id)+"</div>";
}

const labels={OPM:"Operations Manager",GM:"Director",Planner:"Planner",Finance:"Finance"};
async function api(path="/api/planning",input,method="POST"){
  const r=await fetch(path,{credentials:"same-origin",headers:input?{"Content-Type":"application/json","X-CSRF-Token":csrf}:{},...(input?{method,body:JSON.stringify(input)}:{})});
  const j=await r.json();
  if(!r.ok)throw Error(j.message||({REVISION_CONFLICT:"This PO has changed. Reload the Planning Sheet and try again.",APPLY_LATEST_PLANNING_DETAILS_FIRST:"Open the PO and apply the latest planning details before allocating.",MAILBOX_CONNECTION_REQUIRED:"Connect Gmail in Email Configuration before sending.",GMAIL_RECONNECT_REQUIRED:"Reconnect Gmail in Email Configuration before sending.",PO_ALREADY_SUBMITTED_OR_PENDING:"This email was already submitted or is pending. Check Gmail Sent.",LOGIN_REQUIRED:"Sign in to the PO workspace to open planning.",ROLE_FORBIDDEN:"Your account does not have access to this action.",PASSWORD_CHANGE_REQUIRED:"Update your password in the PO workspace first.",PLANNING_REVISION_CONFLICT:"Someone else saved a change to the planning sheet. The latest sheet has been reloaded. Please review it and try again."})[j.error]||j.error||"Unable to connect to planning.");
  return j;
}
function load(j,selected) {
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
  if(workspaceMode&&(cfg.initialTab==="Report"||["CCLG","Linen","Furniture","Ice","Order history"].includes(cfg.initialTab)&&cfg.standaloneCCLG))tab=cfg.initialTab;
  if(!embedded)api("/api/po/workspace-settings").then(settings=>{document.documentElement.dataset.poTheme=["plum","sage","gold"].includes(settings.theme)?settings.theme:"plum";}).catch(()=>{});
}
catch(e){
  $("role-label").textContent="Planning not available";
  $("screen").innerHTML='<p class="notice warning">'+html(e.message)+'</p><p><a href="/?workspace=planning'+(href.searchParams.get("plan")?"&amp;plan="+encodeURIComponent(href.searchParams.get("plan")):"")+'">Open PO workspace</a></p>' ;return;
}
$("role-label").textContent=labels[role];
let refreshNeeded=false, refreshing=false;
const lifecycle=new AbortController();
const changes=typeof BroadcastChannel==="function"?new BroadcastChannel("ragasaan-workspace-updates"):null;
async function refreshPlanning(selectedPlan=state.selected){
  const workspaceHidden=workspaceMode&&host.host?.closest("[hidden]");
  if(lifecycle.signal.aborted)return;
  if(document.hidden||workspaceHidden||busy||refreshing||$("drawer").open){refreshNeeded=true;return;}
  refreshNeeded=false;refreshing=true;
  const requested=revision;
  try{
    const data=await api();
    if(lifecycle.signal.aborted)return;
    if(busy||$("drawer").open||revision!==requested){refreshNeeded=true;return;}
    load(data,selectedPlan||state.selected);await renderSelected();
  }catch{}finally{refreshing=false;}
}
changes?.addEventListener("message",()=>refreshPlanning());
window.addEventListener("pageshow",e=>{if(e.persisted)refreshPlanning();},{signal:lifecycle.signal});
document.addEventListener("visibilitychange",()=>{if(!document.hidden)refreshPlanning();},{signal:lifecycle.signal});
$("drawer").addEventListener("close",()=>{if(refreshNeeded)refreshPlanning();});
let PMode="week",month=(state.plans.find(x=>x.id===state.selected)||state.plans[0]).start.slice(0,7),year=month.slice(0,4),showCalc=true,planDetailView="overview";
const hour=x=>new Intl.NumberFormat("en-GB",{maximumFractionDigits:2}).format(x);
const allowed = action => E.can(role,action)&&(action!=="plan:edit"||rights.edit!==false);
const editOwn=e=>role==="Planner"&&e?.canEdit===true;
const canEditEvent=e=>allowed("plan:edit")||editOwn(e);
const canCCLG=e=>role==="OPM"&&cfg.editCCLG!==false||(cfg.editCCLG&&editOwn(e));
const allowCCLGTab=()=>role==="OPM"||cfg.standaloneCCLG===true;
const plan = () => byId(state.plans,state.selected) || state.plans[0];
const event = id => byId(state.events,id);
const item = id => byId(E.itemList(state),id);
const nameOf = (list,id) => byId(list,id)?.name || "—";
const workflowOptions=(group,current)=>E.availableStatuses(state.workflow,group,current).map(r=>[r.id,r.label]);
function workflowFlag(group,status,op="",id=""){
 const [key,...suffix]=status.split(" · ");
 const row=E.workflowRows(state.workflow,group).find(r=>r.id===key);
 if(!row)return flag(status,op,id);
 const label=[row.label,...suffix].join(" · "),color=suffix.includes("Overdue")?"red":row.color;
 return op?button(label,op,id,"badge button "+color):`<span class="badge ${html(color)}">${html(label)}</span>`;
}
const flag = (label, op = "", e = "") => op
  ? button(label,op,e,"badge button " + E.taskTone(label))
  : `<span class="badge ${E.taskTone(label)}">${html(label)}</span>`;
const eventLabel = e => `${E.venueFor(state,e)?.name || "Venue not set"} · Event ${e.no}`;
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
  const n = $("notice"); n.textContent = message; n.hidden = !message;
}
function close() { if ($("drawer").open) $("drawer").close(); }
async function store(message = "", finish = true) {
  if(busy)return false;
  busy=true;document.body.setAttribute("aria-busy","true");
  const selected=state.selected;
  const clean={plans:state.plans,events:state.events.map(({po,inputStamp,dispatchFingerprint,packageLabel,reportDrinkRoutes,...ev})=>ev),stock:state.stock,fields:state.fields,venueProfiles:state.venueProfiles,staffRecords:state.staffRecords,teams:state.teams,suppliers:state.supplierProfiles,staffMatrix:state.staffMatrix,cclgRules:state.cclgRules,gridDefaults:state.gridDefaults,temporaryVenues:state.venues.filter(v=>v.temporary),workflow:state.workflow,warehouseMatches:state.warehouseMatches};
  try{
    if(role==="Planner"){
     const changed=clean.events.filter(e=>{
      const old=stable.events.find(x=>x.id===e.id);
      if(!old)return true;
      const {po,inputStamp,dispatchFingerprint,packageLabel,reportDrinkRoutes,...data}=old;
      return JSON.stringify(e)!==JSON.stringify(data);
     });
     const removed=stable.events.filter(e=>!clean.events.some(x=>x.id===e.id));
     const previous=stable.events.find(e=>e.id===changed[0]?.id);
    const candidateVenue=state.temporaryVenues?.find(v=>v.id===changed[0]?.venueId);
    const newVenue=candidateVenue&&!stable.temporaryVenues?.some(v=>v.id===candidateVenue.id)?
      {id:candidateVenue.id,name:candidateVenue.name,location:candidateVenue.location||""}:undefined;
     if(!changed.length&&removed.length===1&&rights.delete)load(await api("/api/planning/event/"+encodeURIComponent(removed[0].id),{revision},"DELETE"),selected);
     else if(changed.length===1&&!removed.length&&!previous&&rights.add)load(await api("/api/planning/event",{revision,event:changed[0],newVenue}),selected);
     else{
      if(changed.length!==1||removed.length||!editOwn(event(changed[0].id)))throw Error("Save one event assigned to you at a time.");
      load(await api("/api/planning/event/"+encodeURIComponent(changed[0].id),{revision,event:changed[0],newVenue},"PATCH"),selected);
     }
    }else load(await api("/api/planning",{revision,state:clean}),selected);
    if(finish)close();await renderSelected();say(message);changes?.postMessage("planning-updated");return true;
  }catch(e){
    state=E.clone(stable);
    if(e.message.startsWith("Someone else")){try{load(await api(),selected);}catch{}close();}
    render();failure(e.message);return false;
  }finally{busy=false;document.body.removeAttribute("aria-busy");if(refreshNeeded&&!$("drawer").open)refreshPlanning();}
}
function show(title, content) {
  $("drawer-title").textContent = title;
  $("drawer").classList.toggle("staff-planner-wide",title.startsWith("Staffing Planner"));
  $("drawer-content").innerHTML = content;
  if (!$("drawer").open) $("drawer").showModal();
}
function failure(message) {
  const area = $("form-error");
  if (area) { area.textContent = message; area.hidden = false; } else say(message);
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
function profileHTML(venue) {
  const p=E.facilityProfile(venue,state.fields),parent=p.facilities.find(x=>x.name==="CCLG");
  // The parent CCLG status already describes all standard tableware,
  // service accessories and furniture; don't repeat identical statuses.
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
function sessionRow(s={name:"",pax:"",hall:"",pack:"No drinks"}) {
  return `<div class="panel entry"><div class="field-grid">${field("sessionName","Session",s.name,"text",'list="session-options" placeholder="e.g. Dinner" maxlength="36"')}
  ${field("sessionPax","Guests (optional)",s.pax,"number",'min="0" max="100000" step="1"')}${field("sessionHall","Hall override",s.hall,"text",'list="hall-options" maxlength="65"')}
  ${""}</div>${button("Remove session","remove-entry","","quiet danger")}</div>`;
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
const menuStudioOrigin="https://menustudio.arunkumarnkl.workers.dev";
function sendEventToMenuStudio(e){
 const venue=E.venueFor(state,e);
 if(!venue?.name||!e.date)return say("Set the event date and venue first.");
 const target=window.open(menuStudioOrigin+"/#planning-handoff","_blank");
 if(!target)return say("Allow the Menu Studio pop-up, then try again.");
 const controller=new AbortController();
 const timer=setTimeout(()=>controller.abort(),10*60*1000);
 lifecycle.signal.addEventListener("abort",()=>controller.abort(),{once:true});
 controller.signal.addEventListener("abort",()=>clearTimeout(timer),{once:true});
 window.addEventListener("message",ev=>{
  if(ev.origin!==menuStudioOrigin||ev.source!==target||ev.data?.type!=="ragasaan:menu-ready")return;
  target.postMessage({type:"ragasaan:planning-event",eventId:e.id,date:e.date,venue:venue.name,venueLocation:venue.location||"",title:e.title||"",brideName:e.brideName||"",groomName:e.groomName||"",reference:e.no||"",plannerId:e.plannerId||"",hall:e.hall||"",arrivalTime:e.arrivalTime||"",sessions:(e.sessions||[]).map(s=>({name:s.name,pax:s.pax,hall:s.hall,service:s.pack})),drinkPackages:e.drinkPackages||null,cclgRequirement:e.bookings?.CCG?.status||""},menuStudioOrigin);
  controller.abort();
 },{signal:controller.signal});
}
function eventDetails(e) {
  const venue=E.venueFor(state,e);
  show(eventLabel(e),`${e.cclg?.routingUpdates?.length?'<p class="notice warning">CCLG routing changed. Notify Operations to reprint or review supplier updates.</p>'+(allowed("plan:edit")?button("Review supplier updates","email-cclg",e.id):""):""}<p>${html(dateText(e.date,true))} · ${html(e.title||"")}</p><p><strong>Planner</strong> ${html(nameOf(state.people,e.plannerId))}<br><strong>Contact on the day</strong> ${html(contact(e))}</p>
  <h3>Sessions</h3>${table(["Session","Guests","Hall"],e.sessions.map(s=>`<tr>${td(html(s.name))}${td(s.pax)}${td(html(s.hall||e.hall||"—"))}</tr>`).join("")||empty("No sessions added.",3))}${profileHTML(venue)}
  <h3>Unit extras</h3>${e.extras.map(x=>`<p>${html(item(x.itemId)?.name)}${x.variant?" · "+html(x.variant):""} · ${x.qty}${x.hall?" · "+html(x.hall):""}</p>`).join("")||"<p>No extras.</p>"}
  <h3>Linked purchase orders</h3><p class="muted">Open an order to load this event’s saved venue, date, planner/contact, halls, sessions, packages and applicable calculation defaults. Saved orders retain their revisions and require review before changes are issued.</p><div class="actions">${button("Open Menu Studio","menu-studio",e.id)}${button("Drinks Packages","event-packages",e.id)}${button("Special Requests","event-special",e.id)}${canEditEvent(e)?button("Edit event","edit-event",e.id,"primary")+button("Upload / Merge Event Sheet","event-sheet",e.id)+(canCCLG(e)?button("Build CCLG PO","cclg",e.id)+button("Linen PO","match-cclg",e.id+"|Linen")+button("Furniture PO","match-cclg",e.id+"|Furniture")+button("Ice PO","match-cclg",e.id+"|Ice"):""):""}${allowed("po:view")||editOwn(e)&&cfg.plannerPO?button(e.po?"Open Drinks PO":"Build Drinks PO","po",e.id):""}${allowed("plan:manage")?button("Move to another plan","move",e.id):""}${rights.delete&&canEditEvent(e)?button("Remove event","remove",e.id,"danger"):""}</div>`);
}
function eventEntryPanel(){
 if(rights.add===false&&!allowed("plan:edit"))return;
 inlineEventPanel("Add / Import Event",'<p>Enter a new event inline, or import a Word Event Sheet. Imported fields always require review.</p>'+
 '<div class="event-entry-choice">'+
 (rights.add?button("Add event manually","add-event","","primary"):"")+
 (allowed("plan:edit")||rights.add?button("Upload Word event sheet","event-sheet"):"")+
 '</div>');
}
function inlineEventPanel(title,content){
 close();
 let panel=$("inline-event-editor");
 if(!panel){panel=document.createElement("section");panel.id="inline-event-editor";panel.className="inline-event-editor";$("screen").before(panel);}
 panel.innerHTML='<div class="inline-event-head"><h2>'+html(title)+'</h2>'+button("Close","close-inline-event")+'</div>'+content;
 panel.scrollIntoView({block:"nearest",behavior:"smooth"});
 return panel;
}
function inlineEventForm(title,body,onSubmit){
 const panel=inlineEventPanel(title,'<form id="active-form" class="inline-event-form">'+body+
   '<p id="form-error" class="notice warning" role="alert" hidden></p><div class="actions"><button class="primary" type="submit">Save event</button>'+button("Cancel","close-inline-event")+'</div></form>');
 panel.querySelector("#active-form").addEventListener("submit",ev=>{
  ev.preventDefault();if(busy)return;
  const f=new FormData(ev.currentTarget);
  try{Promise.resolve(onSubmit(f)).catch(err=>{const el=$("form-error");if(el){el.textContent=err.message;el.hidden=false;}});}
  catch(err){const el=$("form-error");if(el){el.textContent=err.message;el.hidden=false;}}
 });
}
function editEvent(existing) {
  if(existing ? !canEditEvent(existing) : rights.add===false) return;
  const x=existing || E.blankEvent(uid("event-"),plan().id,PMode==="month"?month+"-01":plan().start,state.workflow);
  if(!existing&&role==="Planner"&&cfg.plannerContactId)x.plannerId=cfg.plannerContactId;
  const people=[["","Not set"],...lookup(state.people)];
  const chosenVenue=E.venueFor(state,x);
  const savedSessions=x.sessions.length?x.sessions:[{name:"Breakfast",pax:""},{name:"Lunch",pax:""},{name:"Reception",pax:""},{name:"Dinner",pax:""}];
  const packageChoices=[["","Not specified"],["No drinks","No drinks"],["Soft Drink Package","Soft drinks"],["Table Drink Package","Table drinks"]];
  const previous=x.drinkPackages||{};
  const packageGroup=(key,label)=>select(key,label,packageChoices,previous[key==="packageMorning"?"Breakfast + Lunch":key==="packageReception"?"Reception":"Dinner"]?.base||"");
  const venueSuggestions=state.venues.map(v=>'<option value="'+html(v.name)+'" label="'+html(v.location||v.hire||"Saved venue")+'"></option>').join("");
  const body='<div class="inline-event-grid">'+fields(
    (existing?"":select("event-plan","Planning period",[...(allowed("plan:manage")?[["auto","Automatically by date"]]:[]),...state.plans.map(p=>[p.id,range(p)])],allowed("plan:manage")?"auto":x.planId))+
    field("no","Event number (optional)",x.manualNo?x.no:"","text",'maxlength="48"')+
    field("date","Event date",x.date,"date","required")+
    field("venueName","Venue name (select or type)",chosenVenue?.name||"","text",'list="venue-name-options" maxlength="150" required')+
    field("venueLocation","Location / address (new venue)",chosenVenue?.location||chosenVenue?.address||"","text",'maxlength="200"')+
    select("planner","Planner / contact on the day",people,x.plannerId,role==="Planner"?"disabled":"")+
    field("arrivalTime","Arrival time (optional)",x.arrivalTime||"","time")+
    field("hall","Hall / function room",x.hall||"","text",'list="hall-options" maxlength="65"')
  )+'</div><datalist id="venue-name-options">'+venueSuggestions+'</datalist><datalist id="hall-options"></datalist>'+
  '<h3>Meal guest numbers <small>Optional; Reception follows Dinner unless edited</small></h3>'+
  '<div id="session-entries" class="inline-meal-grid">'+savedSessions.map(sessionRow).join("")+'</div>'+button("+ Add other session","add-session")+
  '<details class="inline-event-options"><summary>Drinks packages &amp; CCLG requirement (optional)</summary><div class="inline-event-grid">'+
  fields(packageGroup("packageMorning","Breakfast + Lunch drinks")+
   packageGroup("packageReception","Reception drinks")+
   packageGroup("packageDinner","Dinner drinks")+
   select("cclgRequirement","CCLG required?",[["","Not specified"],["To assign","Yes · arrange CCLG"],["Not required","No"],["Check availability","Check venue availability"]],x.bookings?.CCG?.userSet?x.bookings.CCG.status:"")+
   '<label class="inline-check"><input name="alcoholReception" type="checkbox" '+(previous.Reception?.alcohol?"checked":"")+'> Reception alcohol package</label>'+
   '<label class="inline-check"><input name="alcoholDinner" type="checkbox" '+(previous.Dinner?.alcohol?"checked":"")+'> Dinner alcohol package</label>')+
  '</div></details>';
  inlineEventForm(existing?"Edit Event · "+eventLabel(x):"Add Event",body,async f=>{
    const no=val(f,"no"),date=val(f,"date"),rawVenue=val(f,"venueName"),location=val(f,"venueLocation");
    if(!E.parseDay(date)||!rawVenue)throw Error("Enter an event date and venue.");
    if(no&&state.events.some(e=>e.id!==x.id&&e.date===date&&e.manualNo&&e.no.toLowerCase()===no.toLowerCase()))throw Error("That event number already exists on this date.");
    const candidates=state.venues.filter(v=>M.norm(v.name)===M.norm(rawVenue));
    let venue=candidates.find(v=>M.norm(v.location||v.address||"")===M.norm(location))||(!location&&candidates.length===1?candidates[0]:null);
    if(!venue&&candidates.length){
      if(!location)throw Error("This venue name is already used. Enter a distinct location or select the existing venue.");
      if(!window.confirm("A venue with this name already exists. Create a separate one for "+location+"?"))return;
    }
    if(!venue){
      venue={id:uid("temp-"),name:rawVenue,location,halls:[],hire:"",temporary:true,facilities:{}};
      state.temporaryVenues=[...(state.temporaryVenues||[]),venue];
      state.venues=[...state.venues,venue];
    }
    const read=(key,i)=>String(f.getAll(key)[i]??"").trim();
    const sessions=[];
    const names=f.getAll("sessionName"),values=f.getAll("sessionPax");
    for(let i=0;i<names.length;i++){
      const name=String(names[i]||"").trim(),pax=String(values[i]||"").trim();
      if(!pax)continue;
      if(!name)throw Error("Choose a session for each guest count.");
      if(!/^\d+$/.test(pax)||Number(pax)>100000)throw Error("Check the guest count for "+name+".");
      sessions.push({name:["Breakfast","Lunch","Reception","Dinner","Hi Tea","Late Night Snack"].find(n=>M.norm(n)===M.norm(name))||name,pax:Number(pax),hall:read("sessionHall",i),pack:x.sessions.find(row=>M.norm(row.name)===M.norm(name))?.pack||"No drinks"});
    }
    if(new Set(sessions.map(a=>M.norm(a.name))).size!==sessions.length)throw Error("The same meal session cannot be entered twice.");
    const packs={...previous};
    for(const [input,key] of [["packageMorning","Breakfast + Lunch"],["packageReception","Reception"],["packageDinner","Dinner"]]){
      const base=val(f,input);
      if(base)packs[key]={...(previous[key]||{}),base,alcohol:key==="Reception"?f.has("alcoholReception"):key==="Dinner"?f.has("alcoholDinner"):false};
      else if(key!=="Breakfast + Lunch"&&f.has("alcohol"+key))packs[key]={...(previous[key]||{}),base:"No drinks",alcohol:true};
      else if(previous[key])packs[key]={...previous[key],base:"No drinks",alcohol:false};
    }
    const plannerId=role==="Planner"?x.plannerId:val(f,"planner");
    const planner=byId(state.people,plannerId);
    const cclg=val(f,"cclgRequirement");
    const bookings={...x.bookings};
    if(cclg)bookings.CCG={...bookings.CCG,status:cclg,userSet:true};
    const before=JSON.stringify([x.date,x.venueId,x.sessions,x.plannerId,x.drinkPackages,x.bookings?.CCG?.status]);
    Object.assign(x,{no:no||x.no,manualNo:!!no,date,venueId:venue.id,plannerId,dayContactId:plannerId,
      dayName:planner?.name||"",dayPhone:planner?.phone||"",arrivalTime:val(f,"arrivalTime"),
      hall:val(f,"hall"),sessions,bookings,drinkPackages:Object.keys(packs).length?packs:null});
    if(!existing){
      const choice=val(f,"event-plan");
      x.planId=choice==="auto"&&allowed("plan:manage")?E.datePlan(state,date,[...state.events.map(y=>y.date),date],uid).id:choice;
      state.events.push(x);
    }else if(before!==JSON.stringify([x.date,x.venueId,x.sessions,x.plannerId,x.drinkPackages,x.bookings?.CCG?.status]))E.markChange(x,true);
    if(role!=="Planner")M.autoNumbers(state);
    const saved=await store("Event saved.");
    if(saved)$("inline-event-editor")?.remove();
  });
  const current=$("active-form");
  const updateVenue=()=>{
    const text=current.elements.venueName.value;
    const venue=state.venues.find(v=>M.norm(v.name)===M.norm(text));
    $("hall-options").innerHTML=(venue?.halls||[]).map(h=>'<option value="'+html(h)+'"></option>').join("");
    current.elements.venueLocation.value=venue?.location||venue?.address||"";
  };
  current.elements.venueName.addEventListener("change",updateVenue);
  const dinner=()=>[...current.querySelectorAll('[name="sessionName"]')].find(x=>M.norm(x.value)==="dinner")?.closest(".entry");
  const reception=()=>[...current.querySelectorAll('[name="sessionName"]')].find(x=>M.norm(x.value)==="reception")?.closest(".entry");
  const dinnerPax=dinner()?.querySelector('[name="sessionPax"]'),receptionPax=reception()?.querySelector('[name="sessionPax"]');
  if(dinnerPax&&receptionPax){
    if(receptionPax.value&&receptionPax.value!==dinnerPax.value)receptionPax.dataset.manual="true";
    receptionPax.addEventListener("input",()=>{receptionPax.dataset.manual="true";});
    dinnerPax.addEventListener("input",()=>{if(receptionPax.dataset.manual!=="true")receptionPax.value=dinnerPax.value;});
  }
  updateVenue();
}
function move(e) {
  if(!allowed("plan:manage"))return;
  if(state.plans.length<2){say("Create another plan before moving an event.");return;}
  form("Move "+eventLabel(e),fields(select("plan","Planning period",state.plans.map(p=>[p.id,range(p)]),e.planId))+
    "<p>The event date and linked drafts stay the same. Stock totals move with the event. Printed unit sheets may need reprinting.</p>",
    f=>{E.moveEvent(state,e.id,val(f,"plan"));store("Event moved without changing its event date.");},{save:"Move event"});
}
function agencyName(staff){return byId(state.teams,staff.teamId)?.name||"";}
function staffingCounts(staff){return E.staffRoles(staff).flatMap(role=>E.staffCount(staff,role)?[role+" "+E.staffCount(staff,role)]:[]);}

function additionalManagerRow(entry={}){
 const people=state.managers||[];
 return `<div class="entry panel additional-manager-row">
 ${select("additionalManagerId","Agency / independent Event Manager",[["","Choose manager"],...people.map(m=>[m.id,m.name+" · "+(byId(state.teams,m.agencyId)?.name||m.agency||"Independent")])],entry.managerId||"")}
 ${select("additionalManagerShift","Manager shift",["Single","Double"],entry.managerShift||"Single")}
 ${button("Remove","remove-entry")}</div>`;
}
function specialistRow(e,role){
 const previous=(e.specialShifts||[]).find(x=>x.role===role),suggest=M.specialistShift(e,role)||{},count=E.staffCount(e.staffing,role);
 return `<div class="specialist-shift-row">
 <strong>${html(role)}</strong><span class="sub">${html(count)} assigned</span>
 <input type="hidden" name="specialRole" value="${html(role)}">
 ${field("specialStart","Specialist start",previous?.start||suggest.start||"","time")}
 ${field("specialEnd","Specialist finish",previous?.end||suggest.end||"","time")}
 ${field("specialBreak","Specialist break (mins)",previous?.breakMinutes||0,"number",'min="0" max="1439" step="1"')}
 </div>`;
}
function specialistSuggestion(e){
 return M.specialistRoles.map(role=>{
 const x=M.specialistShift(e,role),window=x?.start&&x?.end?x.start+"–"+x.end:x?.reason||"Set Reception/Canapé start";
 return `<tr>${td(html(role))}${td(html(String(x?.count||0)),"num")}${td(html(window))}</tr>`;
 }).join("");
}

function staffingControls(e) {
  if(rights.staffEdit===false)return eventDetails(e);
  const s=e.staffing,roles=E.staffRoles(s);
  const rows=roles.map((k,i)=>{
    const kind=Object.keys(M.staffingRoles).find(key=>M.staffingRoles[key]===k);
    const label=kind==="bar"?"Bar Staff":kind==="floor"?"Floor Staff":k;
    const count=E.staffCount(s,k),unrecorded=kind&&!count&&!s.countReview?.[kind];
    const eligible=state.staffRecords.filter(r=>M.roleFits(k,r.role)), assigned=E.staffAssignment(s,k);
    const values=[["","Unassigned"],...eligible.map(r=>[r.id,`${r.name}${r.agency?" · "+r.agency:""}`])];
    if(assigned&&!values.some(x=>x[0]===assigned))values.push([assigned,nameOf(state.staffRecords,assigned)]);
    return `<tr>${td(html(label))}${td(`<input aria-label="${html(label)} required" ${kind?'data-role-count="'+kind+'"':""} type="number" name="staff${i}" min="0" max="1000" step="1" value="${unrecorded?"":count}">`,"num compact")}
       ${td(`<select name="assignment${i}" aria-label="${html(label)} assigned">${options(values,assigned)}</select>`,"compact")}</tr>`;
  });
  return fields(select("agency","Staffing agency",[["","Choose staffing agency"],...lookup(state.teams)],s.teamId,'aria-label="Staffing agency"')+select("manager","Event manager",[["","Choose manager"],...lookup(state.managers||[])],s.managerId,'aria-label="Event manager"')+
    select("managerShift","Manager shift",["Single","Double"],s.managerShift||"Single",'aria-label="Manager shift"')+
    select("status","Staffing status",workflowOptions("staffing",s.status),s.status))+'<p id="manager-rate" class="muted" aria-live="polite"></p>'+
    table(["Role","Required","Named assignment"],rows.slice(0,2).join(""))+'<details><summary>Other staffing roles</summary>'+
    table(["Role","Required","Named assignment"],rows.slice(2).join(""))+'</details>'+
    '<h3>Additional Event Managers</h3><div id="additional-event-managers">'+(s.managerAssignments||[]).map(additionalManagerRow).join("")+"</div>"+button("+ Add Event Manager","add-event-manager",e.id);
}
function bindStaffingControls(frm){
  function managers(){
    const ag=byId(state.teams,frm.elements.agency.value),stored=frm.elements.manager.value;
    const choices=(state.managers||[]).filter(m=>ag&&(m.agencyId===ag.id||M.norm(m.agency)===M.norm(ag.name)||ag.managers?.includes(m.id))||m.id===stored);
    frm.elements.manager.innerHTML=options([["","Choose manager"],...choices.map(m=>[m.id,m.name+(m.agencyId||m.agency?"":" · Independent")])],stored);
    showRate();
  }
  function showRate(){
    const m=byId(state.managers||[],frm.elements.manager.value),shift=frm.elements.managerShift.value;
    const cost=shift==="Double"?m?.doubleShiftRate:m?.singleShiftRate;
    $("manager-rate").textContent=!m?"":shift+" shift"+(role==="OPM"?" · Rate "+displayMoney(cost):"");
  }
  frm.elements.agency.addEventListener("change",managers);
  frm.elements.manager.addEventListener("change",showRate);
  frm.elements.managerShift.addEventListener("change",showRate);
  managers();
}
function po(e,{applyLatest=false,openSaved=false}={}){
  if(!allowed("po:view")&&!(editOwn(e)&&cfg.plannerPO))return;
  if(e.po?.status==="Deleted"){say("This linked PO was deleted. Restore it in Stored POs before reopening it.");return;}
  if(workspaceMode&&typeof cfg.onOpenPO==="function"){
    close();
    Promise.resolve(cfg.onOpenPO(e,{applyLatest,openSaved})).catch(error=>say("Cannot open the linked PO: "+error.message));
    return;
  }
  const query=new URLSearchParams({planningEvent:e.id});
  if(openSaved)query.set("planningMode","saved");
  else if(applyLatest)query.set("planningMode","apply");
  location.href="/?"+query.toString();
}
const stockQty=n=>new Intl.NumberFormat("en-GB",{maximumFractionDigits:3}).format(n);
const sourceLabel=source=>source==="Unit"?"Warehouse":source==="warehouse-alc"?"Warehouse-ALC":source.startsWith("vendor:")?state.suppliers.find(v=>v.id==="vendor-"+source.slice(7))?.name||source:source;
function stockTable(p,rows,{editable=true,eventIds=null,actions=false,compact=false}={}){
  const es=E.eventList(state,p).filter(e=>(!eventIds||eventIds.has(e.id))&&(actions||rows.some(r=>r.eventNeeds[e.id])));
  const heads=["Item",...es.map(e=>{
    const caption=`<strong>${html(eventLabel(e))}</strong><span class="sub">${html(dateText(e.date))}</span>`;
    if(compact)return `<strong title="${html(eventLabel(e))}">${html(venueCode(E.venueFor(state,e)?.name))} · ${html(e.no)}</strong><span class="sub">${html(dateText(e.date))}</span>`;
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
 <p id="allocation-bulk-note" class="muted" aria-live="polite"></p>${body}`,async f=>{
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
    const result=await api("/api/po/orders/"+encodeURIComponent(e.po.id)+"/routing",{eventId:e.id,expectedRevision:e.po.revision,changes:routingChanges});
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
 ${stockTable(p,rows,{editable:false,eventIds:new Set(g.map(e=>e.id)),compact:true})}<p class="stock-legend">${g.map(e=>html(venueCode(E.venueFor(state,e)?.name)+" "+e.no+" · "+eventLabel(e))).join(" | ")}</p></section>`).join("");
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
// Use the initials of a multiword venue (Addington Palace -> AP), plus
// local event day and weekday (10/THU); never truncate initials to "ADD".
const dispatchVenueCode=name=>{
 const words=String(name||"Venue").match(/[A-Za-z0-9]+/g)||[];
 return words.length>1?words.map(word=>word[0]).join("").slice(0,4).toUpperCase():
  (words[0]||"VEN").slice(0,3).toUpperCase();
};
const dispatchColumnLabel=e=>{
 const day=String(e.date||"").slice(8,10),d=new Date(String(e.date||"")+"T12:00:00Z");
 const weekday=Number.isFinite(d.getTime())?new Intl.DateTimeFormat("en-GB",{weekday:"short",timeZone:"UTC"}).format(d).toUpperCase():"—";
 return dispatchVenueCode(E.venueFor(state,e)?.name)+" · "+day+"/"+weekday;
};
function matrix(es,rows,showTotal=true,compact=false) {
  const body=[];
  for(const group of E.CATEGORIES){
    const included=rows.filter(r=>r.item.category===group&&es.some(e=>r.by[e.id]));
    if(!included.length)continue;
    body.push(`<tr class="section"><td colspan="${es.length+(showTotal?2:1)}">${html(group)}</td></tr>`);
    for(const r of included){
      const cells=es.map(e=>{
        const q=r.by[e.id];if(!q)return td("—","num");
        const stock=!E.countsStock(r.item)?"":q.topup===null?"Stock not counted":q.topup>0?labelQty(q.topup,r.item)+" still due in":"";
        return td(`<b>${html(labelQty(q.qty,r.item))}</b>${q.halls.map(x=>`<span class="sub">${html(x.hall+" · "+x.qty)}</span>`).join("")}${stock?`<span class="sub">${html(stock)}</span>`:""}`,"num");
      });
      body.push(`<tr>${td(`<b>${html(r.item.name)}</b><span class="sub">${html(units(r.item))}</span>`)}${cells.join("")}${showTotal?td(html(labelQty(es.reduce((s,e)=>s+(r.by[e.id]?.qty||0),0),r.item)),"num"):""}</tr>`);
    }
  }
  return table(["Item",...es.map(e=>compact?dispatchColumnLabel(e):`${eventLabel(e)} · ${dateText(e.date)}`),...(showTotal?["Total to load"]:[])],body.join("")||empty("Nothing is ready to leave the unit.",es.length+(showTotal?2:1)),"matrix blue-zone-matrix");
}
const dispatchRows = (p=plan()) => E.weeklyAllocation(state,p,{readyOnly:true}).filter(r=>r.unit);
function unitEquipmentShortageNotice(p,limitEvents=null){
 const alerts=E.unitInventoryAlerts(state,p).filter(x=>!limitEvents||Object.keys(x.byEvent).some(id=>limitEvents.has(id)));
 if(!alerts.length)return "";
 const lines=alerts.map(x=>`<li><strong>${html(x.name)}</strong> · required ${html(x.required)} pcs · Unit inventory ${html(x.available)} pcs · <strong>short ${html(x.shortage)} pcs</strong></li>`).join("");
 return `<div class="notice warning unit-inventory-shortages" role="alert"><strong>Unit equipment shortage · weekly total</strong><ul>${lines}</ul><small>Only products with an inventory quantity entered in Products are checked.</small></div>`;
}
function dispatchView() {
  const p=plan(),rows=dispatchRows(p),es=E.eventList(state,p).filter(e=>rows.some(r=>r.by[e.id]));
  const pages=[];for(let i=0;i<es.length;i+=6)pages.push(es.slice(i,i+6));
  return `<div class="bar"><div><h1>Blue Zone Dispatch</h1><strong>${html(range(p))}</strong></div><div class="tools">${button("Prepare unit sheets","prepare","","primary")}${printButton("Print weekly matrix","print-matrix")}${printButton("Print all event sheets","print-all")}</div></div>
   <p class="notice">Ready Drinks PO unit lines, CCLG unit items and recorded extras. Supplier-assigned CCLG suppresses cocktail and mocktail glassware sourced from Drinks PO.</p>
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
  $("print-area").innerHTML=kind==="matrix"?chunks.map((g,i)=>`<section class="print-page">${title("Blue Zone weekly packing matrix"+(chunks.length>1?" · "+(i+1)+"/"+chunks.length:""))}${unitEquipmentShortageNotice(p,new Set(g.map(e=>e.id)))}${matrix(g,rows,true,true)}<p class="stock-legend">${g.map(e=>html(venueCode(E.venueFor(state,e)?.name)+" "+e.no+" · "+eventLabel(e))).join(" | ")}</p></section>`).join(""):selected.map(x=>`<section class="print-page">${title("Blue Zone · "+eventLabel(x))}${unitEquipmentShortageNotice(p,new Set([x.id]))}${matrix([x],rows,false,true)}</section>`).join("");
  window.print();
}
const venueSymbol=x=>({"Provided":"Y","Not provided":"X","Limited":"LTD","Unknown":"N/A"})[x]||"N/A";
function venueView(){
  const heads=["Venue","Hire type","Staffing tier","Halls","Hall profiles",...state.fields];
  const hallNames=[...new Set(state.venues.flatMap(v=>v.halls||[]))].sort((a,b)=>a.localeCompare(b,"en-GB"));
  const filters={1:["hire",[["","All hire types"],...E.HIRE.filter(Boolean)]],2:["tier",[["","All staffing tiers"],"Regular","Premium"]],3:["hall",[["","All halls"],...hallNames]]};
  const body=state.venues.filter(v=>
    (!venueFilters["@hire"]||v.hire===venueFilters["@hire"]||v.hallProfiles?.some(h=>h.hire===venueFilters["@hire"]))&&
    (!venueFilters["@tier"]||v.band===venueFilters["@tier"]||v.hallProfiles?.some(h=>h.band===venueFilters["@tier"]))&&
    (!venueFilters["@hall"]||v.halls.includes(venueFilters["@hall"]))&&
    E.facilityProfile(v,state.fields).facilities.every(f=>!venueFilters[f.name]||venueFilters[f.name]===f.status)).map(v=>{
    const data=(op,key)=>`data-venue-id="${html(v.id)}" data-venue-edit="${op}"${key?` data-facility="${html(key)}"`:""}`;
    const selector=(choices,value,op,label,key)=>`<select ${data(op,key)} aria-label="${html(v.name+" "+label)}">${options(choices,value)}</select>`;
    const facets=E.facilityProfile(v,state.fields).facilities;
    return `<tr>${td(`<strong>${html(v.name)}</strong>`)}${td(selector(E.HIRE,v.hire,"hire","hire type"))}
      ${td(selector(["","Regular","Premium"],v.band,"band","staffing tier"))}
      ${td(`<input ${data("halls")} aria-label="${html(v.name+" halls")}" maxlength="200" value="${html(v.halls.join(", "))}">`)}
      ${td(`${(state.venueProfiles[v.id]?.hallProfiles||[]).map(h=>`<div>${html(h.name)} · ${html(h.hire||"Venue default")} · ${html(h.band||"Default")} ${button("Edit","edit-hall",v.id+"|"+encodeURIComponent(h.name))}</div>`).join("")}${button("+ Add hall details","add-hall",v.id)}`)}
      ${facets.map(f=>isDryHire(v)&&isCCLGCoveredFacility(f.name)&&f.name!=="CCLG"?
       td('<span class="muted" title="Included in CCLG · Not provided for Dry Hire">—</span>'):
       td(`<div class="venue-cell">${isDryHire(v)&&f.name==="CCLG"?'<strong title="Dry Hire · CCLG not provided">X</strong>':selector(E.FACILITY_STATES.map(x=>[x,venueSymbol(x)]),f.status,"status",f.name,f.name)}
      ${!isDryHire(v)||f.name!=="CCLG"?`<input type="number" min="0" max="1000000" step="1" ${data("amount",f.name)} aria-label="${html(v.name+" "+f.name+" quantity")}" placeholder="Qty" value="${html(f.amount)}">`:""}</div>`)).join("")}</tr>`;
  }).join("");
  return `<div class="bar"><h1>Venue profiles</h1><div class="tools">${button("Batch edit a column","batch-venue","","primary")}${button("+ Add facility field","new-facility")}</div></div>
  <p class="notice">Y = provided · X = not provided · LTD = limited · N/A = unknown. CCLG covers tableware, linen, service accessories and furniture. Dry Hire sets CCLG to X automatically; ice and cloakroom are separate. Other hire types may have individual exceptions.</p>`+
    `<div class="grid venue-scroller"><table class="venue-grid"><thead><tr>${heads.map((h,i)=>`<th scope="col">${html(h)}${filters[i]?`<select data-venue-filter="@${filters[i][0]}" aria-label="${html("Filter "+h)}">${options(filters[i][1],venueFilters["@"+filters[i][0]])}</select>`:i>=5?`<select data-venue-filter="${html(h)}" aria-label="${html("Filter "+h)}">${options([["","All"],...E.FACILITY_STATES.map(x=>[x,venueSymbol(x)])],venueFilters[h])}</select>`:""}</th>`).join("")}</tr></thead>
    <tbody>${body||empty("No venues match these filters.",heads.length)}</tbody></table></div>`;
}
function changeVenue(v,kind,value,key){
  const stored=state.venueProfiles[v.id]||{};
  const next={hire:v.hire||"",band:v.band||"",halls:[...v.halls],facilities:{...stored.facilities},hallProfiles:Array.isArray(stored.hallProfiles)?stored.hallProfiles:[]};
  if(kind==="hire"){
    next.hire=value;
    if(value==="Dry Hire")for(const f of state.fields.filter(isCCLGCoveredFacility))next.facilities[f]={status:"Not provided",amount:""};
    else if(v.hire==="Dry Hire")for(const f of state.fields.filter(isCCLGCoveredFacility))next.facilities[f]={status:"Unknown",amount:""};
  }else if(kind==="band")next.band=value;
  else if(kind==="halls")next.halls=value.split(",").map(x=>x.trim()).filter(Boolean);
  else if(kind==="status"||kind==="amount"){
    if(isDryHire(v)&&isCCLGCoveredFacility(key))return;
    const old=E.facilityProfile(v,state.fields).facilities.find(x=>x.name===key);
    if(!old)return;
    next.facilities[key]={status:kind==="status"?value:old.status,amount:kind==="amount"?(value===""?"":E.quantity(value)):value==="Not provided"?"":old.amount};
    if(kind==="status"&&key==="CCLG"&&["Provided","Not provided","Limited"].includes(value))
      for(const f of state.fields.filter(x=>x!=="CCLG"&&isCCLGCoveredFacility(x)))next.facilities[f]={status:value,amount:""};
  }
  state.venueProfiles[v.id]=next;
}
function editHallProfile(v,hallName=""){
  const stored=state.venueProfiles[v.id]||{},profiles=Array.isArray(stored.hallProfiles)?stored.hallProfiles:[],old=profiles.find(x=>M.norm(x.name)===M.norm(hallName));
  const content=field("name","Hall name",old?.name||"","text",'required maxlength="65"')+
    select("hire","Hall hire type",[["","Use venue default"],...E.HIRE.filter(Boolean)],old?.hire||"")+
    select("band","Hall staffing tier",[["","Use venue default"],"Regular","Premium"],old?.band||"")+
    state.fields.map(name=>select("facility|"+name,name+" availability",E.FACILITY_STATES.map(x=>[x,venueSymbol(x)]),old?.facilities?.[name]?.status||"Unknown")).join("");
  form((old?"Edit ":"Add ")+v.name+" · Hall details",`<div class="contact-compact">${content}</div>`,f=>{
    const name=val(f,"name").trim();if(!name)throw Error("Enter a hall name.");
    const facilities=Object.fromEntries(state.fields.map(key=>[key,{status:val(f,"facility|"+key)||"Unknown"}]));
    const next={...stored,halls:[...new Set([...(stored.halls||v.halls||[]),name])],hallProfiles:[...profiles.filter(x=>M.norm(x.name)!==M.norm(old?.name||"")),{name,hire:val(f,"hire"),band:val(f,"band"),facilities}]};
    state.venueProfiles[v.id]=next;store("Hall profile saved for "+v.name+".");
  });
}
function batchVenue(){
  const columns=[["hire","Hire type"],["band","Staffing tier"],["halls","Halls"],...state.fields.map(f=>["status|"+f,f+" availability"]),...state.fields.map(f=>["amount|"+f,f+" quantity"])];
  form("Batch edit a venue column",fields(select("column","Column",columns,"hire",'aria-label="Column"'))+
    '<div id="venue-batch-value"></div><label><input type="checkbox" id="venue-all"> Select all venues</label>'+
    state.venues.map(v=>`<label class="sub"><input type="checkbox" name="venue" value="${html(v.id)}"> ${html(v.name)}</label>`).join(""),f=>{
      const ids=new Set(f.getAll("venue"));
      if(!ids.size)throw Error("Select at least one venue.");
      const [kind,key]=val(f,"column").split("|"),value=val(f,"value");
      if(kind==="amount"&&value!==""&&(!Number.isSafeInteger(Number(value))||Number(value)<0||Number(value)>1000000))throw Error("Enter a valid facility quantity.");
      for(const v of state.venues.filter(v=>ids.has(v.id)))changeVenue(v,kind,value,key);
      store("Updated "+ids.size+" venue profiles.");
    },{save:"Apply column changes"});
  const active=$("active-form");
  const update=()=>{
    const kind=active.elements.column.value.split("|")[0];
    $("venue-batch-value").innerHTML=kind==="hire"?select("value","New hire type",E.HIRE,""):kind==="band"?select("value","New staffing tier",["","Regular","Premium"],""):
      kind==="status"?select("value","New availability",E.FACILITY_STATES.map(x=>[x,venueSymbol(x)]),"Unknown",'aria-label="New availability"'):kind==="halls"?field("value","Halls · separate by commas","","text",'maxlength="200"'):
      field("value","New quantity · blank clears","","number",'min="0" max="1000000" step="1"');
  };
  active.elements.column.addEventListener("change",update);update();
  $("venue-all").addEventListener("change",e=>active.querySelectorAll('[name="venue"]').forEach(x=>x.checked=e.target.checked));
}
function share(){
  const url=new URL("/planning.html",location.origin);url.searchParams.set("plan",plan().id);
  show("Share this planning period",`<p><strong>${html(range(plan()))}</strong></p>${fields(field("share-url","Copy this link",url.href,"url","readonly"))}<p>Recipients sign in with their own accounts. This link does not give anyone additional access.</p>`);
  $("drawer-content").querySelector("input").select();
}
function staffShiftSummary(shifts){
  return shifts.length?`<ol class="staff-shifts">${shifts.map((s,i)=>`<li title="${html(s.label)}"><strong>Shift ${i+1}</strong> · ${s.count} staff<br>${html(s.start)}–${html(s.end)} <span>(${hour(s.breakMinutes/60)} hrs break)</span></li>`).join("")}</ol>`:"";
}
function viewPeriod(){
 const p=plan();
 if(PMode==="month"){const start=month+"-01";return {...p,start,end:E.addDays(new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5,7)),1)).toISOString().slice(0,10),-1)};}
 if(PMode==="year")return {...p,start:year+"-01-01",end:year+"-12-31"};
 return p;
}
let venueFilter="",plannerFilter="";
function filteredPeriodEvents(active){
 return E.eventList(state,active,browse||PMode!=="week").filter(e=>(!venueFilter||e.venueId===venueFilter)&&(!plannerFilter||e.plannerId===plannerFilter));
}
async function reviewPlanningMail(kind,events,standalone=false,orderType="CCLG"){
 if(kind==="staffing"?!allowed("plan:edit"):!standalone&&!canCCLG(events[0]))return;
 if(!events.length)return say("There are no events in the current view.");
 const path=standalone?"/api/planning/cclg/"+encodeURIComponent(events[0].id)+"/mail":"/api/planning/mail";
 const eventIds=events.map(e=>e.id),title=kind==="staffing"?"Review staffing emails":"Review "+orderType+" purchase order email";
 show(title,'<p id="planning-mail-review" aria-live="polite">Preparing email review…</p>');
 const wait=$("planning-mail-review");
 try{
  const result=await api(path,{kind,action:"review",eventIds,orderType});
  if(!wait.isConnected)return;
  const notice=(result.warnings||[]).map(x=>`<p class="notice warning">${html(x)}</p>`).join("");
  const markup=result.drafts.map((draft,i)=>`<section class="panel" data-mail-draft="${i}"><h3>${html(draft.label)}</h3>
   <p><strong>From</strong> ${html(draft.from||"Gmail not connected")}<br><strong>To</strong> ${html(draft.to)}${draft.cc?"<br><strong>CC</strong> "+html(draft.cc):""}${draft.replyTo?"<br><strong>Reply to</strong> "+html(draft.replyTo):""}</p>
   <p><strong>Subject</strong> ${html(draft.subject)}</p><div class="mail-body">${html(draft.body)}</div>
   <button type="button" data-send-mail="${i}" class="primary" ${result.directMail?"":"disabled"}>Send this email</button><p role="status"></p></section>`).join("");
  show(title,notice+(!result.directMail?'<p class="notice warning">Gmail is not connected. You can review the email, but sending is disabled.</p>':"")+markup+(markup?"":"<p>No emails are ready to send.</p>"));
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
 if(role!=="Finance"||rights.staffView===false)return;
 show("Staffing rates · read only",table(["Contact","Agency","Role","Hourly","Single shift","Double shift"],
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
let reportKind="overview",reportGroup="",reportService="";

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
  const floor=E.staffCount(st,"Floor waiter"),bar=M.barStaffTotal(st);
  // Each shift can come from its own agency; leave the main agency as the default.
  if(e.waiterShifts?.length)for(const shift of e.waiterShifts)
   put(shift.agencyId||team,e,"floor",hours([shift]),Number(shift.count)||0);
  else if(floor)put(team,e,"floor",0,floor);
  if(e.barShifts?.length)for(const shift of e.barShifts)
   put(shift.agencyId||team,e,"bar",hours([shift]),Number(shift.count)||0);
  else if(bar)put(team,e,"bar",0,bar);
  for(const x of shifts){
   const record=byId(state.staffRecords||[],E.staffAssignment(st,x.role));
   const target=record?.agencyId||team;
   // Flairtenders already count under Bar staff; add their hours but not headcount twice.
   put(target,e,"other",hours([x]),x.role==="Flairtender"?0:Number(x.count)||0);
  }
  for(const entry of [...(st.managerId?[{managerId:st.managerId}]:[]),...(st.managerAssignments||[])]){
   const manager=byId(state.managers||[],entry.managerId);
   if(manager){const r=put(manager.agencyId||team,e,"other",0,1);r.managers++;}
  }
 }
 const heads=["Agency","Events","Staff Nos","Floor hrs","Bar hrs","Other hrs","Total hrs","Manager shifts"];
 const rows=[...groups.values()].sort((a,b)=>a.agency.localeCompare(b.agency)).map(r=>{
  const values=[r.agency,r.events.size,r.staff,hour(r.floor),hour(r.bar),hour(r.other),hour(r.floor+r.bar+r.other),r.managers];
  return "<tr>"+values.map(v=>td(html(v))).join("")+"</tr>";
 }).join("");
 return table(heads,rows||empty("No agency hours recorded in these events.",heads.length),"planning-report compact-matrix")+
  '<p class="muted">Staff Nos totals role assignments per event; a person working multiple events is counted in each event. Hours are allocated to the agency selected on each shift; Staff Nos counts recorded shift assignments. Specialist hours are included where recorded. Manager Single/Double shifts are counted separately because their hours are not recorded.</p>';
}

function reportData(){
 const active=viewPeriod(),events=visiblePlanEvents(filteredPeriodEvents(active));
 const groups=["overview","managers","agency-labour"].includes(reportKind)?[]:groupPlanningEvents(events,reportKind,{people:state.people,venues:state.venues,teams:state.teams,service:reportService,supplierDirectory:state.suppliers});
 if(!groups.some(g=>g.id===reportGroup))reportGroup="";
 return {active,events,groups};
}
function reportBody({active,events,groups}=reportData(),print=false){
 const lines=values=>values.filter(Boolean).map(v=>`<div>${html(v)}</div>`).join("")||"—";
 const filterText=[venueFilter&&nameOf(state.venues,venueFilter),plannerFilter&&nameOf(state.people,plannerFilter),attention&&"Needs attention only"].filter(Boolean).join(" · ");
 const heads=["Date / venue","Planner / manager","Sessions","Floor shifts","Bar shifts","Other staff","Drinks / CCLG suppliers","Other suppliers / status"];
 const shift=(rows,count)=>rows?.length?lines(rows.map(x=>x.count+" staff · "+x.start+"–"+x.end+(x.breakMinutes?" · "+x.breakMinutes+"m break":""))):count?lines([count+" staff · time not set"]):"—";
 const supplier=(label,names,status)=>label+" · "+([...new Set(names.filter(Boolean))].join(", ")||"Supplier not set")+(status?" · "+status:"");
 const renderRows=rows=>table(heads,rows.map(e=>{
  const status=statusRow(e,byId(state.plans,e.planId)||plan()),venue=E.venueFor(state,e);
  const title=[e.no&&"Event "+e.no,e.title].filter(Boolean).join(" · ");
  const staffing=E.staffRoles(e.staffing).filter(r=>!["Floor waiter","Bar staff","Bartender","Mixologist","Flairtender"].includes(r)).flatMap(r=>E.staffCount(e.staffing,r)?[r+" "+E.staffCount(e.staffing,r)]:[]);
  const drinks=(e.reportDrinkRoutes||[]).filter(Boolean).map(sourceLabel);
  const cc=e.cclg?.deliveries?.length?"PO saved":status.bookings[0];
  const namedDeliveries=(e.cclg?.deliveries||[]).map(x=>x.source).filter(Boolean);
  const manager=byId(state.managers||[],e.staffing?.managerId)?.name||byId(state.staffRecords||[],e.staffing?.managerId)?.name;
  return "<tr>"+td(lines([dateText(e.date,true),venue?.name])+(title?(print?lines([title]):button(title,"event",e.id,"row-title")):""))+
   td(lines([byId(state.people,e.plannerId)?.name,manager&&"Manager · "+manager]))+
   td(lines(e.sessions.map(x=>x.name+" · "+x.pax+(x.hall?" · "+x.hall:""))))+
   td(shift(e.waiterShifts,E.staffCount(e.staffing,"Floor waiter")))+td(shift(e.barShifts,E.staffCount(e.staffing,"Bar staff")))+
   td(lines([byId(state.teams,e.staffing.teamId)?.name,...staffing]))+
   td(lines([supplier("Drinks",[e.drinkSupplier,...drinks],status.ordering||status.po),supplier("CCLG",[e.bookings.CCG?.supplier,...namedDeliveries],cc)]))+
   td(lines([supplier("Linen",[e.bookings.Linen?.supplier,...(e.linen?.deliveries||[]).map(d=>d.source)],status.bookings[1]),supplier("Ice",[e.bookings.Ice?.supplier,...(e.ice?.deliveries||[]).map(d=>d.source)],e.ice?.deliveries?.length?"PO saved":status.bookings[2]),supplier("Furniture",[e.bookings.Furniture?.supplier,...(e.furniture?.deliveries||[]).map(d=>d.source)],e.furniture?.deliveries?.length?"PO saved":status.bookings[3]),"Unit · "+status.unit]))+"</tr>";
 }).join("")||empty("No events match this view.",heads.length),"planning-report");
 const scope=`<p><strong>${html(range(active))}</strong>${filterText?" · "+html(filterText):""}</p>`;
 if(reportKind==="overview")return scope+renderRows(events);
  if(reportKind==="managers")return scope+managerShiftReport(events);
  if(reportKind==="agency-labour")return scope+agencyStaffReport(events);
 const displayed=groups.filter(g=>!reportGroup||g.id===reportGroup),count=new Set(displayed.flatMap(g=>g.rows.map(r=>r.event.id))).size;
 const kind=REPORT_VIEWS.find(([value])=>value===reportKind)?.[1]||"Report";
 return scope+'<p><strong>'+html(kind)+'</strong> · '+count+' unique '+(count===1?"event":"events")+'</p>'+displayed.map(g=>`<section class="report-group"><h2>${html(g.label)} <small>${g.rows.length} events</small></h2>${renderRows(g.rows.map(r=>r.event))}</section>`).join("");
}
function dateControls(label){
 const p=plan();
 return `<select id="plan-mode" aria-label="${label}">${options([["week","Weekly"],["month","Monthly"],["year","Yearly"]],PMode)}</select>`+
  (PMode==="month"?`<label>Month <input type="month" id="active-month" value="${html(month)}"></label>`:
   PMode==="year"?`<label>Year <input type="number" id="active-year" min="2000" max="2100" step="1" value="${html(year)}"></label>`:
   `<select id="active-plan" aria-label="Planning period">${options(state.plans.map(x=>[x.id,range(x)]),p.id)}</select><span class="badge grey">${html(p.mode)}</span>`);
}
function viewFilters(compact=false){
 return select("venue-filter",compact?"Venue":"Filter by venue",[["","All venues"],...lookup(state.venues)],venueFilter,'id="plan-venue-filter"')+
  (role==="Planner"?"":select("planner-filter",compact?"Planner":"Filter by planner",[["","All planners"],...lookup(state.people)],plannerFilter,'id="plan-planner-filter"'));
}
function reportView(){
 const data=reportData();
 const services=reportKind==="suppliers"?select("report-service","Supplier service",[["","All services"],...SUPPLIER_SERVICES],reportService,'id="report-service" aria-label="Supplier service"'):"";
 const groups=!["overview","managers","agency-labour"].includes(reportKind)?select("report-group","Show group",[["","All groups"],...data.groups.map(g=>[g.id,g.label])],reportGroup,'id="report-group" aria-label="Show group"'):"";
 return `<div class="bar"><h1>Planning Report</h1><div class="tools">${button("Back to Planning Sheet","tab","Plan")}${printButton("Print planning report","print-planning")}</div></div>
  <div class="tools report-controls">${dateControls("Report period")}${select("report-kind","Group by",REPORT_VIEWS,reportKind,'id="report-kind" aria-label="Group by"')}${services}${groups}${viewFilters(true)}
   ${PMode==="week"?`<label><input id="browse-days" type="checkbox" ${browse?"checked":""}> By date</label>`:""}
   <label><input id="attention" type="checkbox" ${attention?"checked":""}> Needs attention</label></div>`+reportBody(data);
}
function printPlanning(){
 const area=$("print-area");
 if(tab==="Plan"){
  const grid=$("screen").querySelector("table.weekly")?.cloneNode(true);
  if(!grid)return;
  for(const button of grid.querySelectorAll("button"))button.replaceWith(document.createTextNode(button.classList.contains("column-grip")?"":button.textContent.trim()));
  grid.classList.add("print-weekly-clean");
  for(const elem of grid.querySelectorAll("[title]"))elem.removeAttribute("title");
  for(const head of grid.querySelectorAll("th"))head.style.removeProperty("min-width");
  area.innerHTML='<section class="print-page"><h2>Ragasaan · Planning Sheet</h2><p>'+html(range(viewPeriod()))+'</p></section>';
  area.firstElementChild.append(grid);
 }else area.innerHTML='<section class="print-page"><h2>Ragasaan · Planning Report</h2>'+reportBody(reportData(),true)+"</section>";
 if(workspaceMode)document.body.classList.add("printing-planning");
 try{window.print();}finally{document.body.classList.remove("printing-planning");}
}

const sessionPax=e=>[["B","Breakfast"],["L","Lunch"],["H","Hi Tea"],["D","Dinner"]].map(([c,name])=>{
 const row=(e.sessions||[]).find(x=>M.norm(x.name)===M.norm(name));
 return `<div class="session-line"><b>${c}</b> <span>${row?html(row.pax):"—"}</span></div>`;
}).join("");
const minute=t=>/^([01]\d|2[0-3]):[0-5]\d$/.test(t||"")?Number(t.slice(0,2))*60+Number(t.slice(3)):null;
function floorAt(e,session){
 const c=e.calc||{},pair={B:[c.breakfastStart,c.breakfastEnd],L:[c.lunchStart,c.lunchEnd],D:[c.dinnerStart,c.dinnerFinish||c.dessertEnd]}[session];
 const a=minute(pair?.[0]),b=minute(pair?.[1]);if(a==null||b==null||a===b||!e.waiterShifts?.length)return "—";
 return e.waiterShifts.reduce((sum,x)=>{
  const start=minute(x.start),end=minute(x.end);if(start==null||end==null||start===end)return sum;
  const overlap=[start-1440,start,start+1440].some(t=>t<a+(b-a+1440)%1440&&t+(end-start+1440)%1440>a);
  return sum+(overlap?Number(x.count)||0:0);
 },0);
}
const sessionStaff=e=>["B","L","D"].map(code=>`<div class="session-line"><b>${code}</b> <span>${html(floorAt(e,code))}</span></div>`).join("");
function orderSummary(e,kind){
 const b=kind==="Drinks"?null:e.bookings?.[kind==="CCLG"?"CCG":kind],po=kind==="Drinks"?e.po:kind==="CCLG"?e.cclg:kind==="Linen"?e.linen:kind==="Furniture"?e.furniture:kind==="Ice"?e.ice:null;
 const supplier=kind==="Drinks"?e.drinkSupplier:kind==="Linen"&&!b?.supplierOverridden?(e.bookings?.CCG?.supplier||b?.supplier):b?.supplier;
 const name=b?.status==="Not required"&&!po&&!supplier?"Not required":supplier||"Not Assigned";
 const sent=kind==="Drinks"?e.drinkOrder==="Order sent"||po?.status==="Issued":b?.status==="Order sent";
 const saved=kind==="Drinks"?po&&po.status!=="Deleted":po&&(po.finalised||po.deliveries?.length||po.lines);
 const message=sent?"PO sent":saved?"PO saved":"";
 const where=kind==="Drinks"?e.id:e.id+"|"+(kind==="CCLG"?"CCG":kind);
 return `<div class="po-status-cell">${button(name,kind==="Drinks"?"drinks-package":"booking",where,"quiet")}${message?`<small>${message}</small>`:""}</div>`;
}

function staffingWorkspace(){
 const entries=visiblePlanEvents(filteredPeriodEvents(viewPeriod()));
 const canMail=allowed("plan:edit");
 const toolbar='<div class="bar"><h1>Staffing Management</h1><div class="tools">'+
   (canMail?button("Review staffing emails","email-staffing","","primary"):"")+
   (role==="Finance"?button("View staffing rates","finance-rates"):"")+
   '</div></div>';
 const detail='<p class="muted">Manage staffing counts, shifts, agency allocations, event-sheet imports and staffing email previews here. Email sending still requires a separate confirmation.</p>';
 const rows=entries.map(e=>'<tr>'+
   td(html(dateText(e.date,true)))+td(html(eventLabel(e)))+
   td(html(e.staffing?.status||"To plan"))+
   td(html(agencyName(e.staffing||{})||"Not assigned"))+
   td(button("Staff plan","staffing",e.id,"primary")+
      (canEditEvent(e)?button("Upload sheet","event-sheet",e.id):"")+
      (canMail?button("Preview email","staffing-email-event",e.id):""))+
   '</tr>').join("")||empty("No events match the current planning period.",5);
 return toolbar+detail+table(["Date","Event","Staffing status","Agency","Actions"],rows,"staffing-workspace-list");
}
function weekShiftIcon(direction){
 const prev=direction<0;
 return '<button type="button" class="week-shift-icon" data-op="move-week" data-id="'+direction+
  '" aria-label="'+(prev?"Previous week":"Next week")+'" title="'+(prev?"Previous week":"Next week")+'">'+
  '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">'+
  (prev?'<path d="m15 18-6-6 6-6"/>':'<path d="m9 18 6-6-6-6"/>')+'</svg></button>';
}
// One event per row, ordered by calendar date and then event number (natural numeric order).
function sortPlanningEvents(rows){
 return [...rows].sort((a,b)=>
  String(a.date||"").localeCompare(String(b.date||""))||
  String(a.no||"").localeCompare(String(b.no||""),"en-GB",{numeric:true,sensitivity:"base"})||
  String(a.id||"").localeCompare(String(b.id||"")));
}
function planningDashboard(events,active){
 const ordered=sortPlanningEvents(events);
 const total=ordered.length,services=ordered.reduce((n,e)=>n+(e.sessions||[]).reduce((sum,m)=>sum+Number(m.pax||0),0),0);
 const staffPending=ordered.filter(e=>!["Planned","Confirmed","Not required"].includes(e.staffing?.status)).length;
 const orderPending=ordered.filter(e=>!["Order sent","Confirmed","Not required"].includes(e.drinkOrder)).length;
 const kpi='<div class="planning-kpis">'+[
  ["Events",total],["Meal covers",services],["Staffing to review",staffPending],["Drinks POs to review",orderPending]
 ].map(([label,value])=>'<div class="planning-kpi"><strong>'+html(value)+'</strong><span>'+html(label)+'</span></div>').join("")+'</div>';
 const canMove=allowed("plan:manage");
 const row=e=>{
  const venue=E.venueFor(state,e),planner=nameOf(state.people,e.plannerId);
  const meals=(e.sessions||[]).map(m=>'<span>'+html(({Breakfast:"B",Lunch:"L",Reception:"R",Dinner:"D","Hi Tea":"H","Late Night Snack":"N"})[m.name]||m.name)+': '+html(m.pax)+'</span>').join("");
  const statuses='<div class="planning-row-status">'+
   '<span>Staff: '+html(e.staffing?.status||"To plan")+'</span>'+
   '<span>Drinks: '+html(e.po?.status||e.drinkOrder||"To order")+'</span>'+
   '<span>CCLG: '+html(e.bookings?.CCG?.status||"Check")+'</span></div>';
  return '<tr class="planning-event-row" data-event-card="'+html(e.id)+'" data-event-date="'+html(e.date)+'" data-event-number="'+html(e.no||"")+'" '+
   (canMove?'draggable="true" title="Drag event to another planning week"':"")+'>'+
   '<td class="planning-event-date">'+html(dateText(e.date))+'</td>'+
   '<td class="planning-event-number">'+(canMove?'<span class="planning-drag-handle" aria-hidden="true">⠿</span>':"")+
   '<strong>'+html(e.no||"—")+'</strong></td>'+
   '<td class="planning-event-venue"><strong>'+html(venue?.name||"Venue not set")+'</strong>'+
   '<small>'+html(planner||"Planner not assigned")+'</small></td>'+
   '<td><div class="planning-row-meals">'+(meals||"<span>—</span>")+'</div></td>'+
   '<td>'+statuses+'</td>'+
   '<td class="planning-row-actions">'+button("Open","event",e.id)+
    (canEditEvent(e)?button("Edit","edit-event",e.id):"")+
    (canMove?button("Move","move",e.id):"")+'</td></tr>';
 };
 const byDay=rows=>{
  const grouped=new Map();
  for(const e of sortPlanningEvents(rows)){if(!grouped.has(e.date))grouped.set(e.date,[]);grouped.get(e.date).push(e);}
  return [...grouped].map(([date,dayEvents])=>
   '<section class="planning-day-group" aria-label="'+html(dateText(date,true))+'">'+
   '<header class="planning-day-heading"><strong>'+html(dateText(date,true))+'</strong>'+
   '<span>'+dayEvents.length+' '+(dayEvents.length===1?"event":"events")+' · event number order</span></header>'+
   '<div class="planning-day-table-scroll"><table class="planning-day-table"><thead><tr>'+
   ['Date','Event No','Venue / Planner','Meal guests','Operational status','Actions'].map(label=>'<th scope="col">'+label+'</th>').join("")+
   '</tr></thead><tbody>'+dayEvents.map(row).join("")+'</tbody></table></div></section>'
  ).join("");
 };
 const monthGroups=PMode==="month"?state.plans.filter(p=>p.start<=active.end&&p.end>=active.start)
  .sort((a,b)=>a.start.localeCompare(b.start)).map(p=>({
   id:p.id,label:"Week · "+dateText(p.start)+" – "+dateText(p.end,true),rows:ordered.filter(e=>e.planId===p.id)
  })):[];
 const included=new Set(monthGroups.flatMap(g=>g.rows.map(e=>e.id)));
 const leftover=PMode==="month"?ordered.filter(e=>!included.has(e.id)):[];
 if(leftover.length)monthGroups.push({id:"",label:"Other planning periods",rows:leftover});
 const list=PMode==="month"?monthGroups.map(group=>
  '<section class="planning-week-lane" '+(canMove&&group.id?'data-plan-drop="'+html(group.id)+'"':"")+'>'+
  '<header class="planning-week-heading"><strong>'+html(group.label)+'</strong><span>'+group.rows.length+
   ' '+(group.rows.length===1?"event":"events")+(canMove&&group.id?' · drop here':"")+'</span></header>'+
  (group.rows.length?byDay(group.rows):'<p class="muted">No events allocated</p>')+'</section>'
 ).join(""):byDay(ordered);
 return '<section class="planning-dashboard" aria-label="Planning dashboard arranged by day and event number">'+kpi+
  (list||'<p class="notice">No events in the selected period.</p>')+
  (PMode==="month"&&canMove?'<p class="muted">Drag an event row between planning weeks or use Move. The event date stays unchanged; confirm any move before updating PO and warehouse statuses.</p>':"")+
  '</section>';
}

function drinksPackageWorkspace(){
 const es=sortPlanningEvents(state.events.filter(e=>!e.deleted));
 if(!es.some(e=>e.id===packageEventId)){packageEventId=es[0]?.id||"";packageSession="Dinner";softPreviewBase="";alcoholPreviewTier=null;}
 const e=event(packageEventId);
 const sessionList=["Breakfast + Lunch","Reception","Dinner","Hi Tea","Late Night Snack"];
 if(!sessionList.includes(packageSession))packageSession="Dinner";
 const stored=e?.drinkPackages?.[packageSession]||{base:"No drinks",alcohol:false,tier:"",selected:{}};
 const chosenBase=softPreviewBase||stored.base||"No drinks";
 const chosenTier=alcoholPreviewTier===null?(stored.tier||(stored.alcohol?"__legacy__":"")):alcoholPreviewTier;
 const entry={...stored,base:chosenBase,tier:chosenTier==="__legacy__"?"":chosenTier,alcohol:!!chosenTier};
 const editable=Boolean(e&&canEditEvent(e));
 const eventOptions=es.map(x=>[x.id,dateText(x.date,true)+" · "+(x.no||"No number")+" · "+(E.venueFor(state,x)?.name||"Venue not set")]);
 const header='<div class="bar"><div><h1>Drinks Packages</h1><p class="muted">Soft Drinks and Alcohol packages · 2026 reference catalogue</p></div>'+
   '<div class="tools">'+button("Weekly Planning","tab","Plan")+(allowed("unit:manage")?button("Drinks PO","tab","Build"):"")+'</div></div>';
 const categoryNav='<nav class="package-view-nav" aria-label="Package categories">'+
   button("Soft Drinks Package","package-section","soft",packageSection==="soft"?"primary":"")+
   button("Alcohol Drinks Package","package-section","alcohol",packageSection==="alcohol"?"primary":"")+'</nav>';
 const scope='<div class="package-scope">'+
  select("packageEvent","Event",eventOptions,packageEventId,'data-package-context="event"')+
  select("packageSession","Meal / bar session",sessionList.map(k=>[k,k]),packageSession,'data-package-context="session"')+
  '<div class="package-scope-help">Session selections are linked to the Event Sheet and prefill the Drinks PO package flags. Product/recipe quantities still require Drinks PO review.</div></div>';
 if(!e)return header+categoryNav+'<p class="notice">No assigned events available. Add an event in Weekly Planning first.</p>';
 const softModes='<div class="package-choices">'+softPackageModes.map(m=>
  '<label class="package-mode-card"><input type="radio" name="softBase" value="'+html(m.id)+'" data-package-context="soft-base"'+(chosenBase===m.id?" checked":"")+'>'+
  '<span><strong>'+html(m.label)+'</strong><small>'+html(m.description)+'</small></span></label>').join("")+'</div>';
 const tierModes='<div class="package-choices"><label class="package-mode-card"><input type="radio" name="alcoholTier" value="" data-package-context="tier"'+(!chosenTier?" checked":"")+'>'+
  '<span><strong>No alcohol package</strong><small>Keep alcoholic package disabled for this session</small></span></label>'+
  '<label class="package-mode-card"><input type="radio" name="alcoholTier" value="__legacy__" data-package-context="tier"'+(chosenTier==="__legacy__"?" checked":"")+'>'+
  '<span><strong>Alcohol package · Tier not set</strong><small>Keep the existing selection as a manual package, without assigning Gold, Diamond or Platinum rules</small></span></label>'+
  drinksCatalogue.packages.map(t=>
  '<label class="package-mode-card"><input type="radio" name="alcoholTier" value="'+html(t.code)+'" data-package-context="tier"'+(chosenTier===t.code?" checked":"")+'>'+
  '<span><strong>'+html(t.display_name)+'</strong><small>£'+html(Number(t.price_gbp_ex_vat_per_guest).toFixed(2))+
   ' + VAT · Welcome '+html(t.welcome.drink)+' · Beer '+html(t.beer.select)+' · Spirits '+html(t.spirits.select)+'</small></span></label>').join("")+'</div>';
 const currentGroups=selectionGroups(chosenTier,chosenBase).filter(g=>packageSection==="soft"?
   ["fizzy","water","juices","mixers"].includes(g.id):
   !["fizzy","water","juices","mixers"].includes(g.id));
 const groups=currentGroups.map(g=>{
  const previously=stored.tier===chosenTier&&stored.base===chosenBase?(stored.selected?.[g.id]||[]):[];
  const caption=g.limit!=null?'Select up to '+g.limit+' ('+previously.length+' selected)':'Available reference choices';
  return '<fieldset class="package-group"><legend>'+html(g.label)+' <small>'+html(caption)+'</small></legend>'+
   '<div class="package-option-grid">'+g.options.map((label,i)=>{
    const mapping=packageProductOptions(g.id,label,stored.selectedProductIds?.[g.id+"|"+label]||"");
    return '<div class="package-option-map"><label class="package-option"><input type="checkbox" name="package-choice-'+html(g.id)+'" value="'+html(label)+'"'+(previously.includes(label)?" checked":"")+(editable?"":" disabled")+'><span>'+html(label)+'</span></label>'+
     '<select name="package-map-'+html(g.id)+'-'+i+'" aria-label="Product ID for '+html(label)+'"'+(editable?"":" disabled")+'>'+mapping.options+'</select>'+
     '<small>'+html(mapping.match.status==="exact"?"Unique exact product match":mapping.match.status==="suggested"?"Suggested match — confirm":mapping.match.status==="ambiguous"?"Multiple matches — confirm":"No Product ID match")+'</small></div>';
   }).join("")+'</div></fieldset>';
 }).join("");
 const tiers=tierFor(chosenTier);
 const progress=tiers?selectionProgress({...entry,selected:stored.tier===chosenTier?stored.selected:{}}):[];
 const softRule=softEntitlementFor(chosenBase);
 const softSummary='<div class="package-tier-summary" aria-label="Included soft drinks services"><strong>'+html(softPackageModes.find(x=>x.id===chosenBase)?.label||"Soft drinks")+'</strong>'+
  '<div class="package-limit-row">'+
   '<span>Bar soft drinks: '+html(softRule.barSoftDrinks==="unlimited"?"UNLIMITED":softRule.barSoftDrinks==="none"?"Not included":"Review")+'</span>'+
   '<span>Table juices: '+(softRule.tableJuices?"Included":"Not included")+'</span>'+
   '<span>Still water: '+(softRule.stillWater?"Included":"Not included")+'</span>'+
   '<span>Sparkling water: '+(softRule.sparklingWater?"Included":"Not included")+'</span></div>'+
  '<p class="muted">'+html(chosenBase==="Soft Drink Package"?
    "Confirmed Full package: unlimited bar soft drinks plus table juices and still/sparkling water. Service is unlimited; purchasing follows Drinks PO formulas.":
    chosenBase==="Table Drink Package"?
    "Table drinks only: juice plus still/sparkling water; no bar soft-drinks package. Quantities follow Drinks PO formulas.":
    "No soft-drinks package selected for this session.")+'</p></div>';
 const summary=packageSection==="alcohol"&&tiers?
  '<div class="package-tier-summary"><strong>'+html(tiers.display_name)+' · Choice limits</strong>'+
    '<div class="package-limit-row">'+progress.filter(p=>p.limit!=null).map(p=>
     '<span>'+html(p.label)+' '+html(p.count)+' / '+html(p.limit)+'</span>').join("")+'</div>'+
    '<p class="muted">Some brochure terms are awaiting confirmation. Saved choices are planning drafts, not package approval or a purchase order.</p></div>':
  packageSection==="soft"?softSummary:
  '<p class="muted">Select a tier to review the alcohol package options.</p>';
 const cocktailInputs=packageSection==="alcohol"&&tiers?
  '<div class="package-cocktail-inputs">'+
   field("cocktails","Selected cocktails (comma-separated; max "+tiers.cocktail_choices.cocktails+")",(stored.tier===chosenTier?stored.cocktails||[]:[]).join(", "),"text",'maxlength="750"')+
   field("mocktails","Selected mocktails (comma-separated; max "+tiers.cocktail_choices.mocktails+")",(stored.tier===chosenTier?stored.mocktails||[]:[]).join(", "),"text",'maxlength="750"')+
   '</div>':'';
 const notice=packageSection==="soft"?
  '<p class="package-note">Full Soft Drink Package includes unlimited bar soft drinks AND table juices, still and sparkling water. Table Drinks Only does not include bar soft drinks. All quantities use existing PO formulas; drinks choices do not create orders. No standalone price is assigned.</p>':
  '<p class="package-note">Gold, Diamond and Platinum choices come from the supplied 2026 PDF. Final selection-count interpretation, rates and off-package substitutions must be confirmed by Admin before auto-validation or invoicing.</p>';
 const tableEditor=packageSection==="soft"?
  '<section class="package-table-additions"><div class="package-table-head"><h3>Additional table drinks · Mixers & Soft Drinks</h3>'+
   button("+ Add table drink","add-table-drink")+'</div>'+
   '<p class="muted">Add soft drinks, mixers, juices or water on the tables even when not included in the standard table-drinks list. Enter an operational note for each item. Matched Product IDs sync to the Drinks PO review. Unmapped items remain drafts.</p>'+
   (packageProductsError?'<p class="notice warning">Product lookup: '+html(packageProductsError)+' '+button("Retry","refresh-package-products")+'</p>':"")+
   '<div id="package-table-rows">'+(stored.tableAdditions||[]).map(tableDrinkEditorRow).join("")+'</div></section>':"";
 const notes=field("notes","Session Bar instruction / client choice notes",stored.notes||"","text",'maxlength="1200"');
 const savedGroups=selectionGroups(stored.tier,stored.base);
 const savedNames=Object.entries(stored.selected||{}).flatMap(([key,names])=>{
  const group=savedGroups.find(g=>g.id===key);
  return names.map(name=>(group?.label||key)+": "+name);
 });
 for(const c of stored.cocktails||[])savedNames.push("Cocktail: "+c);
 for(const m of stored.mocktails||[])savedNames.push("Mocktail: "+m);
 for(const x of stored.tableAdditions||[])savedNames.push("Table "+x.session+": "+x.name+" · "+x.quantityPerTable+" "+x.unit+"/table · "+x.note+(x.productId?" · Product #"+x.productId:" · NEEDS PRODUCT MATCH"));
 const clientInvitePanel='<section class="package-invitation-panel"><div class="package-table-head"><h3>Send for client selection</h3>'+
  (editable?button("Send selection invitation","send-package-invite"):"")+'</div>'+
  '<p class="muted">Client choices are proposals until reviewed by the planner. Approved selections update the Event Sheet package data and flag linked Drinks PO demand for review.</p>'+
  (inviteError?'<p class="notice warning">'+html(inviteError)+'</p>':"")+
  (invitesFor!==e.id?'<p class="muted">Loading invitation status…</p>':
   packageInvites.length?packageInvites.map(i=>'<div class="package-invite-row"><span>'+html(i.recipient_email)+
     ' · '+html(i.status)+' · Expires '+html(new Date(i.expires_at*1000).toLocaleString("en-GB"))+
     (i.sent_at?' · Email sent':" · Email not confirmed")+'</span>'+
     (i.status==="pending_review"&&editable?button("Review choices","review-package-invite",i.id):"")+
     (["active","pending_review","rejected"].includes(i.status)&&editable?button("Revoke","revoke-package-invite",i.id):"")+
     '</div>').join(""):'<p class="muted">No client invitations created for this event.</p>')+'</section>';
 const listing='<div class="package-linked-preview"><h3>Event Sheet · Bar selection draft</h3>'+
  '<p><strong>'+html(packageSession)+'</strong> · '+html(stored.base||"No drinks")+(stored.alcohol?' · '+html(tierFor(stored.tier)?.display_name||"Alcohol package (tier unspecified)"):"")+'</p>'+
  '<p>'+html(savedNames.join(" · ")||"No confirmed drink choices saved yet.")+'</p>'+
  (stored.notes?'<p>'+html(stored.notes)+'</p>':"")+
  '<p class="muted">Illustrative saved-data preview only. Final Event Sheet printing and product-level PO sync require the separate Event Workspace integration and reviewer approval.</p></div>';
 return header+categoryNav+scope+
  '<form id="drinks-package-form" class="drinks-package-form">'+
   (packageSection==="soft"?softModes:tierModes)+summary+notice+groups+cocktailInputs+tableEditor+
   '<div class="package-editor-footer">'+notes+
   '<div class="tools"><button type="submit" class="primary"'+(editable?"":" disabled")+'>Save session choices as draft</button>'+
   button("Open event","event",e.id)+'</div>'+
   '</div></form>'+clientInvitePanel+listing;
}
function saveDrinksPackageDraft(form){
 const e=event(packageEventId);
 if(!e||!canEditEvent(e))throw Error("You cannot edit this event.");
 const input=new FormData(form);
 const prev=e.drinkPackages?.[packageSession]||{base:"No drinks",alcohol:false,selected:{}};
 const base=packageSection==="soft"?(softPreviewBase||val(input,"softBase")||"No drinks"):prev.base||"No drinks";
 const chosenAlcohol=packageSection==="alcohol"?(alcoholPreviewTier===null?val(input,"alcoholTier"):alcoholPreviewTier):(prev.tier||"");
 const tier=chosenAlcohol==="__legacy__"?"":chosenAlcohol;
 const alcohol=packageSection==="alcohol"?(chosenAlcohol==="__legacy__"||Boolean(chosenAlcohol)):prev.alcohol===true;
 const selected={...(prev.selected||{})};
 const softKeys=["fizzy","water","juices","mixers"];
 for(const key of Object.keys(selected))if(packageSection==="soft"?softKeys.includes(key):!softKeys.includes(key))delete selected[key];
 for(const group of selectionGroups(tier,base)){
  if(packageSection==="soft"?!softKeys.includes(group.id):softKeys.includes(group.id))continue;
  const values=input.getAll("package-choice-"+group.id).map(String);
  if(values.length)selected[group.id]=values;
 }
 const cocktails=packageSection==="alcohol"?(val(input,"cocktails")?val(input,"cocktails").split(",").map(x=>x.trim()).filter(Boolean):[]):prev.cocktails||[];
 const mocktails=packageSection==="alcohol"?(val(input,"mocktails")?val(input,"mocktails").split(",").map(x=>x.trim()).filter(Boolean):[]):prev.mocktails||[];
 const selectedProductIds={};
 for(const group of selectionGroups(tier,base)){
  if(packageSection==="soft"?!softKeys.includes(group.id):softKeys.includes(group.id))continue;
  group.options.forEach((name,i)=>{
   if(!(selected[group.id]||[]).includes(name))return;
   const productId=val(input,"package-map-"+group.id+"-"+i);
   if(productId)selectedProductIds[group.id+"|"+name]=productId;
  });
 }
 for(const [key,id] of Object.entries(prev.selectedProductIds||{})){
  const group=key.split("|")[0];
  if((packageSection==="soft"?!softKeys.includes(group):softKeys.includes(group))&&(selected[group]||[]).includes(key.slice(group.length+1)))selectedProductIds[key]=id;
 }
 const tableAdditions=packageSection==="soft"?
  [...form.querySelectorAll("[data-table-drink-row]")].map(node=>{
   const get=name=>node.querySelector('[name="'+name+'"]')?.value||"";
   const product=packageProducts.find(p=>p.id===get("tableProductId"));
   return {id:get("tableRowId"),productId:get("tableProductId"),category:product?.category||get("tableCategory"),
    name:product?.name||get("tableName"),session:get("tableSession"),unit:get("tableUnit"),
    quantityPerTable:get("tablePerTable"),tableCount:get("tableCount"),replenishment:get("tableReplenishment"),
    hall:get("tableHall"),note:get("tableNote")};
  }):prev.tableAdditions||[];
 const entry=normalisePackageEntry({base,alcohol,tier,entryMode:"manual",selected,selectedProductIds,cocktails,mocktails,tableAdditions,notes:val(input,"notes")},packageSession);
 e.drinkPackages={...(e.drinkPackages||{}),[packageSession]:entry};
 E.markChange(e,true);
 softPreviewBase="";alcoholPreviewTier="";
 return store("Drinks package choices saved as a draft for "+eventLabel(e)+" · "+packageSession+".",false);
}

const SPECIAL_TYPES=["Food","Drink","Cocktail","Mocktail"];
function specialRequestsView(){
 const all=sortPlanningEvents(state.events.filter(e=>!e.deleted));
 if(!all.some(e=>e.id===specialEventId))specialEventId=all[0]?.id||"";
 const active=event(specialEventId),ops=role==="OPM";
 const requestable=active&&canEditEvent(active);
 const statusOptions=["All","Pending Ops","Needs details","Master update needed","Awaiting Menu Studio","Ready for PO review","Rejected"];
 const requests=all.flatMap(e=>(e.menuRequests||[]).map(r=>({...r,event:e})))
  .filter(r=>(ops||r.event.id===specialEventId)&&(specialStatus==="All"||r.status===specialStatus))
  .sort((a,b)=>b.updatedAt-a.updatedAt);
 const eventOptions=all.map(e=>[e.id,dateText(e.date,true)+" · "+eventLabel(e)]);
 const controls='<div class="bar"><div><h1>Out-of-Menu Requests</h1><p class="muted">Food · Drinks · Cocktails · Mocktails · Ops verification before master mapping and purchase orders</p></div>'+
   '<div class="tools">'+button("Weekly Planning","tab","Plan")+button("Drinks Packages","tab","Packages")+'</div></div>'+
   '<div class="package-scope">'+select("specialEvent","Event",eventOptions,specialEventId,'data-special-event="1"')+
   select("specialStatus","Status filter",statusOptions,specialStatus,'data-special-status="1"')+
   '<p class="package-scope-help">Requests stay linked to the same event and meal session. Client requests are recorded by the planner until the secure Event Workspace client-link module is implemented.</p></div>';
 if(!active)return controls+'<p class="notice">No assigned events available.</p>';
 const formPanel=requestable?
   '<form id="special-request-form" class="drinks-package-form special-request-editor">'+
   '<h3>Add requested item</h3><div class="special-request-fields">'+
   select("category","Category",SPECIAL_TYPES,"Food")+
   select("session","Meal / bar session",(active.sessions||[]).map(x=>[x.name,x.name]),active.sessions?.[0]?.name)+
   field("name","Item name","","text",'maxlength="120" required placeholder="Requested dish or drink"')+
   select("source","Requested by",[["Planner","Planner"],["Client request recorded by planner","Client (recorded by planner)"]],"Client request recorded by planner")+
   field("course","Course / station (optional)","","text",'maxlength="65"')+
   field("quantityNote","Requested quantity or servings (optional)","","text",'maxlength="240"')+'</div>'+
   '<label class="special-request-long">Description / preparation instructions (required)<textarea name="description" rows="2" maxlength="1200" required placeholder="Ingredients, flavour, presentation, preparation or service requirements"></textarea></label>'+
   '<label class="special-request-long">Allergen or dietary note (unverified)<textarea name="allergenNote" rows="2" maxlength="240" placeholder="Client statements only — Ops and Menu Studio must verify"></textarea></label>'+
   '<div class="tools"><button class="primary" type="submit">Submit to Operations</button></div>'+
   '<p class="muted">Submitting does not add a product, create a recipe, change verified allergens or generate a PO. Operations must review and match the item first.</p></form>':
   '<p class="notice">You have view-only access to this event.</p>';
 const rows=requests.map(r=>{
  const direct=r.category==="Food"?"Menu Studio":"Products / Recipe Book";
  const mapped=r.masterRef?'<small>Master: '+html(r.masterType+" · "+r.masterRef)+'</small>':"";
  return '<tr><td>'+html(dateText(r.event.date))+' · '+html(r.event.no||"—")+'<small>'+html(r.event.id===specialEventId?"Selected event":"Other event")+'</small></td>'+
   '<td><strong>'+html(r.name)+'</strong><small>'+html(r.category+" · "+r.session+(r.course?" · "+r.course:""))+'</small><small>'+html(r.description)+'</small></td>'+
   '<td>'+flag(r.status)+(r.opsNote?'<small>'+html(r.opsNote)+'</small>':"")+mapped+'</td>'+
   '<td>'+html(direct)+'</td><td>'+(ops?button("Ops review","special-review",r.event.id+"|"+r.id):"View status")+'</td></tr>';
 }).join("");
 return controls+formPanel+
  '<section class="panel"><h2>'+(ops?"Operations review queue":"Requests for selected event")+
  ' <small>· '+requests.length+'</small></h2>'+
  '<p class="muted">Review, match an existing master, or create/update Products or the Recipe Book before marking beverage requests PO-ready. Food items require Menu Studio review and allergen verification.</p>'+
  table(["Event","Requested item","Progress","Master destination","Action"],rows||empty("No requests match this filter.",5))+
  (ops?'<div class="tools">'+button("Open Recipe Book","special-recipes")+button("Open Product Administration","special-products")+button("Open Menu Studio for food","special-menu-studio")+'</div>':"")+'</section>';
}
async function submitSpecialRequest(form){
 const e=event(specialEventId);
 if(!e||!canEditEvent(e))throw Error("You cannot submit requests for this event.");
 const d=new FormData(form),entry=Object.fromEntries([...d].map(([k,v])=>[k,String(v)]));
 await api("/api/planning/menu-requests",{revision,eventId:e.id,...entry},"POST");
 load(await api(),state.selected);render();say("Item submitted to Operations for review.");
 changes?.postMessage("planning-updated");
}
function reviewSpecialRequest(e,requestId){
 if(role!=="OPM")return;
 const r=(e?.menuRequests||[]).find(x=>x.id===requestId);
 if(!r)return;
 const actions=[
  ["needs-details","Request more details"],["master-update","Create or update master"],...(r.category==="Food"?[["send-to-menu-studio","Send to Menu Studio review"]]:[["verify","Confirm mapped master / PO-ready"]]),["reject","Reject request"]
 ];
 const type=r.category==="Food"?"Menu Studio dish":r.category==="Drink"?"Product":"Recipe";
 form("Ops review · "+r.name,
  '<div class="panel"><strong>'+html(r.category+' · '+r.session)+'</strong><p>'+html(r.description)+'</p>'+
  '<p>Requested by: '+html(r.source)+' · Current: '+html(r.status)+'</p>'+
  (r.allergenNote?'<p><strong>Unverified dietary note:</strong> '+html(r.allergenNote)+'</p>':"")+'</div>'+
  fields(select("decision","Decision",actions,"master-update")+
   select("masterType","Map to",[["","Not mapped"],["Product","Product ID"],["Recipe","Drinks Recipe Book"]],type==="Menu Studio dish"?"":type)+
   field("masterRef",r.category==="Drink"?"Verified Product ID":r.category==="Food"?"Menu Studio reference (future)":"Exact Recipe Book name",r.masterRef||"","text",'maxlength="120"'))+
  '<label>Ops decision / preparation note<textarea name="note" rows="3" maxlength="600" placeholder="Required for deferrals, master updates or rejection"></textarea></label>'+
  '<p class="muted">A verified Product ID or existing Recipe Book recipe must exist in the master before a drink is marked PO-ready. Food follows Menu Studio approval separately. No supplier order will be created here.</p>',
  async data=>{
   const payload={revision,eventId:e.id,requestRevision:r.revision,decision:val(data,"decision"),
    masterType:val(data,"masterType"),masterRef:val(data,"masterRef"),note:val(data,"note")};
   await api("/api/planning/menu-requests/"+encodeURIComponent(r.id),payload,"PATCH");
   load(await api(),state.selected);close();tab="Special Requests";render();say("Operations review recorded.");
   changes?.postMessage("planning-updated");
  },{save:"Record Ops decision"});
}
function planViewV2() {
  const p=plan(),active=viewPeriod(),periodEvents=filteredPeriodEvents(active),es=sortPlanningEvents(visiblePlanEvents(periodEvents));
  return `<div class="bar"><h1>${PMode==="month"?"Monthly":PMode==="year"?"Yearly":"Weekly"} Planning Sheet</h1><div class="tools">
    ${dateControls("Planning view")}
    ${PMode==="week"?weekShiftIcon(-1)+weekShiftIcon(1):""}
    ${allowed("plan:manage")?'<details class="plan-actions"><summary>Week options</summary><div class="tools">'+button("Change dates","edit-plan")+button("New plan","new-plan")+button("Share week","share")+button("Review booking upload","import")+'</div></details>':""}
    ${button("View report","tab","Report")}${printButton("Print planning sheet","print-planning")}
    ${role==="Finance"?button("View staffing rates","finance-rates"):""}
    ${allowed("plan:edit")||rights.add?button("+ Add / Import Event","event-entry","","primary"):""}${button("Staffing Management","tab","Staffing")}
  </div></div>
  <div class="milestones"><strong>Fri · Staffing</strong><strong>Mon · Drinks</strong><strong>Tue · Unit list</strong>
   <label><input id="show-calc" type="checkbox" ${showCalc?"checked":""}> Staff calculation</label>
   ${PMode==="week"?`<label><input id="browse-days" type="checkbox" ${browse?"checked":""}> By date</label>`:""}
   <label><input id="attention" type="checkbox" ${attention?"checked":""}> Needs attention</label></div>
  <div class="tools planning-view-switch" role="group" aria-label="Planning view">${[["overview","Overview"],["staffing","Staffing Details"],["orders","Orders & Dispatch"]].map(([id,label])=>button(label,"plan-detail",id,planDetailView===id?"primary":"secondary")).join("")}</div>
   <div class="tools compact-plan-filters">${viewFilters(true)}
  ${PMode==="month"?state.plans.filter(x=>x.start<=active.end&&x.end>=active.start).map(x=>button(dateText(x.start)+" – "+dateText(x.end),"jump-week",x.id)).join(""):""}</div>
  <details class="grid-view-options"><summary>Grid view</summary><div class="tools">${select("grid-width","Column width",widths,preferences().width,'id="grid-width" aria-label="Column width"')}${select("grid-spacing","Row spacing",spacings,preferences().spacing,'id="grid-spacing" aria-label="Row spacing"')}${button("Use admin defaults","reset-grid")}</div></details>
  ${PMode!=="week"||browse?'<p class="muted">Dashboard view is for planning. Printing retains the full planning table.</p>':""}
   ${PMode==="year"?`<section class="annual-overview" aria-label="Annual planning overview">${Array.from({length:12},(_,i)=>{const key=year+"-"+String(i+1).padStart(2,"0"),rows=periodEvents.filter(e=>e.date.startsWith(key)),pax=rows.reduce((n,e)=>n+e.sessions.reduce((a,x)=>a+Number(x.pax||0),0),0);return `<div class="annual-month"><strong>${new Intl.DateTimeFormat("en-GB",{month:"short"}).format(new Date(Date.UTC(Number(year),i,1)))}</strong><b>${rows.length}</b><span>events</span><small>${hour(pax)} guests</small></div>`;}).join("")}</section>`:""}
  ${planningDashboard(es,active)}
  <div class="${planDetailView==="overview"?"planning-print-source":"planning-detail-grid"}">${table(["Date / event","Event No","Venue / planner","Planner","PAX","Staff Nos","Bar staff","Staff calc","Actual floor hrs","Drinks","CCLG","From Unit","Linen","Ice","Furniture"],es.map(e=>{
    const s=statusRow(e,byId(state.plans,e.planId)||p),v=E.venueFor(state,e),other=e.planId!==p.id;
    const result=M.staffCalc(state,e),calcLabel=result.rows.length?(result.incomplete?"Needs input":hour(result.total/60)+" staff hrs"):"Set inputs";
    const actual=e.waiterShifts?.length?result.actual/60:null,staffRec=M.staffingSuggestions(state,e);
    const barReview=M.staffingReviewState(e.staffing,staffRec.bar,"bar"),floorReview=M.staffingReviewState(e.staffing,staffRec.floor,"floor");
    const barCount=M.barStaffTotal(e.staffing),bar=(barReview==="pending"?staffRec.bar.count+" suggested":barReview==="missing"?"Needs input":String(barCount));
    const barBadge=["pending","stale"].includes(barReview)?'<span class="sub badge amber">Review required</span>':"";
    return `<tr>${td(html(dateText(e.date))+button(e.no,"event",e.id,"row-title")+(other?'<span class="sub">Other plan</span>':""))}
      ${td(button(e.no,"event",e.id,"row-title"))}${td(button(v?.name||"Not set","event",e.id,"row-title")+`<span class="sub">${html(nameOf(state.people,e.plannerId))}</span>`)}
      ${td(html(nameOf(state.people,e.plannerId)))}${td(sessionPax(e))}
      ${td(sessionStaff(e)+button("Edit floor","staffing",e.id,"quiet"))}
       ${td(button(bar,"bar-staffing",e.id,"quiet")+barBadge+staffShiftSummary(e.barShifts||[]))}
      ${td(showCalc?flag(calcLabel,"staff-calc",e.id)+staffShiftSummary(result.shifts):"—","staff-calc-cell")}${td(button(actual==null||actual===""?"—":hour(actual)+" hrs","staff-calc",e.id,"quiet"))}
      ${td(orderSummary(e,"Drinks"))}${td(orderSummary(e,"CCLG"))}${td(flag(s.unit,"event-dispatch",e.id))}
       ${td(orderSummary(e,"Linen"))}${td(orderSummary(e,"Ice"))}${td(orderSummary(e,"Furniture"))}</tr>`;
  }).join("")||empty(role==="Planner"?"No assigned events match this view.":"No events match this view.",15),"weekly compact-weekly "+planDetailView+"-view")}</div>
  <div class="legend" aria-label="Status key">${["Overdue","Needs review","Awaiting confirmation","Confirmed","Not required"].map(x=>flag(x)).join("")}</div>`;
}
function bookingV2(e,k) {
  const b=e.bookings[k];if(!b)return;
  const type=M.supplierType(k), title=`${k==="CCG"?"CCLG PO":k} · ${eventLabel(e)}`, profile=profileHTML(E.venueFor(state,e));
  const explicit=b.userSet||b.status!=="Not required",current=explicit?b.status:M.bookingDefault(state,e,k);
  const note=k==="Furniture"?"Furniture uses a separate supplier and PO. Dry Hire venues do not provide CCLG or furniture.":k==="Linen"?"Linen uses the assigned CCLG supplier by default but keeps its own PO status. Change supplier to override.":k==="Ice"?"Choose Warehouse / Unit, Venue provided or an ICE supplier. Unit ice is dispatched without a warehouse stock count.":"Check the venue facilities and select the CCLG supplier.";
  const choices=[["","No supplier"],...(k==="Ice"?[["Warehouse / Unit","Warehouse / Unit"],["Venue provided","Venue provided"]]:[]),...(k==="Linen"?[["__inherit__","Use CCLG supplier (default)"]]:[]),...M.contactsFor(state,type).map(x=>[x.name,x.name])];
  if(b.supplier&&!choices.some(x=>x[0]===b.supplier))choices.push([b.supplier,b.supplier+" (saved)"]);
  if(!canEditEvent(e)){show(title,`<p>${flag(bookingLabel(e,k))} · ${html(b.supplier||"No supplier assigned")}</p>${profile}<p>${html(note)}</p>`);return;}
  const unitBody=k==="CCG"&&allowed("unit:manage")&&(e.cclg?.finalised||e.cclg?.deliveries?.length)?'<p class="notice">This event’s Unit items come from its saved CCLG PO. Edit the CCLG PO to update the dispatch list.</p>':k==="CCG"&&allowed("unit:manage")?`<h3>CCLG items to send from Unit</h3><div id="ccg-entries">${(e.ccgUnit||[]).map(extraRow).join("")}</div>${button("+ Add Unit item","add-ccg-unit")}`:"";
  form(title,fields(select("status","Booking status",workflowOptions("booking",current),current)+select("supplier","Supplier · "+type,choices,k==="Linen"&&!b.supplierOverridden?"__inherit__":b.supplier)+(k==="Ice"?field("iceQty","Ice bags to dispatch from Unit",b.unitQty||"","number",'min="0" max="100000" step="1"'):""))+
    profile+`<p class="muted">${html(note)}</p>`+unitBody,f=>{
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
function staffShiftRow(shift={},kind="floor"){
  const isBar=kind==="bar",prefix=isBar?"barShift":"shift";
  const breakMinutes=shift.breakMinutes??(shift.breakStart||shift.breakEnd?M.actualShift(shift).breakMinutes:0);
  return `<div class="entry panel shift-row">${fields(field(prefix+"Label",isBar?"Bar shift":"Shift",shift.label||(isBar?"Bar staff shift":"Floor-waiter shift"),"text",'maxlength="65"')+
    field(prefix+"Count",isBar?"Actual bar staff":"Actual floor waiters",shift.count??"","number",'min="0" max="1000" step="1" required')+
    field(prefix+"Start",isBar?"Bar start":"Start",shift.start||"","time","required")+field(prefix+"End",isBar?"Bar finish":"End",shift.end||"","time","required")+
    field(prefix+"BreakMinutes",isBar?"Bar break duration (minutes)":"Break duration (minutes)",breakMinutes,"number",'min="0" max="1439" step="1"')+
     select(prefix+"Agency","Agency for this shift",[["","Primary agency"],...lookup(state.teams)],shift.agencyId||""))}${button("Remove shift","remove-entry")}</div>`;
}
function staffShifts(f,kind="floor"){
  const prefix=kind==="bar"?"barShift":"shift";
  return f.getAll(prefix+"Label").map((label,i)=>{
    const value=key=>String(f.getAll(prefix+key)[i]||"");
    return {label:String(label).trim()||(kind==="bar"?"Bar staff shift":"Floor-waiter shift"),count:value("Count")===""?NaN:Number(value("Count")),start:value("Start"),end:value("End"),breakMinutes:Number(value("BreakMinutes")||0),agencyId:value("Agency")};
  });
}
function staffCalcPanel(e,{legacy=false}={}){
  if(rights.staffView===false)return eventDetails(e);
  const s=e.staffing,c=e.calc||{},p=E.venueFor(state,e),eventTimes=globalThis.WeeklyImport.eventTimes;
  const title="Staffing Planner · "+eventLabel(e),roles=E.staffRoles(s),timingFields=Object.entries(eventTimes);
  const header=`<div id="staff-calc-result" tabindex="-1" aria-live="polite"><strong>${html(p?.name||"Venue not set")}</strong> · ${html(dateText(e.date,true))} · ${html(e.sessions.map(row=>row.name+" "+row.pax+" guests").join(" / "))}</div>`;
  const times=timingFields.filter(([key])=>key==="arrivalTime"?e.arrivalTime:c[key]).map(([key,label])=>`<span><strong>${html(label)}</strong> ${html((key==="arrivalTime"?e.arrivalTime:c[key])==="00:00"&&key==="eventFinish"?"00:00 next day":key==="arrivalTime"?e.arrivalTime:c[key])}</span>`).join("");
  const timingSummary=times?`<div class="legend">${times}</div>`:"";
  const suggestionMarkup=(preview,staged={})=>{
    return Object.entries(preview).map(([kind,r])=>{
      const label=kind==="bar"?"Bar Staff":"Floor Staff",review=M.staffingReviewState(s,r,kind);
      const formula=kind==="bar"?(r.pax?r.pax+" evening guests":"No evening guest count"):(r.rows||[]).map(row=>row.name+" "+row.staff).join(" · ");
      const stateLabel=staged[kind]?.source==="manual"||staged[kind]?.basis===r.basis?"Reviewed · save to apply":review==="confirmed"?"Formula count confirmed":review==="set"?"Saved count kept · confirm before replacing it":review==="stale"?"Previously confirmed formula changed · review required":"Review and confirm before use";
      const detail=r.count==null?(kind==="bar"?(r.pax?"Enter a manual Bar Staff count above the upper guest limit.":"Add an evening guest count or enter Bar Staff manually."):(r.missing||[]).join(" ")):r.count+" suggested · "+formula+". "+stateLabel+".";
      return `<p class="${review==="confirmed"||staged[kind]?.source==="manual"||staged[kind]?.basis===r.basis?"muted":"notice warning"}"><strong>${label} · ${r.count==null?"Needs input":"Formula suggestion"}</strong> ${html(detail)}
      ${canEditEvent(e)&&r.count!=null&&review!=="confirmed"?`<button type="button" data-confirm-count="${kind}">Use and confirm ${label} count</button>`:""}
      ${canEditEvent(e)&&review==="stale"?`<button type="button" data-manual-count="${kind}">Keep ${label} count as manual</button>`:""}</p>`;
    }).join("");
  };
  const shiftTable=rows=>table(["Shift","Staff","Shift times","Break (mins)","Hours"],rows.map(x=>`<tr>${td(html(x.label))}${td(x.count)}${td(html(x.start+"–"+x.end))}${td(M.actualShift(x).breakMinutes)}${td(hour(M.actualShift(x).minutes/60))}</tr>`).join("")||empty("No shifts recorded.",5));
  if(!canEditEvent(e)){
    const rates=role==="Finance"?table(["Agency contact","Role","Hourly rate","Single shift","Double shift"],
     state.staffRecords.filter(x=>x.id===s.managerId||Object.values(s.assignments||{}).includes(x.id)||s.teamId&&(x.agencyId===s.teamId||x.agency&&M.norm(x.agency)===M.norm(agencyName(s))))
      .map(x=>`<tr>${td(html(x.name))}${td(html(x.role))}${td(displayMoney(x.rate))}${td(displayMoney(x.singleShiftRate))}${td(displayMoney(x.doubleShiftRate))}</tr>`).join("")||empty("No applicable rates are recorded.",5)):"";
    show(title,header+timingSummary+rates+`<p>${flag(s.status)} · ${html(agencyName(s)||"No staffing agency assigned")}</p>`+
      table(["Role","Required","Assigned"],roles.filter(k=>E.staffCount(s,k)||E.staffAssignment(s,k)).map(k=>`<tr>${td(html(k))}${td(E.staffCount(s,k))}${td(html(nameOf(state.staffRecords,E.staffAssignment(s,k))))}</tr>`).join("")||empty("No staffing roles recorded for this event.",3))+
      suggestionMarkup(M.staffingSuggestions(state,e))+"<h3>Floor Staff shifts</h3>"+shiftTable(e.waiterShifts||[])+"<h3>Bar Staff shifts</h3>"+shiftTable(e.barShifts||[]));
    return;
  }
  const check=(key,label,active)=>`<label><input type="checkbox" name="${key}" ${active?"checked":""}> ${html(label)}</label>`;
  const configFrom=f=>({...c,...Object.fromEntries(timingFields.filter(([key])=>key!=="arrivalTime").map(([key])=>[key,val(f,key)])),
   tableService:f.has("tableService"),lunchBuffet:f.has("lunchBuffet"),guestsPerTable:val(f,"guestsPerTable"),tables:val(f,"tables")});
  const staged={};
  const shifts=(kind,rows)=>`<section><h3>${kind==="bar"?"Bar Staff":"Floor Staff"} shifts</h3><p>Planned labour <strong id="${kind==="bar"?"bar-actual":"waiter-actual"}">—</strong></p>
    <div id="${kind==="bar"?"bar-shifts":"waiter-shifts"}">${rows.map(row=>staffShiftRow(row,kind)).join("")}</div>
    ${button(kind==="bar"?"+ Add bar shift":"+ Add shift","add-staff-shift",e.id+"|"+kind)}</section>`;
  form(title,header+timingSummary+'<div class="staff-planner-columns"><section class="staff-planner-suggested"><h3>Calculation inputs & suggestions</h3>'+
    '<details open><summary>Event timings and calculation settings</summary>'+fields(timingFields.filter(([key])=>key!=="arrivalTime")
      .map(([key,label])=>field(key,label,c[key]||"","time")).join(""))+
    `<div class="checks">${check("tableService","Table service",c.tableService)}${check("lunchBuffet","Lunch buffet",c.lunchBuffet!==false)}</div>`+
    fields(select("guestsPerTable","Guests per table",[12,10],c.guestsPerTable||12)+field("tables","Actual tables · optional",c.tables??"","number",'min="1" step="1"'))+
    '</details><div id="staff-suggestions" aria-live="polite">'+suggestionMarkup(M.staffingSuggestions(state,e))+'</div>'+
     '<h3>Specialist timing suggestions</h3><div id="specialist-suggestions">'+table(["Role","Staff","Suggested time"],specialistSuggestion(e),"compact-matrix")+'</div></section><section class="staff-planner-actual"><h3>Actual staffing and shift updates</h3>'+staffingControls(e)+
    `<div class="waiter-columns">${shifts("floor",e.waiterShifts||[])}${shifts("bar",e.barShifts||[])}</div><h3>Specialist working times · editable</h3><div class="specialist-shift-list">${M.specialistRoles.map(role=>specialistRow(e,role)).join("")}</div></section></div>`+
    '<p class="muted">Formula counts are suggestions until confirmed. Add another shift only for staff working different hours. Breaks are entered as minutes. Overnight shifts are supported.</p>',async f=>{
      const floor=staffShifts(f),bar=staffShifts(f,"bar");[...floor,...bar].forEach(M.actualShift);
      const calc=configFrom(f),suggestions=M.staffingSuggestions(state,{...e,calc});
      const countReview={...s.countReview},counts=Object.fromEntries(roles.map((k,i)=>[k,E.quantity(val(f,"staff"+i))]));
      for(const [kind,key] of Object.entries(M.staffingRoles)){
        const raw=val(f,"staff"+roles.indexOf(key));
        if(staged[kind]){
          if(staged[kind].source==="formula"&&(staged[kind].basis!==suggestions[kind].basis||counts[key]!==suggestions[kind].count))throw Error("A staffing suggestion has changed. Review the headcount again.");
          countReview[kind]=staged[kind];
        }else if(raw==="")delete countReview[kind];
        else if(counts[key]!==E.staffCount(s,key)||!countReview[kind]&&counts[key]===0)countReview[kind]={source:"manual"};
      }
      const managerAssignments=f.getAll("additionalManagerId").map((managerId,i)=>({managerId:String(managerId),managerShift:String(f.getAll("additionalManagerShift")[i]||"Single")})).filter(m=>m.managerId);
       const managerIds=[val(f,"manager"),...managerAssignments.map(m=>m.managerId)].filter(Boolean);
       if(new Set(managerIds).size!==managerIds.length)throw Error("The same Event Manager cannot be assigned twice.");
       const specialties=f.getAll("specialRole").map((role,i)=>{
        const count=counts[role]||0,start=String(f.getAll("specialStart")[i]||""),end=String(f.getAll("specialEnd")[i]||"");
        if(!count||!start||!end)return null;
        const item={role:String(role),count,start,end,breakMinutes:Number(f.getAll("specialBreak")[i]||0)};
        M.actualShift(item);return item;
       }).filter(Boolean);
       e.calc=calc;e.waiterShifts=floor;e.barShifts=bar;e.specialShifts=specialties;
      e.staffing={...s,teamId:val(f,"agency"),managerId:val(f,"manager"),managerShift:val(f,"managerShift"),managerAssignments,status:val(f,"status"),counts,countReview,
        assignments:Object.fromEntries(roles.map((k,i)=>[k,val(f,"assignment"+i)]).filter(([,v])=>v))};
      if(!legacy)return store("Staffing updated.");
      $("staff-calc-result").textContent="Calculating and saving…";
      if(await store("Staffing updated.",false)){staffCalcPanel(event(e.id),{legacy});const out=$("staff-calc-result");out.prepend(Object.assign(document.createElement("p"),{textContent:"Calculation saved."}));out.focus();}
    },{save:legacy?"Calculate and save":"Save staffing",extra:button("Upload event sheet","event-sheet",e.id)});
  const frm=$("active-form");bindStaffingControls(frm);refreshStaffLabour(frm);
  const current=()=>M.staffingSuggestions(state,{...e,calc:configFrom(new FormData(frm))});
  const refresh=()=>{
    $("staff-suggestions").innerHTML=suggestionMarkup(current(),staged);
    const candidate={...e,calc:configFrom(new FormData(frm))};
    $("specialist-suggestions").innerHTML=table(["Role","Staff","Suggested time"],specialistSuggestion(candidate),"compact-matrix");
   };
  frm.addEventListener("click",ev=>{
    const override=ev.target.dataset.manualCount;
    if(Object.hasOwn(M.staffingRoles,override)){
      staged[override]={source:"manual"};refresh();frm.querySelector('[data-role-count="'+override+'"]').focus();return;
    }
    const kind=ev.target.dataset.confirmCount;if(!Object.hasOwn(M.staffingRoles,kind))return;
    const r=current()[kind];if(r.count==null)return;
    frm.querySelector('[data-role-count="'+kind+'"]').value=r.count;
    staged[kind]={source:"formula",basis:r.basis};refresh();
    frm.querySelector('[data-role-count="'+kind+'"]').focus();
  });
  frm.addEventListener("input",ev=>{
    if(ev.target.dataset.roleCount){delete staged[ev.target.dataset.roleCount];refresh();}
    else if(["tableService","lunchBuffet","guestsPerTable","tables","receptionStart","canapeStart","dessertEnd","dinnerFinish","barClose","eventFinish"].includes(ev.target.name))refresh();
    refreshStaffLabour(frm);
  });
}
function refreshStaffLabour(frm){
  for(const [kind,target] of [["floor","waiter-actual"],["bar","bar-actual"]]){
    const shown=$(target);if(!shown||!frm)return;
    const rows=staffShifts(new FormData(frm),kind);
    try{shown.textContent=rows.length?hour(rows.reduce((sum,row)=>sum+M.actualShift(row).minutes,0)/60)+" hrs":"—";}catch(e){shown.textContent=e.message;}
  }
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
  const actions=deleted?'<p class="notice warning">Restore the linked draft in Stored POs before reopening it.</p>':e.po?`<div class="actions">${button("Open saved PO as-is","po-saved",e.id)}${e.po.status==="Draft"?button("Confirm current PO for Unit","unit-confirm",e.id):""}</div>`:"";
  form(title,text+actions+
    table(["Session","Drinks package","Alcohol Package"],slots.map((k,i)=>`<tr>${td(html(k))}${td(k==="Reception"?"Choose recipes in Build PO":`<select name="pkg${i}" aria-label="${html(k)} drinks">${options(levels,selected(k).base)}</select>`)}
     ${td(`<input name="alc${i}" aria-label="${html(k)} alcohol" type="checkbox" ${selected(k).alcohol?"checked":""}>`)}</tr>`).join(""))+
    fields(select("supplier","Drinks supplier",[["","Unassigned"],...M.contactsFor(state,"DRINKS").map(x=>[x.name,x.name]),...(e.drinkSupplier&&!M.contactsFor(state,"DRINKS").some(x=>x.name===e.drinkSupplier)?[[e.drinkSupplier,e.drinkSupplier+" (saved)"]]:[])],e.drinkSupplier)+
      select("order","Order status",workflowOptions("order",e.drinkOrder||"To order"),e.drinkOrder||"To order"))+
    (allowed("unit:manage")?`<h3>Additional warehouse accessories</h3><p class="muted">Add thalis, katoris, ramekins, jugs and other items for the Blue Zone Unit list.</p><div id="extra-entries">${e.extras.map(extraRow).join("")}</div>${button("+ Add accessory","add-extra")}`:"")+
    '<p class="muted">Choose the packages, then save and open Build PO with the event details and selections filled in. Breakfast and Lunch share a package. Choose individual drinks and service options in Build PO. Opening the builder does not save or send a PO. Supplier and order status are planning records only.</p>',async(f,submitter)=>{
      const order=val(f,"order"),supplier=val(f,"supplier");
      if(["Order sent","Confirmed"].includes(order)&&!supplier)throw Error("Choose a drinks supplier before marking the order sent or confirmed.");
      e.drinkPackages={...(e.drinkPackages||{}),...Object.fromEntries(slots.map((k,i)=>[k,{...(e.drinkPackages?.[k]||{}),base:k==="Reception"?(e.drinkPackages?.Reception?.base||"No drinks"):val(f,"pkg"+i),alcohol:f.has("alc"+i)}]))};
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
  if(preferred?!canEditEvent(preferred):!allowed("plan:edit")&&!rights.add)return;
  const W=globalThis.WeeklyImport;
  inlineEventPanel("Upload / Merge Event Sheet",'<p>Select the planner’s Word event sheet. Review extracted values before creating or updating an event.</p>'+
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
      // A new event can be created from the same upload, but only with a known venue,
      // explicit field review and the existing create permission.
      const venue=state.venues.find(v=>!v.temporary&&M.norm(v.name)===M.norm(sheet.venue));
      const createAllowed=rights.add===true&&Boolean(venue);
      const makeNew=()=>{
        // Preview construction must not mutate plans or existing events.
        const planId=E.planForDate(state.plans,sheet.date)?.id||plan().id;
        const draft=E.blankEvent(uid("event-"),planId,sheet.date,state.workflow);
        draft.date=sheet.date;draft.venueId=venue.id;draft.planId=planId;
        return draft;
      };
      if(!matches.length&&!createAllowed){
        view.innerHTML=about+'<p class="notice warning">No editable event matches this date, venue and reference. Nothing was saved. To add one, choose Add event manually and verify the venue in Planning first.</p>'+
          (rights.add?button("Add event manually","add-event","","primary"):"");
        return;
      }
      const matchingChoice=matches.find(e=>e.id===preferred?.id)?.id||(!preferred&&matches.length===1?matches[0].id:createAllowed&&!matches.length?"new":"");
      const choices=[["","Choose event / action"],...matches.map(e=>[e.id,eventLabel(e)+(e.title?" · "+e.title:"")]),...(createAllowed?[["new","Create NEW event at "+venue.name+" · "+sheet.date]]:[])];
      view.innerHTML=about+(matches.length?"":'<p class="notice warning">No matching event found. Review the new-event option and its proposed fields before saving.</p>')+
        fields(select("sheet-event","Choose an event to merge or create",choices,matchingChoice,'id="event-sheet-target"'))+
        '<div id="event-sheet-changes"></div>';
      const target=$("event-sheet-target"),changes=$("event-sheet-changes");
      const update=()=>{
        const chosen=target.value==="new"&&createAllowed?makeNew():event(target.value);
        if(!chosen){changes.textContent="Choose an event to preview the extracted changes.";return;}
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
        changes.innerHTML='<form id="event-sheet-merge"><p><strong>'+html(target.value==="new"?"Create a new Event Sheet":"Merge into the selected event")+'</strong> · '+html(sheet.venue)+' · '+html(dateText(sheet.date,true))+'</p><p>Review extracted values. Select which ones to save; unselected values will not be applied.</p>'+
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
            const creating=target.value==="new";
            if(creating&&!createAllowed)throw Error("New-event creation is not permitted.");
            const current=creating?makeNew():event(target.value);
            if(!current||!creating&&!W.eventSheetMatches(state,sheet).some(e=>e.id===current.id))
              throw Error("Choose a matching event again.");
            if(creating&&W.eventSheetMatches(state,sheet).some(e=>e.date===sheet.date&&e.venueId===venue.id&&(!sheet.reference||M.norm(e.no)===M.norm(sheet.reference))))
              throw Error("An event may now match this upload. Reopen the file and review the latest records.");
            const formData=new FormData(form),approved=Object.fromEntries(formData.getAll("apply").map(k=>[k,val(formData,k)]));
            const merged=W.mergeEventSheet(current,sheet,approved);
            if(!merged.changed)throw Error("Select at least one change to apply.");
            if(creating){
              merged.event.planId=E.datePlan(state,sheet.date,[...state.events.map(e=>e.date),sheet.date],uid).id;
              state.events.push(merged.event);
              if(role!=="Planner")M.autoNumbers(state);
            }else state.events[state.events.indexOf(current)]=merged.event;
            state.selected=merged.event.planId;
            if(await store((creating?"Event created from reviewed sheet: ":"Event sheet merged into ")+eventLabel(merged.event)+".")){
              $("inline-event-editor")?.remove();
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
  if(!allowed("plan:manage"))return;
  show("Import bookings · Review first",`<p>Choose an Excel booking export. Include <strong>Event Date</strong> and <strong>Venue</strong> headers. Correct missing or unmatched data and confirm the meal guest counts before approving each row.</p>
    <div class="panel">${field("booking-file","Booking workbook or CSV","","file",'id="booking-file" accept=".xlsx,.csv,.tsv"')}<div id="workbook-tabs"></div><div id="import-preview"></div></div>
    <p class="muted">This reads the file in your browser. No CaterSOFT credentials or live access are required.</p>`);
  $("booking-file").addEventListener("change",async ev=>{
    const f=ev.target.files[0];if(!f)return;
    const spot=$("import-preview");spot.textContent="Reading booking rows…";
    try{
      const sheets=await globalThis.WeeklyImport.load(f);
      if(!spot.isConnected)return;
      const ready=sheets.map((sheet,i)=>{try{return {i,sheet,rows:M.importRows(state,sheet)};}catch{return null;}}).filter(Boolean);
      if(!ready.length)throw Error("No worksheet has recognised Event Date and Venue headers.");
      const details=sheets.map((sheet,i)=>({sheet,i,rows:M.supplementalRows(sheet)})).filter(s=>s.rows.length);
      const tabs=$("workbook-tabs");
      tabs.innerHTML=select("worksheet","Bookings worksheet",ready.map(x=>[x.i,x.sheet.name]),ready[0].i)+select("details","Planner and supplier worksheet",[["","None"],...details.map(x=>[x.i,x.sheet.name])],"");
      const primary=tabs.querySelector('[name="worksheet"]'),secondary=tabs.querySelector('[name="details"]');
      const refresh=()=>{
       for(const opt of secondary.options)opt.disabled=opt.value===primary.value;
       if(secondary.selectedOptions[0]?.disabled)secondary.value="";
       renderImport(M.reconcileImport(state,ready.find(x=>String(x.i)===primary.value).rows,details.find(x=>String(x.i)===secondary.value)?.rows));
      };
      tabs.addEventListener("change",refresh);refresh();
    }catch(err){if(spot.isConnected)spot.textContent=err.message;}
  });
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
    ${r.plannerText?`<p class="muted">Original planner: ${html(r.plannerText)}${r.plannerSuggestions.length?" · Suggested: "+html(r.plannerSuggestions.join(", ")):""}</p>`:""}
    ${fields(field("source-venue","Source venue",r.venueText)+
     select("venue","Match venue",[["","Choose"],...lookup(state.venues.filter(v=>!v.temporary)),["__new__","Add to venue master"],["__once__","One-time venue"]],r.venueId)+
     field("date","Event date · original "+r.dateRaw,r.date,"date")+field("hall","Hall",r.hall)+
     select("planner","Planner",[["","Unassigned"],...lookup(state.people)],r.plannerId)+
     field("title","Client / event name",r.title)+field("arrivalTime","Event arrival time",r.arrivalTime,"time")+
     select("drinkPackage","Dinner drinks package",[["","Unchanged"],...M.importPackages],r.drinkPackage)+
     supplyFields.map(([key,label,type])=>select(key,label,[["","Unchanged"],...M.contactsFor(state,type).map(x=>[x.name,x.name])],r[key])).join("")+Object.entries(r.counts).map(([k,v])=>field(k,k+" guests",v===null?"":v)).join("")+
     select("action","Decision",[["skip","Skip"],["add","Add confirmed event"],["merge","Merge into existing event"]],"skip"))}
    <p class="import-cycle muted"></p><p class="import-candidates muted"></p><label class="form-field">Existing event to merge<select name="target"></select></label>
    <label><input type="checkbox" name="separate"> I confirmed this is a separate booking if a match appears</label></section>`).join("")}
   <p id="import-error" class="notice warning" role="alert" hidden></p><div class="actions"><button type="submit" class="primary">Apply approved rows</button>${button("Cancel","close")}</div></form>`;
  const get=(box,k)=>box.querySelector(`[name="${k}"]`)?.value.trim()||"";
  const record=(box)=>{const r=rows[Number(box.dataset.importRow)];return {...r,venueText:get(box,"source-venue"),venueId:get(box,"venue"),date:get(box,"date"),
    hall:get(box,"hall"),plannerId:get(box,"planner"),title:get(box,"title"),arrivalTime:get(box,"arrivalTime"),drinkPackage:get(box,"drinkPackage"),
    ...Object.fromEntries(supplyFields.map(([key])=>[key,get(box,key)])),counts:Object.fromEntries(Object.keys(r.counts).map(k=>[k,M.pax(get(box,k))])),
    action:get(box,"action"),target:get(box,"target"),separate:box.querySelector('[name="separate"]').checked};};
  const reflect=box=>{
    const row=record(box),matches=M.duplicateCandidates(state,row);
    box.querySelector("select[name=target]").innerHTML=options([["","Choose existing event"],...matches.map(x=>[x.e.id,eventLabel(x.e)+" · "+dateText(x.e.date)+" · "+x.reason])],row.target);
    const assigned=E.planForDate(state.plans,row.date);
    box.querySelector(".import-cycle").textContent=E.parseDay(row.date)?("Planning cycle · "+range(assigned||E.autoRange(E.periodRange("Mon–Sun",row.date).start,[row.date]))):"Planning cycle pending a valid date";
    box.querySelector(".import-candidates").textContent=matches.length?"Possible matches: "+matches.map(x=>eventLabel(x.e)+" ("+x.reason+")").join(" / "):"No match found with the current values.";
  };
  const boxes=[...node.querySelectorAll(".import-row")];
  boxes.forEach(box=>{reflect(box);box.addEventListener("change",ev=>{if(ev.target.name!=="target")reflect(box);});});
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
      M.applyImport(state,requested,new FormData($("import-form")).get("import-plan"),uid);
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
    return `<h1>Planning access</h1><p class="notice">Assign an existing Standard user a planning-only role. Director can edit the planning sheet. Planner can view it. Existing Admin accounts have Operations Manager access. Remove a planning-only assignment to restore the existing Standard user permissions.</p>`+
      table(["Account","Existing role","Planning access"],state.users.map(x=>`<tr>${td(html(x.username))}${td(html(x.role))}${td(x.role==="Standard user"?`<select aria-label="Planning role for ${html(x.username)}" data-member="${html(x.id)}">${options([["","Existing PO access + view planning"],["GM","Director · planning only"],["Planner","Planner · planning only"]],x.planning_role)}</select>`:x.role==="Admin"?"Operations Manager":"No planning access")}</tr>`).join(""));
  }
  if(kind==="Staff"){
    const agencies=state.teams.map(x=>`<tr>${td(`<strong>${html(x.name)}</strong><div class="muted">${html(x.mailGroup||"Email not set")}</div>`)}${td(html(x.roles?.join(", ")||"All roles"))}${td(button("Edit","edit-register","Agency|"+x.id))}</tr>`).join("");
    const independent=state.staffRecords.filter(x=>!x.agencyId&&!x.agency).map(x=>`<tr>${td(`<strong>${html(x.name)}</strong><div class="muted">${html([x.phone,x.email].filter(Boolean).join(" · ")||"Contact details not set")}</div>`)}${td(html(x.role))}${td(button("Edit","edit-register","Staff|"+x.id)+" "+button("Remove","remove-staff",x.id))}</tr>`).join("");
    return `<div class="bar"><h1>Staffing Contacts</h1><div class="tools">${button("+ Add contact","add-register","Contact","primary")}</div></div>
      <p class="muted">Agency contacts only; no agency worker names are collected.</p>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,360px),1fr));gap:12px;align-items:start">
        <section class="panel" style="min-width:0;padding:12px"><h3 style="margin:0 0 8px">Staffing agencies <small>(${state.teams.length})</small></h3>
          <div style="overflow-x:auto">${table(["Agency / email","Roles",""],agencies||empty("No agencies yet.",3))}</div></section>
        <section class="panel" style="min-width:0;padding:12px"><h3 style="margin:0 0 8px">Independent / unassigned <small>(${state.staffRecords.filter(x=>!x.agencyId&&!x.agency).length})</small></h3>
          <div style="overflow-x:auto">${table(["Name / contact","Role",""],independent||empty("No independent contacts yet.",3))}</div></section>
      </div>`;
  }
  const data=state.suppliers,info=["Supplier routing",["Supplier","Planning types"],x=>[x.name,x.types?.join(" · ")||x.type||"Not assigned"]];
  return `<div class="bar"><h1>${info[0]}</h1>${""}</div>`+
    table([...info[1],"Actions"],data.map(x=>`<tr>${info[2](x).map(v=>td(html(v))).join("")}${td(x.id!=="warehouse-unit"?button("Set planning type","edit-register",kind+"|"+x.id):"Fixed source")}</tr>`).join("")||empty("No records.",info[1].length+1));
}

function agencyManagerRow(person={}){
 return `<div class="entry panel agency-manager-row">
 <input type="hidden" name="agencyManagerId" value="${html(person.id||uid("record-"))}">
 ${field("agencyManagerName","Event Manager name",person.name||"","text",'maxlength="90"')}
 ${field("agencyManagerSingle","Single shift (£)",person.singleShiftRate??"","number",'min="0" step=".01"')}
 ${field("agencyManagerDouble","Double shift (£)",person.doubleShiftRate??"","number",'min="0" step=".01"')}
 ${button("Remove","remove-entry")}</div>`;
}

function registerEdit(kind,id){
  if(!allowed("plan:manage"))return;
  const isNew=kind==="Contact";
  const oldTeam=kind==="Agency"?byId(state.teams,id):null;
  const oldPerson=(kind==="Staff"||kind==="Manager")?byId(state.staffRecords,id):null;
  if(!isNew&&!oldTeam&&!oldPerson){
    // Preserve the existing supplier routing editor.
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
  const initial=oldTeam?"Agency":oldPerson?"Independent":"Agency";
  const person=oldPerson||{id:uid("record-"),name:"",role:kind==="Manager"?"Event Manager":"Floor waiter",phone:"",email:"",rate:"",singleShiftRate:"",doubleShiftRate:""};
  const team=oldTeam||{id:uid("record-"),name:"",mailGroup:"",roles:[],managers:[],managerProfiles:[]};
  const typeSelect=isNew?select("contactType","Contact type",[["Agency","Staffing agency"],["Independent","Independent staff"]],initial):
    `<input type="hidden" name="contactType" value="${initial}">`;
  const content=typeSelect+
    `<div data-contact-kind="Agency">`+
    field("agencyName","Agency name",team.name,"text",'maxlength="90"')+
    field("mailGroup","Agency email group (To)",team.mailGroup||"","text",'maxlength="2550" placeholder="bookings@example.com"')+
    `<fieldset><legend>Roles supplied</legend>${E.STAFF.map(r=>`<label><input type="checkbox" name="agencyRole" value="${html(r)}" ${team.roles?.includes(r)?"checked":""}> ${html(r)}</label>`).join("")}</fieldset>`+
    `<h4>Named agency Event Managers</h4><div id="agency-manager-rows">${(team.managerProfiles||[]).map(agencyManagerRow).join("")}</div>${button("+ Add agency Event Manager","add-agency-manager")}<p class="muted">Only named Event Managers are recorded here. Do not create individual records for other agency workers.</p></div>`+
    `<div data-contact-kind="Independent">`+
    field("staffName","Staff name",person.name,"text",'maxlength="90"')+
    select("role","Role",M.ROLES.includes(person.role)?M.ROLES:[...M.ROLES,person.role],person.role)+
    field("phone","Phone",person.phone||"","tel",'maxlength="35"')+field("email","Email",person.email||"","email",'maxlength="254"')+
    field("rate","Hourly pay rate · £",person.rate,"number",'min="0" step=".01"')+
    field("single","Manager single shift rate · £",person.singleShiftRate,"number",'min="0" step=".01"')+
    field("double","Manager double shift rate · £",person.doubleShiftRate,"number",'min="0" step=".01"')+
    `</div>`;
  form(isNew?"Add staffing contact":"Edit staffing contact",`<div class="contact-compact">${content}</div>`,f=>{
    const type=val(f,"contactType");
    if(type==="Agency"){
      const name=val(f,"agencyName");if(!name)throw Error("Enter an agency name.");
      const profiles=f.getAll("agencyManagerId").map((id,i)=>({
         id:String(id),name:String(f.getAll("agencyManagerName")[i]||"").trim(),
         singleShiftRate:Number(f.getAll("agencyManagerSingle")[i]||0),doubleShiftRate:Number(f.getAll("agencyManagerDouble")[i]||0)
       })).filter(m=>m.name);
       if(new Set(profiles.map(m=>M.norm(m.name))).size!==profiles.length)throw Error("Use distinct Event Manager names for this agency.");
       Object.assign(team,{name,mailGroup:val(f,"mailGroup"),roles:[...new Set([...f.getAll("agencyRole"),...(profiles.length?["Event Manager"]:[])])],managerProfiles:profiles});
      if(!oldTeam)state.teams.push(team);
    }else{
      const name=val(f,"staffName");if(!name)throw Error("Enter a staff name.");
      Object.assign(person,{name,agency:"",agencyId:"",role:val(f,"role"),phone:val(f,"phone"),email:val(f,"email"),
        rate:val(f,"rate"),singleShiftRate:val(f,"single"),doubleShiftRate:val(f,"double")});
      if(!oldPerson)state.staffRecords.push(person);
    }
    store("Staffing contact saved.");
  });
  const selector=$("active-form").elements.namedItem("contactType");
  const toggle=()=>{
    const type=selector.value;
    for(const group of $("active-form").querySelectorAll("[data-contact-kind]")){
      const visible=group.dataset.contactKind===type;
      group.hidden=!visible;
      for(const control of group.querySelectorAll("input,select"))control.disabled=!visible;
    }
  };
  selector.addEventListener("change",toggle);toggle();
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
    return `<section class="print-page"><h2>${html(eventLabel(e))}</h2><p>${html(dateText(e.date,true))} · ${html(e.po.number)} · Revision ${e.po.revision} · ${html(e.po.status)}</p><p>Weekly internal copy. Use the linked PO for supplier-ready documents.</p>${Object.entries(by).map(([source,rows])=>`<h3>${html(source==="Unit"?"Warehouse / Unit":source==="Supplier"?"Champers":source)}</h3>${table(["Item","Qty","Unit"],printRows(rows))}`).join("")}</section>`;
  }).join("");
  window.print();
}
function poList(){
  const p=plan(),list=E.eventList(state,p);
  return `<div class="bar"><h1>Build Drinks PO</h1><div class="tools"><a class="workspace-link" href="/?workspace=build">New PO without a planning event</a>${button("Print all saved weekly POs","print-weekly-po")}</div></div><p>${html(range(p))} · All calculations, overrides and supplier exports use the existing PO builder.</p>`+
    table(["Date","Event","Status","Open"],list.map(e=>`<tr>${td(html(dateText(e.date)))}${td(html(eventLabel(e)))}${td(flag(e.po?.status||"Not created"))}${td((allowed("po:view")||editOwn(e)&&cfg.plannerPO?button(e.po?"Open Drinks PO":"Build Drinks PO","po",e.id):"Not permitted")+(canEditEvent(e)?button("Edit packages","event-packages",e.id):""))}</tr>`).join("")||empty("No events in this period.",4));
}
async function loadStandalone(){
 if(!cfg.standaloneCCLG)return;
 try{standaloneOrders=(await api("/api/planning/cclg")).orders;standaloneError="";}
 catch(e){standaloneOrders=[];standaloneError=e.message;}
 if(["CCLG","Linen","Furniture","Ice"].includes(tab))render();
}
function openEventOrder(e,kind="CCLG"){
 if(!canCCLG(e))return;
 const key=kind==="Linen"?"linen":kind==="Furniture"?"furniture":kind==="Ice"?"ice":"cclg";
 const other=kind==="Linen"?e.cclg:kind==="Furniture"?e.cclg:e.linen;
 const duplicateCategory=kind==="Furniture"?"Furniture":"Linen";
 const lettered=other?.deliveries?.some(d=>cclgItems[d.id]?.[0]===duplicateCategory);
 if(lettered&&!window.confirm("This event already has "+duplicateCategory.toLowerCase()+" on another PO. Review quantities to avoid ordering twice. Continue?"))return;
 const venue=E.venueFor(state,e);
 const contact=byId(state.people,e.dayContactId||e.plannerId);
 // One canonical Planning/Event Sheet context powers all linked procurement POs.
 // Existing saved PO logistics still take precedence over these safe defaults.
 const linkedEvent={...e,cclg:e[key],dayName:e.dayName||contact?.name||"",dayPhone:e.dayPhone||contact?.phone||"",
  deliveryAddress:e.deliveryAddress||venue?.address||venue?.location||""};
 import("./cclg-ui.mjs").then(({openCCLG})=>openCCLG({kind,event:linkedEvent,venue,products:state.glassProducts||[],equipmentProducts:state.equipmentProducts||[],suppliers:state.suppliers,locations:state.cclgRoutes,formulaRules:state.cclgRules,show,host:$,save:async order=>{
  const before=JSON.stringify(e[key]?.routingUpdates||[]);e[key]=order;
  const ok=await store(kind+" PO saved for "+eventLabel(e));
  if(ok&&before!==JSON.stringify(event(e.id)?.[key]?.routingUpdates||[]))say(kind+" routing changed after save. Tell Operations to replace affected lists and review supplier updates.");
  return ok;
 },close})).catch(err=>failure(err.message));
}
function openStandalone(existing=null,kind=tab==="Linen"?"Linen":tab==="Furniture"?"Furniture":tab==="Ice"?"Ice":"CCLG"){
 const make=async(event,venue)=>{
  const {openCCLG}=await import("./cclg-ui.mjs");
  openCCLG({kind,event,venue,products:state.glassProducts||[],equipmentProducts:state.equipmentProducts||[],suppliers:state.suppliers,locations:state.cclgRoutes,formulaRules:state.cclgRules,standalone:true,show,host:$,close,
   save:async order=>{
    const id=existing?.id;
    const saved=await api("/api/planning/cclg"+(id?"/"+encodeURIComponent(id):""),{kind,expectedRevision:existing?.revision,
      title:event.title,venue:venue.name,date:event.date,deliveryAddress:event.deliveryAddress,contactId:event.contactId,sessions:event.sessions,cclg:order},id?"PATCH":"POST");
    close();await loadStandalone();say(saved.routingUpdates?.length?kind+" routing changed. Tell Operations to reprint or review supplier updates.":"Standalone "+kind+" PO saved.");
   }});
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
     return make({title:val(f,"title")||match?.title||venue.name,date,deliveryAddress:val(f,"address")||venue.address||"",dayName:selectedContact?.name||"",contactId:selectedContact?.id||"",no:"New",sessions:available},venue);
    };
    if(matches.length){
     const current=$("active-form"),first=current.querySelector(".actions"),focus=first?.querySelector("[type=submit]");
     if(focus)focus.disabled=true;
     const choose=matches.map(e=>button("Use Planning event · "+e.no+(e.title?" · "+e.title:""),"match-cclg",e.id+"|"+kind)).join("");
     const panel=document.createElement("div");panel.className="notice";panel.innerHTML='<p>Matching Weekly Planning event'+(matches.length>1?"s":"")+'. Use an event to link and track the PO, or keep a separate order.</p><div class="tools">'+choose+'<button type="button" data-keep-standalone>Keep standalone</button><button type="button" data-keep-editing>Keep editing</button></div>';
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
 return `<div class="bar"><h1>${history?"Stored Purchase Orders":"Build "+kind+" PO"}</h1><div class="tools">${!history&&cfg.createCCLG?button("New "+kind+" PO","new-cclg",kind,"primary"):""}${button("Open Weekly Planning","tab","Plan")}</div></div>`+
 filters+independent+`<section class="panel"><h2>Linked Weekly Planning orders</h2>${history?"":"<p>"+html(range(p))+"</p>"}`+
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
  return `<section class="panel"><h2>Planning Sheet grid</h2><p class="muted">Set the default width and row spacing. Staff can override these on their own screen.</p><form id="grid-settings" class="tools">${select("width","Default column width",widths,state.gridDefaults?.width, 'aria-label="Default column width"')}${select("spacing","Default row spacing",spacings,state.gridDefaults?.spacing, 'aria-label="Default row spacing"')}<button class="primary">Save grid defaults</button></form></section>`+statusSettings();
}
function matrixSettings(){
 const groups=new Map();
 for(const [key,value] of Object.entries(M.cleanStaffMatrix(state.staffMatrix))){
  const group=/bar/i.test(key)?"Bar staffing":/floor|waiter/i.test(key)?"Floor staffing":/break|shift|setup|close/i.test(key)?"Shifts and timing":"General thresholds";
  if(!groups.has(group))groups.set(group,[]);
  groups.get(group).push([key,value]);
 }
 return `<h2>Staffing calculation matrix</h2><p class="muted">Formula suggestions are confirmed per event.</p><form id="matrix-settings"><div class="matrix-settings-grid">${[...groups].map(([group,rows])=>`<section><h3>${html(group)}</h3>${table(["Rule","Value"],rows.map(([key,n])=>`<tr>${td(html(key.replace(/([a-z])([A-Z])/g,"$1 $2").replace(/^./,a=>a.toUpperCase())))}${td(`<input name="${html(key)}" aria-label="${html(key)}" type="number" value="${n}" step="${key.endsWith("Ratio")?"0.01":"1"}" min="0" required>`)}</tr>`).join(""),"compact-matrix")}</section>`).join("")}</div><div class="actions"><button class="primary">Save calculation matrix</button></div></form>`;
}
const formulaScope={style:"Buffet",session:"Dinner",course:"",item:"C103"};
const formulaKey=()=>cclgRuleKey(formulaScope.style,formulaScope.session,formulaScope.course,formulaScope.item);
function cclgFormulaSettings(){
 if(!allowed("plan:manage"))return "";
 const {style,session,course,item:raw}=formulaScope,item=cclgItems[raw]?raw:Object.keys(cclgItems)[0];
 const selected=state.cclgRules?.[formulaKey()]||{base:"guests",factor:1,min:0};
 const grouped=Object.groupBy(Object.entries(cclgItems),([,r])=>r[0]);
 return `<h2>CCLG calculations</h2><div class="tools compact-plan-filters">
 ${select("formula-session","Session",ruleSessions,session,'data-formula-scope="session"')}
 ${select("formula-style","Service style",Object.keys(cclgRules),style,'data-formula-scope="style"')}
 ${select("formula-course","Course",[["","Whole session"],...(style==="Table service"&&session!=="Reception"?ruleCourses:[])],course,'data-formula-scope="course"')}
 </div><div class="matrix-settings-grid"><section class="formula-rules"><h3>Formula rules</h3>${table(["Item","Current rule"],Object.entries(grouped).map(([category,rows])=>`<tr class="section"><td colspan="2">${html(category)}</td></tr>`+rows.map(([id,r])=>`<tr>${td(button(r[1],"cclg-rule-pick",id,id===item?"primary":"quiet"))}${td(html(state.cclgRules?.[cclgRuleKey(style,session,course,id)]?explainCCLGRule(state.cclgRules[cclgRuleKey(style,session,course,id)]):cclgQuantity(id,{name:session,pax:180},{style,tables:18},{},course||null).basis))}</tr>`).join("")).join(""),"compact-matrix")}</section>
 <section><form id="cclg-formula-settings"><h3>${html(cclgItems[item][1])}</h3>
 <div class="tools formula-fields">${select("base","Calculation basis",[["guests","Guests × number"],["tables","Tables × number"],["fixed","Fixed quantity"]],selected.base)}
 ${field("factor","Number",selected.factor,"number",'required min="0" max="10000" step=".01"')}
 ${field("min","Minimum",selected.min,"number",'required min="0" max="1000000" step="1"')}</div>
 <h3>Current vs proposed</h3><div class="tools formula-fields">${field("mainGuests","Main hall guests",180,"number",'min="0" max="10000" required')}${field("mainTables","Main hall tables",18,"number",'min="0" max="10000" required')}
 ${field("otherGuests","Second hall guests",50,"number",'min="0" max="10000" required')}${field("otherTables","Second hall tables",5,"number",'min="0" max="10000" required')}</div>
 ${cclgItems[item][0]==="Glass Ware"?select("samplePack","Glass SKU",[["","Show loose quantities"],...(state.glassProducts||[]).filter(p=>p.pack>0).map(p=>[String(p.pack),p.name+" · "+p.pack+"/crate"])],""):""}
 <div id="cclg-formula-result" aria-live="polite"></div><div class="actions"><button class="primary">Save formula</button>${state.cclgRules?.[formulaKey()]?button("Restore built-in","cclg-rule-reset"):""}</div>
 <p class="muted">Rules apply to new calculations. Saved PO quantities stay unchanged until reviewed and saved again.</p></form></section></div>`;
}
function compareFormula(){
 const form=$("cclg-formula-settings");if(!form)return;
 const f=new FormData(form),k=formulaKey(),proposal={base:val(f,"base"),factor:Number(val(f,"factor")),min:Number(val(f,"min"))};
 const {session,style,item,course}=formulaScope;
 const compare=(guests,tables,overrides)=>cclgQuantity(item,{name:session,pax:guests},{style,tables},overrides,course||null);
 const pack=Number(f.get("samplePack"))||0;
 const qty=x=>x.quantity+(pack?" ea · "+Math.ceil(x.quantity/pack)+" crate(s)":"");
 const compareRow=(label,g,t)=>{
  const a=compare(Number(f.get(g)),Number(f.get(t)),state.cclgRules);
  const b=compare(Number(f.get(g)),Number(f.get(t)),{...state.cclgRules,[k]:proposal});
  return `<tr>${td(html(label))}${td(qty(a)+" <small>"+html(a.basis)+"</small>")}${td(qty(b)+" <small>"+html(b.basis)+"</small>")}</tr>`;
 };
 $("cclg-formula-result").innerHTML=table(["Hall","Current","Proposed"],compareRow("Main hall","mainGuests","mainTables")+compareRow("Second hall","otherGuests","otherTables"),"compact-matrix");
}
async function renderSelected(){render();}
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
  const menus=[["Plan","Planning Sheet"],["Staffing","Staffing"],["Packages","Drinks Packages"],["Special Requests","Special Requests"],["Report","Report"],...(allowed("unit:manage")?[["Build","Drinks PO"],["CCLG","CCLG PO"],["Linen","Linen PO"],["Furniture","Furniture PO"],["Ice","Ice PO"],["Stored","Stored POs"],["Stock","Stock & orders"],["Dispatch","From Unit"],["Recipes","Recipe Book"],["Admin","Admin Settings"]]:[])];
  if(!embedded&&!menus.some(x=>x[0]===tab))tab="Plan";
  $("navigation").innerHTML=(embedded?[]:menus).map(([id,label])=>`<button data-op="tab" data-id="${id}" aria-current="${tab===id?"page":"false"}">${html(label)}</button>`).join("");
  if(tab!=="Plan")$("inline-event-editor")?.remove();
  const view=preferences();$("screen").dataset.gridWidth=view.width;$("screen").dataset.gridSpacing=view.spacing;
  $("screen").innerHTML=tab==="Plan"?planViewV2():tab==="Staffing"?staffingWorkspace():tab==="Packages"?drinksPackageWorkspace():tab==="Special Requests"?specialRequestsView():tab==="Report"?reportView():tab==="Stock"?stockNavigation()+stockView():tab==="Dispatch"?stockNavigation()+dispatchView():tab==="Venues"?venueView():tab==="Build"?poList():["CCLG","Linen","Furniture","Ice","Order history"].includes(tab)?cclgList():tab==="Grid"?gridSettings():tab==="Matrix"?matrixSettings():tab==="CCLG formulas"?cclgFormulaSettings():register(tab);
  if(tab==="Plan")resizePlanningColumns();
  if(tab==="Packages"&&!packageProductsLoaded&&!packageProductsLoading)loadPackageProducts();
  if(tab==="Packages"&&packageEventId&&invitesFor!==packageEventId&&!inviteBusy)loadPackageInvites();
  if(tab==="CCLG formulas")compareFormula();
}
let draggedPlanningEvent="";
host.addEventListener("dragstart",ev=>{
 const node=ev.target.closest?.("[data-event-card]");
 if(!node||!allowed("plan:manage"))return;
 draggedPlanningEvent=node.dataset.eventCard;
 ev.dataTransfer.effectAllowed="move";
 ev.dataTransfer.setData("text/plain",draggedPlanningEvent);
});
host.addEventListener("dragover",ev=>{
 const target=ev.target.closest?.("[data-plan-drop]");
 if(target&&draggedPlanningEvent&&allowed("plan:manage")){ev.preventDefault();ev.dataTransfer.dropEffect="move";}
});
host.addEventListener("drop",ev=>{
 const target=ev.target.closest?.("[data-plan-drop]");
 if(!target||!draggedPlanningEvent||!allowed("plan:manage"))return;
 ev.preventDefault();
 const id=draggedPlanningEvent,planId=target.dataset.planDrop;draggedPlanningEvent="";
 const selected=event(id),period=byId(state.plans,planId);
 if(!selected||!period||selected.planId===planId)return;
 if(!window.confirm("Move "+eventLabel(selected)+" to planning period "+range(period)+"?\n\nIts EVENT DATE will not change. Warehouse dispatch and linked PO requirements may need review."))return;
 E.moveEvent(state,id,planId);
 store("Planning period changed; event date unchanged. Review affected PO and dispatch statuses.");
});
host.addEventListener("dragend",()=>{draggedPlanningEvent="";});
host.addEventListener("click",ev=>{
  const b=ev.target.closest("[data-op]");if(!b||busy)return;
  const op=b.dataset.op, [id,sub]=String(b.dataset.id||"").split("|"), e=event(id);
  switch(op){
   case "package-section":if(["soft","alcohol"].includes(id)){packageSection=id;render();}break;
   case "add-table-drink":if(tab==="Packages"&&packageSection==="soft"&&canEditEvent(event(packageEventId)))$("package-table-rows")?.insertAdjacentHTML("beforeend",tableDrinkEditorRow());break;
   case "remove-table-drink":{const n=ev.target.closest("[data-table-drink-row]");if(n&&canEditEvent(event(packageEventId)))n.remove();}break;
   case "refresh-package-products":packageProductsLoaded=false;packageProducts=[];loadPackageProducts();break;
   case "send-package-invite":createPackageInvite();break;
   case "review-package-invite":reviewPackageInvite(id);break;
   case "revoke-package-invite":revokePackageInvite(id);break;
   case "copy-package-link":if(latestShareLink)navigator.clipboard.writeText(latestShareLink).then(()=>say("Client link copied.")).catch(()=>say("Copy the link from the text box."));break;
   case "plan-detail":if(["overview","staffing","orders"].includes(id)){planDetailView=id;render();}break;
    case "move-week":{const i=state.plans.findIndex(x=>x.id===state.selected),next=state.plans[i+Number(id)];if(next){state.selected=next.id;month=next.start.slice(0,7);year=month.slice(0,4);render();}break;}
   case "jump-week":if(byId(state.plans,id)){state.selected=id;month=plan().start.slice(0,7);year=month.slice(0,4);PMode="week";render();}break;
   case "cclg-rule-pick":formulaScope.item=id;render();break;
   case "cclg-rule-reset":{const next={...state.cclgRules};delete next[formulaKey()];state.cclgRules=next;store("Built-in CCLG rule restored.",false);break;}
   case "tab":if(!["Plan","Report","Staffing","Packages","Special Requests"].includes(id)&&!(["CCLG","Linen","Furniture","Ice"].includes(id)&&allowCCLGTab())&&!allowed("unit:manage"))return;if(["Stored","Recipes","Admin"].includes(id)){location.href="/?workspace="+id.toLowerCase();return;}tab=id;render();say();cfg.onPlanningTab?.(id);if(["CCLG","Linen","Furniture","Ice"].includes(id))loadStandalone();break;
   case "close":close();break;
   case "edit-status":if(allowed("plan:manage")&&Object.hasOwn(E.workflows,id))editStatus(id,sub);break;
   case "reset-grid":localView={};try{localStorage.removeItem(localKey);}catch{}render();$("screen").querySelector(".grid-view-options").open=true;break;
   case "edit-plan":editPlan(plan());break;case "new-plan":editPlan();break;
   case "share":share();break;case "event-entry":eventEntryPanel();break;case "close-inline-event":$("inline-event-editor")?.remove();break;case "add-event":if(rights.add!==false)editEvent();break;
   case "email-staffing":emailStaffingPlan();break;
   case "staffing-email-event":if(e)reviewPlanningMail("staffing",[e]);break;
   case "finance-rates":viewFinanceRates();break;
   case "new-cclg":openStandalone(null,id==="Linen"?"Linen":id==="Furniture"?"Furniture":id==="Ice"?"Ice":"CCLG");break;
   case "match-cclg":if(e)openEventOrder(e,sub==="Linen"?"Linen":sub==="Furniture"?"Furniture":sub==="Ice"?"Ice":"CCLG");break;
   case "email-event-po":if(e)reviewPlanningMail("cclg",[e],false,sub==="Linen"?"Linen":sub==="Furniture"?"Furniture":sub==="Ice"?"Ice":"CCLG");break;
   case "open-standalone-cclg":if(cfg.editCCLG)api("/api/planning/cclg/"+encodeURIComponent(id)).then(({order})=>openStandalone(order,order.kind||"CCLG")).catch(err=>failure(err.message));break;
   case "email-standalone-cclg":if(cfg.editCCLG)reviewPlanningMail("cclg",[{id}],true,sub==="Linen"?"Linen":sub==="Furniture"?"Furniture":sub==="Ice"?"Ice":"CCLG");break;
   case "email-cclg":if(e)reviewPlanningMail("cclg",[e]);break;
   case "cclg":if(e)openEventOrder(e);break;
   case "menu-studio":if(e)sendEventToMenuStudio(e);break;
   case "event":if(e)eventDetails(e);break;
   case "event-packages":if(e){packageEventId=e.id;packageSession="Dinner";packageSection="soft";softPreviewBase="";alcoholPreviewTier=null;close();tab="Packages";render();cfg.onPlanningTab?.("Packages");}break;
   case "event-special":if(e){specialEventId=e.id;specialStatus="All";close();tab="Special Requests";render();cfg.onPlanningTab?.("Special Requests");}break;
   case "special-review":if(e)reviewSpecialRequest(e,sub);break;
   case "special-recipes":location.href="/?workspace=recipes";break;
   case "special-products":location.href="/?workspace=admin";break;
   case "special-menu-studio":location.href="https://menustudio.arunkumarnkl.workers.dev/";break;
   case "edit-event":if(e)editEvent(e);break;
   case "add-session":$("session-entries")?.insertAdjacentHTML("beforeend",sessionRow());break;
   case "add-extra":$("extra-entries")?.insertAdjacentHTML("beforeend",extraRow());break;
   case "add-agency-manager":$("agency-manager-rows")?.insertAdjacentHTML("beforeend",agencyManagerRow());break;
    case "add-event-manager":if(e&&canEditEvent(e))$("additional-event-managers")?.insertAdjacentHTML("beforeend",additionalManagerRow());break;
    case "add-staff-shift":{
    if(!canEditEvent(e)||!Object.hasOwn(M.staffingRoles,sub))break;
    const frm=$("active-form"),count=frm?.querySelector('[data-role-count="'+sub+'"]')?.value;
    const target=sub==="bar"?"bar-shifts":"waiter-shifts";
    if($(target)?.children.length>=50){failure("This event can hold up to 50 shifts for each role.");break;}
    const row=M.suggestedShift({...e,calc:{...e.calc,...Object.fromEntries(["eventFinish","barClose","dinnerFinish"].map(key=>[key,frm?.elements[key]?.value]))}},sub,count===""||count==null?"":Number(count));
    $(target)?.insertAdjacentHTML("beforeend",staffShiftRow(row,sub));refreshStaffLabour(frm);break;
   }
   case "remove-entry":{const node=b.closest(".entry"),wasShift=node?.classList.contains("shift-row");node?.remove();if(wasShift)refreshStaffLabour($("active-form"));break;}
   case "move":if(e)move(e);break;
   case "remove":if(e&&rights.delete!==false&&(allowed("plan:manage")||rights.delete&&canEditEvent(e)))form("Remove event?",`<p>Remove ${html(eventLabel(e))}? Its saved PO will remain in Stored POs.</p>`,()=>{state.events=state.events.filter(x=>x.id!==e.id);M.autoNumbers(state);store("Event removed.");},{save:"Remove event"});break;
   case "bar-staffing":case "staffing":if(e)staffCalcPanel(e);break;
   case "booking":if(e)bookingV2(e,sub);break;
   case "import":importPanel();break;
   case "event-sheet":eventSheetPanel(e);break;
   case "staff-calc":if(e)staffCalcPanel(e,{legacy:true});break;
   case "drinks-package":if(e)drinkPackages(e);break;
   case "add-ccg-unit":$("ccg-entries")?.insertAdjacentHTML("beforeend",extraRow());break;
   case "add-register":registerEdit(id);break;
   case "remove-staff":{
    if(!allowed("plan:manage"))break;
    const person=byId(state.staffRecords,id);if(!person)break;
    if(state.events.some(e=>e.staffing.managerId===id||Object.values(e.staffing.assignments||{}).includes(id))){say("Reassign this person’s events before removing the contact.");break;}
    if(!confirm("Remove "+person.name+" from the staffing directory?"))break;
    state.staffRecords=state.staffRecords.filter(r=>r.id!==id);
    for(const team of state.teams)team.managers=team.managers.filter(v=>v!==id);
    store("Staff contact removed.");break;
   }
   case "edit-register":registerEdit(id,sub);break;
   case "po-saved":if(e)po(e,{openSaved:true});break;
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
   case "print-planning":printPlanning();break;
   case "print-stock-requirements":if(allowed("unit:manage"))printStockRequirements();break;
   case "print-shortages":printShortages();break;case "print-weekly-po":printWeeklyPO();break;
   case "print-matrix":print("matrix");break;case "print-all":print("all");break;case "print-event":if(e)print("event",e);break;
   case "batch-venue":if(allowed("venue:manage"))batchVenue();break;
    case "add-hall":{const v=state.venues.find(x=>x.id===id);if(v&&allowed("venue:manage"))editHallProfile(v);break;}
    case "edit-hall":{const v=state.venues.find(x=>x.id===id);if(v&&allowed("venue:manage"))editHallProfile(v,decodeURIComponent(sub));break;}
   case "stock-recommend":if(allowed("unit:manage"))suggestStock();break;
   case "allocate-stock":if(e)allocateStock(e);break;
   case "use-stock-match":if(e){const match=E.stockMatch(state,plan()).find(x=>x.event.id===e.id&&x.scope===sub);if(match)allocateStock(e,match.changes);}break;
   case "print-stock-po":if(e)printWeeklyPO(e);break;
   case "alcohol-stock":if(allowed("unit:manage"))alcoholStock();break;
   case "print-alcohol-stock":if(allowed("unit:manage"))printAlcoholStock();break;
   case "new-facility":
    if(allowed("venue:manage"))form("Add venue facility",fields(field("name","Facility name","","text",'required maxlength="48"')),f=>{
      const name=val(f,"name"),key=name.toLowerCase().replace(/[^a-z0-9]/g,"");
      if(!key||["prototype","constructor","proto"].includes(key)||state.fields.some(x=>x.toLowerCase().replace(/[^a-z0-9]/g,"")===key))throw Error("Enter a new facility name.");
      state.fields.push(name);store("Facility field added to all venue profiles.");
    });break;

  }
});
host.addEventListener("input",ev=>{if(ev.target.closest("#cclg-formula-settings"))compareFormula();});
host.addEventListener("change",ev=>{
 if(ev.target?.dataset?.specialEvent){specialEventId=ev.target.value;render();return;}
 if(ev.target?.dataset?.specialStatus){specialStatus=ev.target.value;render();return;}
 const context=ev.target?.dataset?.packageContext;
 if(context&&tab==="Packages"){
  if(context==="event"){packageEventId=ev.target.value;packageSession="Dinner";softPreviewBase="";alcoholPreviewTier=null;invitesFor="";}
  if(context==="session"){packageSession=ev.target.value;softPreviewBase="";alcoholPreviewTier=null;}
  if(context==="soft-base")softPreviewBase=ev.target.value;
  if(context==="tier")alcoholPreviewTier=ev.target.value;
  render();return;
 }

  if(["extraItem","extraTypeSku"].includes(ev.target?.name))syncExtraType(ev.target.closest(".unit-extra-row"),ev.target.name==="extraItem");
 if(ev.target.name==="samplePack")compareFormula();
 const type=ev.target.dataset.formulaScope;if(!type)return;
 formulaScope[type]=ev.target.value;
 if(formulaScope.style!=="Table service"||formulaScope.session==="Reception")formulaScope.course="";
 render();
});
host.addEventListener("submit",ev=>{
  const f=ev.target;
  if(f.id==="special-request-form"){ev.preventDefault();if(busy)return;Promise.resolve(submitSpecialRequest(f)).catch(e=>say(e.message));return;}
  if(f.id==="drinks-package-form"){
   ev.preventDefault();if(busy)return;
   try{Promise.resolve(saveDrinksPackageDraft(f)).catch(e=>say(e.message));}
   catch(e){say(e.message);}
   return;
  }
  if(f.id==="cclg-formula-settings"){
   ev.preventDefault();if(busy||!allowed("plan:manage"))return;
   const data=new FormData(f);
   try{
    state.cclgRules=cleanCCLGRules({...state.cclgRules,[formulaKey()]:{base:val(data,"base"),factor:Number(val(data,"factor")),min:Number(val(data,"min"))}});
    store("CCLG formula saved.",false);
   }catch(e){say(e.message);}
   return;
  }
  if(!["matrix-settings","grid-settings"].includes(f.id))return;
  ev.preventDefault();if(busy)return;
  const data=new FormData(f);
  if(!allowed("plan:manage"))return;
  if(f.id==="matrix-settings"){state.staffMatrix=M.cleanStaffMatrix(Object.fromEntries(data));store("Calculation matrix saved.");}
  else{state.gridDefaults={width:val(data,"width"),spacing:val(data,"spacing")};store("Planning grid defaults saved.");}
});
host.addEventListener("change",async ev=>{
  const t=ev.target;if(busy)return;
  if(t.dataset.member&&allowed("plan:manage")){
    busy=true;const current=state.selected;
    try{await api("/api/planning/access",{userId:t.dataset.member,role:t.value});load(await api(),current);render();say("Account access updated.");}
    catch(e){render();say(e.message);}finally{busy=false;}
  }
  else if(t.id==="active-plan"&&byId(state.plans,t.value)){state.selected=t.value;stable.selected=t.value;render();}
  else if(t.id==="ops-archive-venue"){archiveVenue=t.value;render();}
  else if(t.id==="ops-archive-kind"){if(t.value==="Drinks")cfg.onDrinksHistory?.();else{archiveKind=t.value;render();}}
  else if(t.id==="plan-venue-filter"){venueFilter=t.value;render();}
  else if(t.id==="plan-planner-filter"){plannerFilter=t.value;render();}
  else if(t.id==="report-kind"&&REPORT_VIEWS.some(([value])=>value===t.value)){reportKind=t.value;reportGroup="";render();}
  else if(t.id==="report-service"){reportService=t.value;reportGroup="";render();}
  else if(t.id==="report-group"){reportGroup=t.value;render();}
  else if(t.id==="plan-mode"){PMode=t.value;if(PMode==="month"&&month.slice(0,4)!==year)month=year+month.slice(4);render();}
  else if(t.id==="active-month"&&/^\d{4}-\d{2}$/.test(t.value)){month=t.value;year=t.value.slice(0,4);render();}
  else if(t.id==="active-year"&&/^\d{4}$/.test(t.value)&&Number(t.value)>=2000&&Number(t.value)<=2100){year=t.value;render();}
  else if(t.id==="grid-width"||t.id==="grid-spacing"){
    localView={...localView,[t.id==="grid-width"?"width":"spacing"]:t.value};
    try{localStorage.setItem(localKey,JSON.stringify(localView));}catch{}
    const view=preferences();$("screen").dataset.gridWidth=view.width;$("screen").dataset.gridSpacing=view.spacing;
  }
  else if(t.id==="show-calc"){showCalc=t.checked;render();}
  else if(t.id==="browse-days"){browse=t.checked;render();}
  else if(t.id==="attention"){attention=t.checked;render();}
  else if(t.dataset.venueFilter){venueFilters[t.dataset.venueFilter]=t.value;render();}
  else if(t.dataset.venueEdit&&allowed("venue:manage")){
    const v=byId(state.venues,t.dataset.venueId);
    if(!v||!t.reportValidity())return;
    changeVenue(v,t.dataset.venueEdit,t.value,t.dataset.facility);
    store("Venue profile updated.");
  }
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
 async show(section){
  if(!allowed("unit:manage"))throw Error("Your role cannot open Planning administration.");
  close();tab=adminPanels[section]||"Staff";await refreshPlanning();await renderSelected();
 },
 async openTab(next,selectedPlan){
  const allowedTabs=["Plan","Report","Staffing","Packages","Special Requests","Build","CCLG","Linen","Furniture","Ice","Order history","Stock","Dispatch","Admin","Venues","Staff","Suppliers","Users","Matrix","Grid"];
  if(!allowedTabs.includes(next))throw Error("Unknown Planning view.");
  if(!["Plan","Report","Staffing","Packages","Special Requests"].includes(next)&&!(["CCLG","Linen","Furniture","Ice","Order history"].includes(next)&&allowCCLGTab())&&!allowed("unit:manage"))throw Error("Your role cannot open this Planning view.");
  close();if(next==="Order history"&&cfg.historyKind)archiveKind=cfg.historyKind();tab=next;await refreshPlanning(selectedPlan||state.selected);if(["CCLG","Linen","Furniture","Ice","Order history"].includes(next))await loadStandalone();say();
 },
 async refresh(selectedPlan,returned){
  close();await refreshPlanning(selectedPlan||state.selected);
  if(returned==="saved")say("Purchase order saved. Planning statuses refreshed.");
  else if(returned==="generated")say("Supplier documents generated. Order sent is still recorded separately.");
 }
};
}
if(location.pathname.endsWith("/planning.html"))mountPlanning();


