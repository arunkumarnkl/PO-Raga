import {renderRagaHub} from "./raga-hub.mjs";
import {eventAlertGroups} from "./save-notice.mjs";
import {sameSummaryScope,combineTaskAlerts} from "./task-overview-summary.mjs";
// Navigation-owned heading: one source of truth for the active workspace.
const headings={overview:["Event Overview","Readiness by department"],tasks:["My Tasks","Assignments and reviews"],notifications:["Notifications","Actions and deadlines"],resource:["Resource","Directories"],
 dashboard:["Raga Hub","Daily workspace"],
 takeaway:["Takeaway orders","Orders · Director approval · Weekly kitchen menu"],
 planning:["Event Planning","Weekly planning · Event requirements · Folder view"],
 purchaseGroup:["Purchase Orders","Drinks · CCLG · Linen · Furniture · Ice"],
 orders:["Purchase Orders","Drinks PO"],history:["Purchase Orders","Saved POs"],
 staffing:["Staffing","Staff planning · Suggested quantities · Shifts"],
 staffProfiles:["Staff Profiles","Agencies · Independent staff · Roles · Rates"],
 venues:["Venue","Venue profiles · Halls · Facilities"],
 menu:["Menu Studio","Design & Print Studio"],
 menuGroup:["Menus & Recipes","Food · Drinks packages · Allergens · Recipe Book"],
 recipes:["Menu Card","Cocktails & mocktails"],recipeBook:["Recipe Book","Ingredients · Quantities · Glassware · Garnishes"],
 allergens:["Allergen Database","Dietary declarations · Allergens · May contain"],
 reports:["Reports","Event · Supplier · Staffing reports"],
 kitchen:["Kitchen Dept","Mise en Place · Staffing · Menu · Van Schedule"],
 event:["Event Sheet","Event details · Menu entry · Event management"],
 finance:["Event Accounts","Revenue · Costs · Payments"],
 suppliers:["Supplier Records","Contacts · Categories · Price lists"],
 products:["Products","Product master · Supplier mappings · Prices"],
 admin:["Master Settings","Users · Permissions · Master data · Appearance"],
 routing:["Supplier Routing","Supplier allocation · Order routing"],
 stock:["UNIT Dispatch","Blue Zone · Packing · Dispatch"],
 cclg:["Purchase Orders","CCLG PO"],linen:["Purchase Orders","Linen PO"],furniture:["Purchase Orders","Furniture PO"],ice:["Purchase Orders","Ice PO"]
};
export function workspaceHeading(module,subtitle=""){
 const [title,description]=Object.hasOwn(headings,module)?headings[module]:headings.dashboard;
 return {title,subtitle:subtitle||description};
}
export const navigationAreas=[["home","Home"],["events","Events"],["menus","Menus"],["operations","Operations"],["finance","Finance"],["reports","Reports"],["settings","Settings"]];
export function navigationAreaFor(module){
 if(["dashboard","tasks"].includes(module))return "home";
 if(["overview","proposals","planning","event","tastings"].includes(module))return "events";
 if(["menuGroup","menu","recipes","recipeBook","allergens"].includes(module))return "menus";
 if(["purchaseGroup","orders","history","cclg","linen","furniture","ice","staffing","kitchen","stock","takeaway"].includes(module))return "operations";
 if(module==="finance"||module==="reports")return module;
 if(["admin","resource","products","suppliers","staffProfiles","venues","routing"].includes(module))return "settings";
 return "";
}
export function visibleNavigationAreas(modules){
 return navigationAreas.filter(([key])=>modules.some(module=>navigationAreaFor(module)===key));
}
export const homeCards=[["attention","Needs Attention"],["today","Today’s Events"],["events","Upcoming Events"],["actions","Quick Actions"],["activity","Recent Activity"],["metrics","Workspace metrics"],["progress","Departmental activity"]];
export function inHomePeriod(date,period,now,monday,sunday,after30){
 if(!date)return false;
 return period==="all"||period==="week"&&date>=monday&&date<=sunday||period==="30"&&date>=now&&date<=after30;
}
export function productSearchRows({headers=[],rows=[]}={}){
 const index=key=>headers.findIndex(h=>String(h).toLowerCase()===key);
 const name=index("item"),category=index("category"),id=index("id");
 if(name<0)return [];
 return rows.filter(row=>String(row[name]??"").trim()).map(row=>({
  name:String(row[name]).trim(),category:String(row[category]||""),
  search:[row[name],row[category],row[id]].join(" ")
 }));
}
export function searchWorkspaceRows(rows,value){
 const query=String(value||"").trim().toLowerCase();
 if(query.length<2)return [];
 const words=query.split(/\s+/);
 return rows.filter(row=>words.every(word=>String(row.search||"").toLowerCase().includes(word)));
}
// Operations dashboard — reads only role-filtered existing Planning / PO API results.
// Never builds its own cross-role list or displays invented metrics.
export function mountOperationsDashboard({call,$,can,openWork,navigate,selectEvent,selectTask,newEvent,newDrinks,selectOrder,selectRecipe,getProfile=null}){
 let profile=null,events=[],orders=[],menu=null,progress=[],progressError=false,pending=false,activeMetric="",metricRows={},sourceFailures=[],ordersHasMore=false;
 const el=(tag,label)=>{const n=document.createElement(tag);if(label!==undefined)n.textContent=String(label);return n;};
 const londonDate=()=>new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/London",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
 const dateFormat=iso=>{if(!/^\d{4}-\d{2}-\d{2}/.test(String(iso||"")))return iso||"—";const d=new Date(String(iso).slice(0,10)+"T12:00:00Z");return new Intl.DateTimeFormat("en-GB",{day:"numeric",month:"short",year:"numeric",timeZone:"UTC"}).format(d);};
 const dateOffset=(iso,days)=>{const d=new Date(iso+"T12:00:00Z");d.setUTCDate(d.getUTCDate()+days);return d.toISOString().slice(0,10);};
 const startOfWeek=iso=>{const d=new Date(iso+"T12:00:00Z");return dateOffset(iso,-((d.getUTCDay()+6)%7));};
 const text=(id,value)=>{const n=$(id);if(n){n.textContent=String(value);n.classList.remove("ops-loading-value");if(n.getAttribute("aria-label")==="Loading")n.removeAttribute("aria-label");}};
 const open=(target)=>navigate(target);
 const accessible=(module)=>{
  if(module==="resource")return ["products","suppliers","staffProfiles","venues"].some(accessible);
  if(!profile)return false;
  if(module==="dashboard")return true;
  if(module==="takeaway")return profile.takeaway===true;
  if(module==="tastings")return profile.tastingAccess===true;
  if(module==="proposals")return profile.proposalAccess===true&&!profile.mustReset;
  if(module==="tasks"||module==="overview")return !!profile.portfolioRole;
  if(module==="portfolio")return false;
  if(module==="planning")return can(profile,"planning");
  if(module==="reports")return can(profile,"planning")&&can(profile,"reports");
  if(module==="purchaseGroup")return can(profile,"orders");
  if(module==="menuGroup")return can(profile,"recipeBook")||can(profile,"recipes")||can(profile,"eventSheets","edit")||["menuEvents","menuMaster","menuTemplates","menuClients","menuAdmin"].some(f=>can(profile,f));
  if(module==="orders")return can(profile,"orders","add");
  if(module==="history")return !profile.planningOnly&&can(profile,"orders");
  if(module==="newDrinks")return !profile.planningOnly&&can(profile,"orders","add");
  if(module==="newEvent")return can(profile,"planning","add");
  if(module==="recipes")return can(profile,"recipes")||can(profile,"recipeBook");
  if(module==="recipeBook")return can(profile,"recipeBook");
  if(module==="allergens")return can(profile,"menuMaster");
  if(["cclg","linen","furniture","ice"].includes(module))return can(profile,"orders")&&can(profile,"planning");
  if(module==="staffing")return can(profile,"staffTiming");
  if(module==="venues")return can(profile,"venueProfiles");
  if(module==="staffProfiles")return profile.policyRole?["Admin","Finance"].includes(profile.policyRole):profile.role==="Admin"||profile.finance===true||["OPM","Finance"].includes(profile.planningRole);
  // Keep the Operations modules visible after every Dashboard refresh;
  // the login view also sets these links, but this filter previously hid them again.
  if(module==="event")return can(profile,"eventSheets");
  if(module==="kitchen")return profile.role==="Admin"||can(profile,"kitchenDashboard")||can(profile,"kitchenPacking");
  if(module==="finance")return profile.role==="Admin"||profile.finance===true||profile.policyRole==="Finance"||profile.planningRole==="GM"||(profile.generalManager===true&&can(profile,"planning"));
  if(module==="routing")return profile.role==="Admin";
  if(module==="stock")return (profile.role==="Admin"&&can(profile,"planning"))||(profile.generalManager===true&&can(profile,"kitchenPacking"));
  if(module==="suppliers")return can(profile,"vendors","view");
  if(module==="products")return can(profile,"ingredients","view");
  if(module==="admin")return ["recipes","ingredients","vendors","prices","formulas","menuMaster","menuTemplates","menuAdmin","accounts"].some(f=>can(profile,f));
  if(module==="menu")return $("open-menu-studio")?.hidden===false;
  return false;
 };
 const mobileNav=$("ops-mobile-nav"),moreDialog=$("ops-more-dialog"),searchDialog=$("ops-search-dialog");
 const anchor=document.querySelector('.ops-side-nav [data-ops-module="proposals"]');
 if(anchor&&!document.querySelector('[data-ops-module="tastings"]')){
  const tastings=document.createElement('button');
  tastings.type='button';tastings.dataset.opsModule='tastings';tastings.hidden=true;
  tastings.innerHTML='<svg class="ops-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M2 18h20M4 16a8 8 0 0 1 16 0M12 8V5M10 5h4"/></svg>Food tastings';
  tastings.onclick=()=>document.dispatchEvent(new CustomEvent('raga-tastings',{detail:{path:'/api/tastings'}}));anchor.after(tastings);
 }
 if(anchor&&!document.querySelector('[data-ops-module="takeaway"]')){
  const ta=document.createElement("button");ta.type="button";ta.dataset.opsModule="takeaway";ta.hidden=true;
  ta.innerHTML='<svg class="ops-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M4 8h16v13H4zM8 11V6a4 4 0 0 1 8 0v5"/></svg>Takeaway orders';
  ta.onclick=()=>document.dispatchEvent(new CustomEvent("raga-takeaway"));
  const operationsGroup=document.querySelector('.ops-side-nav [data-ops-module="kitchen"]')?.closest("details");
  if(operationsGroup)operationsGroup.append(ta);else anchor.after(ta);
 }
 const navButtons=()=>[...document.querySelectorAll(".ops-side-nav [data-ops-module]")];
 let activeModule="dashboard";
 const closeDialog=d=>{if(d?.open)d.close();};
 function syncMobile(){
  const visible=navButtons().filter(b=>!b.closest("[hidden]"));
  const areas=visibleNavigationAreas(visible.map(b=>b.dataset.opsModule)).map(([key,label])=>({key,label,links:visible.filter(b=>navigationAreaFor(b.dataset.opsModule)===key)}));
  const title=$("ops-more-title"),list=$("ops-more-links");
  const showDialog=()=>{if(!moreDialog.open)moreDialog.showModal();};
  function routeButton(source){
   const b=source.cloneNode(true);b.removeAttribute("id");b.removeAttribute("data-ops-target");b.removeAttribute("data-ops-module");b.removeAttribute("aria-current");b.className="ops-mobile-link";
   b.addEventListener("click",()=>{closeDialog(moreDialog);if(!source.closest("[hidden]"))source.click();});return b;
  }
  function showAreas(){
   title.textContent="Raga Hub navigation";list.replaceChildren();
   for(const area of areas){const b=el("button",area.label);b.type="button";b.className="ops-mobile-link";b.onclick=()=>showArea(area);list.append(b);}
   showDialog();
  }
  function showArea(area){
   title.textContent=area.label;list.replaceChildren();
   const back=el("button","← All areas");back.type="button";back.onclick=showAreas;list.append(back,...area.links.map(routeButton));showDialog();
  }
  mobileNav.replaceChildren();
  for(const area of ["home","events","operations"].map(key=>areas.find(a=>a.key===key)).filter(Boolean)){
   const b=el("button",area.label);b.type="button";b.className="ops-mobile-link";b.dataset.mobileModule=area.key;
   const svg=area.links[0].querySelector("svg")?.cloneNode(true);if(svg)b.prepend(svg);
   b.setAttribute("aria-haspopup","dialog");b.onclick=()=>{
    const direct=area.key==="home"?area.links.find(n=>n.dataset.opsModule==="dashboard"):
     area.key==="events"?area.links.find(n=>n.dataset.opsModule==="event"):null;
    if(direct)direct.click();else showArea(area);
   };
   mobileNav.append(b);
  }
  if(areas.length>1){
   const b=el("button","More");b.type="button";b.className="ops-mobile-link";b.dataset.mobileModule="more";b.setAttribute("aria-haspopup","dialog");b.setAttribute("aria-label","More areas");
   const svg=document.createElementNS("http://www.w3.org/2000/svg","svg");svg.setAttribute("viewBox","0 0 24 24");svg.setAttribute("class","ops-icon");svg.setAttribute("aria-hidden","true");
   for(const x of [5,12,19]){const c=document.createElementNS(svg.namespaceURI,"circle");c.setAttribute("cx",x);c.setAttribute("cy",12);c.setAttribute("r",1.8);c.setAttribute("fill","currentColor");svg.append(c);}b.prepend(svg);
   b.onclick=showAreas;mobileNav.append(b);
  }
  mobileNav.hidden=!areas.length;syncCurrent();
 }
 function syncCurrent(){
  const area=navigationAreaFor(activeModule),isPrimary=[...mobileNav.children].some(b=>b.dataset.mobileModule===area);
  for(const b of mobileNav.children){
   const selected=b.dataset.mobileModule===area||b.dataset.mobileModule==="more"&&!isPrimary;
   if(selected)b.setAttribute("aria-current","page");else b.removeAttribute("aria-current");
  }
 }
 function applyAccess(){
  for(const node of document.querySelectorAll("[data-ops-module]")){
   const target=node.dataset.opsTarget&&$(node.dataset.opsTarget);
   node.hidden=!accessible(node.dataset.opsModule)||!!(target?.hidden);
  }
  for(const group of document.querySelectorAll(".ops-nav-group"))group.hidden=!group.querySelector("button:not([hidden])");
  const initial=String(profile?.username||"RS").trim().slice(0,2).toUpperCase();
  text("ops-user-menu",initial||"RS");syncMobile();renderRagaHub($("dashboard-home"),profile);
 }
 const status=(txt)=>text("ops-sync-status",txt);
 const card=(symbol,title,detail)=>{
  const div=el("div");div.className="ops-panel-row";
  div.append(el("span",symbol));
  const body=el("div");body.append(el("b",title));
  if(detail)body.append(el("small",detail));
  div.append(body);return div;
 };
 const key=v=>String(v||"").toLowerCase().replace(/[^a-z0-9]/g,"");
 let photos=[],photoURLs=[];
 function releasePhotos(){
  for(const url of photoURLs)URL.revokeObjectURL(url);
  photoURLs=[];photos=[];
  $("ops-insights")?.remove();
 }
 async function venuePhoto(cell,e){
  const current=profile;
  const photo=photos.find(p=>p.venue_id&&p.venue_id===e.venueId)||photos.find(p=>!p.venue_id&&key(p.venue)&&key(p.venue)===key(e.dashboardVenue));
  cell.classList?.add?.("venue-cell");if(!photo||!current?.csrf)return;
  try{
   const r=await fetch("/api/sales",{method:"POST",headers:{"Content-Type":"application/json","X-CSRF-Token":current.csrf},body:JSON.stringify({action:"media",media:photo.id})});
   if(!r.ok||!/^image\/(jpeg|webp|png)/i.test(r.headers.get("content-type")))return;
   const blob=await r.blob();if(current!==profile||!cell.isConnected)return;
   const img=el("img");img.alt="";img.className="venue-thumb";img.src=URL.createObjectURL(blob);photoURLs.push(img.src);cell.prepend(img);
  }catch{}
 }
 function render(){
  if(!profile)return;
  const pageTitle=$("dashboard-home")?.querySelector?.(".ops-hero h2");if(pageTitle)pageTitle.textContent="Raga Hub";
  const term="",venue=$("ops-venue").value,period=$("ops-period").value;
  const now=londonDate(),monday=startOfWeek(now),sunday=dateOffset(monday,6),after30=dateOffset(now,29);
  const week=events.filter(e=>e.date>=monday&&e.date<=sunday&&(!venue||e.dashboardVenue===venue));
  const relevant=events.filter(e=>{
   const v=e.dashboardVenue||"Venue not set";
   if(venue&&v!==venue)return false;
   if(term&&![e.title,e.no,e.dashboardVenue,e.date].join(" ").toLowerCase().includes(term))return false;
   return period==="all"||period==="week"&&e.date>=monday&&e.date<=sunday||period==="30"&&e.date>=now&&e.date<=after30;
  }).sort((a,b)=>String(a.date||"").localeCompare(String(b.date||"")));
  text("ops-kpi-events",sourceFailures[0]?"Unavailable":accessible("planning")||can(profile,"kitchenDashboard")?relevant.length:"N/A");
  text("ops-kpi-events-label","Events in selected date range");
  text("ops-kpi-orders",sourceFailures[1]?"Unavailable":accessible("history")?orders.filter(o=>inHomePeriod(String(o.eventDate||o.event_date||"").slice(0,10),period,now,monday,sunday,after30)&&(!venue||o.venue===venue)).length+(ordersHasMore?"+":""):"N/A");
  const hasMenu=menu?.migrated===true&&typeof menu.counts?.pendingMenus==="number";
  text("ops-kpi-menus",hasMenu&&period==="all"&&!venue?menu.counts.pendingMenus:"Unavailable");
  text("ops-kpi-menus-label",hasMenu?"All dates and venues":"Date-filtered approval count unavailable");
  const staffingEvents=relevant.filter(e=>e.staffing?.status||e.staffingStatus||e.bookings?.Staffing?.status);
  const incomplete=staffingEvents.filter(e=>!/(complete|confirmed|finalis|booked|approved)/i.test(String(e.staffing?.status||e.staffingStatus||e.bookings?.Staffing?.status)));
  text("ops-kpi-staff",sourceFailures[0]?"Unavailable":staffingEvents.length?incomplete.length:"N/A");
  const eventLabel=e=>[e.no||e.title||"Event",e.dashboardVenue,dateFormat(e.date)].filter(Boolean).join(" · ");
  metricRows={
   events:{title:"Events in selected date range",rows:relevant.map(eventLabel),eventRows:relevant,target:accessible("planning")?"open-planning":""},
   orders:{title:"Saved Drinks POs",rows:orders.filter(o=>inHomePeriod(String(o.eventDate||o.event_date||"").slice(0,10),period,now,monday,sunday,after30)&&(!venue||o.venue===venue)).map(o=>[o.number||o.poNumber||o.po_number||"Saved PO",o.venue,o.eventDate||o.event_date].filter(Boolean).join(" · ")),target:accessible("history")?"po-history-open":""},
   menus:{title:"Menus awaiting approval",rows:null,target:accessible("event")?"open-ops-event-sheet":""},
   staff:{title:"Staffing to finalise",rows:incomplete.map(eventLabel),eventRows:incomplete,target:accessible("staffing")?"open-staffing":""}
  };
  if(activeMetric==="day")activeMetric="";
  renderMetric();
  renderProgress(relevant,monday,sunday,now,after30,term,venue,period);
  for(const url of photoURLs)URL.revokeObjectURL(url);photoURLs=[];
  const today=$("home-today-list");today.replaceChildren();
  const todayEvents=relevant.filter(e=>e.date===now);
  if(sourceFailures[0])today.append(el("p","Today's events unavailable. Refresh to retry."));
  else if(!todayEvents.length)today.append(el("p","No authorised events today in this selection."));
  else for(const e of todayEvents){const b=el("button",[e.title||e.no,e.dashboardVenue].filter(Boolean).join(" · "));b.type="button";b.onclick=()=>selectEvent?.(e);today.append(b);}
  for(const [key,allowed] of Object.entries({events:accessible("planning")||can(profile,"kitchenDashboard"),orders:accessible("history"),menus:can(profile,"menuAdmin"),staff:accessible("staffing")})){
   const card=document.querySelector('[data-kpi-detail="'+key+'"]');if(card)card.hidden=!allowed;
  }
  const rows=$("ops-upcoming-events");rows.replaceChildren();
  const upcoming=relevant.filter(e=>e.date>=now).slice(0,5);
  if(!upcoming.length){const row=el("tr"),cell=el("td",sourceFailures[0]?"Events unavailable. Refresh to retry.":events.length?"No matching upcoming events.":"No accessible event records.");cell.colSpan=4;row.append(cell);rows.append(row);}
  for(const e of upcoming){
   const row=el("tr"),title=el("td",e.title||"Event "+(e.no||"")),v=el("td",e.dashboardVenue||"—"),date=el("td",dateFormat(e.date));
   title.className="ops-event-title";void venuePhoto(v,e);
   if(selectEvent&&(accessible("planning")||can(profile,"kitchenDashboard"))){const button=el("button",title.textContent);button.type="button";button.className="secondary";button.addEventListener("click",()=>selectEvent(e));title.replaceChildren(button);}
   const statusCell=el("td"),code=e.sheetStatus==="Final"?"Y":"N",pill=el("span",code);pill.title=e.sheetStatus||"Event Sheet not final";
   pill.className="ops-status-pill "+(code==="Y"?"good":"info");
   statusCell.append(pill);row.append(title,v,date,statusCell);rows.append(row);
  }
  const priorities=$("ops-priority-list");priorities.replaceChildren();
  const flagged=[];
  for(const e of relevant){
   if(e.date<now)continue;
   if(e.dispatch==="Needs reprint")flagged.push({e,label:"Reprint UNIT list",urgent:true});
   else if(e.dispatch==="Needs review")flagged.push({e,label:"Review UNIT list",urgent:false});
   if(e.po?.status==="Needs review")flagged.push({e,label:"Review Drinks PO",urgent:false});
   for(const [kind,status] of Object.entries(e.mailStatus||{}))if(status!=="Submitted"&&status)flagged.push({e,label:kind+" · "+status,urgent:status==="Resend required"});
   if(e.mailStatusUnavailable)flagged.push({e,label:"Mail amendment status unavailable",urgent:false});
   for(const [field,label] of [["cclg","CCLG"],["linen","Linen"],["furniture","Furniture"],["ice","Ice"]])if(e[field]?.routingUpdates?.length)flagged.push({e,label:"Review "+label+" PO routing",urgent:false});
   const p=progress.find(x=>x.id===e.id);
   if(p?.allergenReprints?.length)flagged.push({e,label:"Reprint allergen summary",urgent:true});
   for(const doc of p?.documentPrints||[])if(doc.status==="Reprint required"||doc.status==="Review required")flagged.push({e,label:(doc.status==="Reprint required"?"Reprint ":"Review ")+doc.kind+" Event Sheet",urgent:doc.status==="Reprint required"});
   if(p?.menuChange)flagged.push({e,label:"Review menu approval",urgent:false});
  }
  flagged.sort((a,b)=>Number(b.urgent)-Number(a.urgent)||String(a.e.date).localeCompare(String(b.e.date)));
  for(const {e,label,urgent} of flagged.slice(0,10)){
   const row=el("div");row.className="ops-panel-row"+(urgent?" ops-warning":"");
   const b=el("button",label+" · "+(e.title||e.no||"Event"));b.type="button";b.className="secondary";b.disabled=!selectEvent;b.addEventListener("click",()=>selectEvent?.(e));
   row.append(el("span",urgent?"!":"•"),b,el("small",[e.dashboardVenue,dateFormat(e.date)].filter(Boolean).join(" · ")));priorities.append(row);
  }
  if(flagged.length>10)priorities.append(el("small","Showing 10 of "+flagged.length+" review alerts."));
  if(!flagged.length){const hint=el("p",sourceFailures[0]||progressError?"Priority data incomplete. Refresh to retry.":"No review flags on visible upcoming events.");hint.className="ops-empty";priorities.append(hint);}
  const activity=$("ops-activity-list");activity.replaceChildren();
  const stamp=v=>{const n=typeof v==="number"?v:Date.parse(v||"");return Number.isFinite(n)?n:0;};
  const recent=orders.filter(o=>inHomePeriod(String(o.eventDate||o.event_date||"").slice(0,10),period,now,monday,sunday,after30)&&(!venue||o.venue===venue))
   .sort((a,b)=>stamp(b.updatedAt??b.updated_at??b.created_at)-stamp(a.updatedAt??a.updated_at??a.created_at)).slice(0,5);
  const updates=[
   ...recent.map(o=>({time:stamp(o.updatedAt??o.updated_at??o.created_at),label:(o.number||o.poNumber||o.po_number||"Saved PO")+" · "+(o.venue||"Venue"),detail:o.eventName||o.event_name||"",open:()=>selectOrder?.(o)})),
   ...relevant.filter(e=>stamp(e.updatedAt??e.updated_at)>0).map(e=>({time:stamp(e.updatedAt??e.updated_at),label:e.title||e.no||"Event",detail:e.dashboardVenue,open:()=>selectEvent?.(e)}))
  ].sort((a,b)=>b.time-a.time).slice(0,5);
  for(const item of updates){const row=el("button",[item.label,item.detail].filter(Boolean).join(" · "));row.type="button";row.onclick=item.open;activity.append(row);}
  if(!updates.length){const p=el("p",sourceFailures[1]||sourceFailures[0]?"Recent activity unavailable. Refresh to retry.":"No accessible recent activity in this selection.");p.className="ops-empty";activity.append(p);}

 }
 function renderProgress(relevant,monday,sunday,now,after30,term,venue,period){
  const body=$("ops-event-progress-list");if(!body)return;body.replaceChildren();
  const visible=progress.filter(p=>{
   const e=events.find(e=>e.id===p.id);if(e)return relevant.some(r=>r.id===p.id);
   return !venue&&(!term||[p.no,p.title,p.date].join(" ").toLowerCase().includes(term))&&(period==="all"||period==="week"&&p.date>=monday&&p.date<=sunday||period==="30"&&p.date>=now&&p.date<=after30);
  });
  text("ops-progress-count",progressError?"Unavailable":visible.length?visible.length+" events":"No records");
  if(progressError){body.append(el("p","Event Sheet progress unavailable."));return;}
  if(!visible.length){body.append(el("p","No event completion records in this period."));return;}
  const human=k=>String(k).replace(/([a-z])([A-Z])/g,"$1 $2").replace(/_/g," ");
  function valueTree(v,depth=0){
   if(v==null||v==="")return el("span","Not recorded");
   if(typeof v!=="object")return el("span",String(v));
   const ul=el("ul");
   const pairs=Array.isArray(v)?v.map(x=>["",x]):Object.entries(v);
   for(const [k,x] of pairs){const li=el("li");if(k)li.append(el("b",human(k)+": "));li.append(valueTree(x,depth+1));ul.append(li);}
   if(!pairs.length)ul.append(el("li","No entries recorded — verify if applicable."));return ul;
  }
  function releaseDetails(parent,s){
   if(s.status!=="Complete"||!s.value)return;
   const d=el("details");d.append(el("summary","Released planning information"),valueTree(s.value));if(s.reviewNote)d.append(el("p","Co-Ordinator review note: "+s.reviewNote));parent.append(d);
  }
  for(const p of visible){
   const row=el("details");row.className="ops-progress-row";
   const summary=el("summary"),caption=el("span",[p.no||p.id,p.title,dateFormat(p.date)].filter(Boolean).join(" · ")),meter=el("progress"),label=el("strong",p.percent+"%");
   meter.max=100;meter.value=p.percent;meter.setAttribute("aria-label",p.complete+" of "+p.total+" whole sections complete; partial sessions included");meter.className=p.percent===100?"complete":p.percent>=70?"advanced":"pending";
   summary.append(caption,meter,label,el("small",p.complete+"/"+p.total+" · "+(p.final?"Final approved":"Preliminary planning")));row.append(summary);
   if(p.allergenReprints?.length){const warning=el("strong",p.allergenReprints.map(r=>r.department+" · Allergen Summary reprint required").join(" / "));warning.className="ops-warning";warning.setAttribute("role","status");summary.append(warning);}
   if(p.allergenPrintReviewUnavailable){const warning=el("small","Printed allergen summary needs current-menu review.");warning.className="ops-warning";summary.append(warning);}
   if(p.menuChange){const flag=el("strong",p.menuChange.approvals.declined?"Menu change declined":"Menu changes · approval pending");summary.append(flag);const target=el("section");target.className="ops-work-panel";row.append(target);const current=profile;void import("./menu-change-controls.mjs").then(m=>{if(target.isConnected&&profile===current)return m.mountMenuChangeNotification({host:target,call,eventId:p.id,proposal:p.menuChange,active:()=>target.isConnected&&profile===current,onChange:()=>refresh()});}).catch(()=>{if(target.isConnected)target.textContent="Menu approval controls unavailable.";});}
   if(p.handoverNotice){const n=p.handoverNotice;const notice=el("p","Final handover · Revision "+n.revision+" · "+n.sections+" released section(s) / meal(s)"+(n.review?" · "+n.review+" require review":""));notice.className="ops-work-note";row.append(notice);}
   if(selectEvent&&events.some(e=>e.id===p.id)){const b=el("button","Open selected event");b.type="button";b.addEventListener("click",()=>selectEvent(events.find(e=>e.id===p.id)));row.append(b);}
   const ul=el("ul");
   for(const s of p.sections){
    const li=el("li",s.label+" — "+s.status+(s.status==="Needs review"?" · changed information requires review":""));li.className="ops-progress-"+s.status.toLowerCase().replace(/[^a-z0-9]+/g,"-");releaseDetails(li,s);
    if(s.units?.length){const sub=el("ul");for(const u of s.units){const unit=el("li",u.label+" — "+u.status);unit.className="ops-progress-"+u.status.toLowerCase().replace(/[^a-z0-9]+/g,"-");releaseDetails(unit,u);sub.append(unit);}li.append(sub);}
    ul.append(li);
   }row.append(ul);body.append(row);
  }
 }
 function renderMetric(){
  const panel=$("ops-kpi-detail"),list=$("ops-kpi-detail-list"),item=metricRows[activeMetric];
  if(!panel||!list)return;
  panel.hidden=!item;
  for(const node of document.querySelectorAll("[data-kpi-detail]"))node.setAttribute("aria-expanded",String(!!item&&node.dataset.kpiDetail===activeMetric));
  list.replaceChildren();
  if(!item)return;
  text("ops-kpi-detail-title",item.title);
  if(item.rows?.length){const ul=el("ul");for(const [index,label] of item.rows.entries()){const li=el("li"),event=item.eventRows?.[index];if(event&&selectEvent&&(accessible("planning")||can(profile,"kitchenDashboard"))){const b=el("button",label);b.type="button";b.className="secondary";b.addEventListener("click",()=>selectEvent(event));li.append(b);}else li.textContent=label;ul.append(li);}list.append(ul);}
  else list.append(el("p",item.rows===null?"Event-level approval records are not available in the dashboard response. Open the authorised menu workspace to review.":"No matching records in the current accessible data."));
  if(item.target){const button=el("button","Open workspace");button.type="button";button.addEventListener("click",()=>open(item.target));list.append(button);}
 }
 for(const node of document.querySelectorAll("[data-kpi-detail]")){
  const activate=()=>{activeMetric=activeMetric===node.dataset.kpiDetail?"":node.dataset.kpiDetail;renderMetric();};
  node.addEventListener("click",activate);
  node.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();activate();}});
 }
 $("ops-kpi-detail-close")?.addEventListener("click",()=>{const previous=activeMetric;activeMetric="";renderMetric();document.querySelector('[data-kpi-detail="'+previous+'"]')?.focus();});
 let alertEpoch=0;
 const clearAlerts=()=>{alertEpoch++;$("ops-task-alerts")?.replaceChildren();if($("ops-task-alerts"))$("ops-task-alerts").hidden=true;};
 async function refreshTaskAlerts(){
  const box=$("ops-task-alerts"),current=profile,ticket=++alertEpoch;
  if(!box)return;
  box.replaceChildren();box.hidden=true;
  const active=()=>ticket===alertEpoch&&profile===current&&(!getProfile||getProfile()===current)&&!$("dashboard-home")?.hidden;
  if(!current||!active()||!can(current,"planning"))return;
  const role=current.policyRole||current.role,views=[];
  if(["Admin","Planner","GM","Standard user"].includes(role)&&can(current,"eventSheets"))views.push("planner");
  if(role==="Admin"||role==="Finance"||current.finance===true)views.push("finance");
  if(!views.length)return;
  box.hidden=false;const head=el("b","Task notifications"),message=el("p","Checking current task deadlines…"),retry=el("button","Refresh alerts");retry.type="button";retry.disabled=true;retry.addEventListener("click",()=>{if(active())void refreshTaskAlerts();});
  box.append(head,message,retry);
  try{
   const results=await Promise.allSettled(views.map(async view=>{
    const pages=[];let first=null,last=null;
    for(let page=0;page<5;page++){
     if(!active())return null;
     const result=await call("/api/ops/tasks?view="+view+"&notifications=1&upcoming=1&page="+page+(first?"&from="+encodeURIComponent(first.range.from)+"&to="+encodeURIComponent(first.range.to):""));
     if(!active())return null;
     if(first&&!sameSummaryScope(first,result,page))throw Error("Task scope changed; refresh alerts.");
     first??=result;last=result;pages.push(result.alerts);if(!result.hasMore)break;
    }
    return {view,range:first.range,complete:!last.hasMore,scanned:Math.min(first.totalEvents,pages.length*first.pageSize),totalEvents:first.totalEvents,...combineTaskAlerts(pages)};
   }));
   if(!active())return;
   const success=results.filter(x=>x.status==="fulfilled"&&x.value).map(x=>x.value);
   const failed=views.length-success.length,totals=combineTaskAlerts(success),partial=failed>0||success.some(x=>!x.complete);
   message.textContent=success.length?(partial?"Partial results · ":"")+totals.overdue+" overdue · "+totals.dueToday+" due today · "+totals.upcoming+" due soon":"Task alerts unavailable. Refresh to retry.";
   for(const v of success){const caption=el("small",(v.view==="finance"?"Finance":"Co-Ordinator")+" · "+v.range.from+" to "+v.range.to+" · "+v.scanned+"/"+v.totalEvents+" events checked");box.append(caption);}
   if(partial)box.append(el("p","Some task records were not checked. Open Event Planning or Finance for the full overview."));
   const grouped=eventAlertGroups(totals.rows);
   for(const group of grouped.slice(0,3)){
    const first=group[0],event=events.find(e=>e.id===first.eventId);
    const card=el("details"),title=el("summary",[first.eventNo||event?.no||"Event",event?.venue,group.length+(group.length===1?" task":" tasks"),first.severity].filter(Boolean).join(" · "));
    title.style.cursor="pointer";card.append(title);box.append(card);
    for(const task of group){const row=el("div"),button=el("button",task.label+" · "+task.eventNo);button.type="button";button.className="secondary";button.addEventListener("click",()=>{if(active())void selectTask?.(task.workspace,events.find(e=>e.id===task.eventId)||{id:task.eventId,no:task.eventNo});});row.className="ops-panel-row";row.append(el("span",task.severity==="overdue"?"!":"•"),button,el("small",(task.severity==="overdue"?"Overdue":task.severity==="today"?"Due today":"Due soon")+" · "+dateFormat(task.dueDate)));card.append(row);}}
   if(grouped.length>3||totals.total>totals.rows.length){const more=el("button","All notifications");more.type="button";more.onclick=()=>openWork?.("notifications");box.append(more)}
  }catch(e){if(active())message.textContent="Task alerts unavailable. Refresh to retry.";}
  finally{if(active())retry.disabled=false;}
 }
 async function refresh(){
  if(!profile||pending)return;const current=profile;pending=true;status("Refreshing records for your current account…");
  const tasks=[
   accessible("planning")?call("/api/planning"):can(profile,"kitchenDashboard")?call("/api/ops/events"):Promise.resolve(null),
   accessible("history")?call("/api/po/orders?offset=0"):Promise.resolve(null),
   can(profile,"menuAdmin")?call("/api/menu/admin/overview"):Promise.resolve(null),
   (accessible("planning")||can(profile,"kitchenDashboard"))?call("/api/ops/event-sections"):Promise.resolve(null)
  ];
  if(accessible("proposals")&&current.csrf)tasks.push(call("/api/sales","POST",{action:"venuePhotos"}).catch(()=>null));
  const done=await Promise.allSettled(tasks);
  if(profile!==current)return;
  releasePhotos();photos=done[4]?.value?.photos||[];
  sourceFailures=done.map(x=>x.status==="rejected");let failures=0;
  if(done[0].status==="fulfilled"&&done[0].value){
   const data=done[0].value.state||{events:done[0].value.events||[]},vs=new Map([...data.venues||[],...data.temporaryVenues||[]].map(v=>[String(v.id),v.name]));
   events=(data.events||[]).map(e=>({...e,dashboardVenue:vs.get(String(e.venueId))||e.venueName||e.venue||""}));
  }else if(done[0].status==="rejected"){events=[];failures++;}
  if(done[1].status==="fulfilled"&&done[1].value){orders=done[1].value.orders||[];ordersHasMore=done[1].value.nextOffset!=null;}
  else if(done[1].status==="rejected"){orders=[];ordersHasMore=false;failures++;}
  if(done[2].status==="fulfilled")menu=done[2].value;
  else if(done[2].status==="rejected"){menu=null;failures++;}
  progressError=done[3].status==="rejected";progress=done[3].status==="fulfilled"?done[3].value?.events||[]:[];
  const select=$("ops-venue"),selected=select.value;select.replaceChildren();
  const any=el("option","All venues");any.value="";select.append(any);
  for(const v of [...new Set(events.map(e=>e.dashboardVenue).filter(Boolean))].sort()){
   const o=el("option",v);o.value=v;select.append(o);
  }
  if([...select.options].some(o=>o.value===selected))select.value=selected;
  render();status(failures?failures+" data source(s) unavailable; available records shown.":"Live records loaded. Only your assigned event and permitted order data are shown.");
  pending=false;
 }
 let searchEpoch=0,searchRows=[],searchLoading=false,searchNotes=[];
 const searchInput=$("ops-search");
 function resetSearch(){
  searchEpoch++;searchRows=[];searchNotes=[];searchLoading=false;searchInput.value="";$("ops-search-results").replaceChildren();text("ops-search-message","Enter at least two characters.");
 }
 function renderSearch(){
  const query=searchInput.value.trim().toLowerCase(),host=$("ops-search-results");host.replaceChildren();
  if(query.length<2){text("ops-search-message","Enter at least two characters.");return;}
  const matches=searchWorkspaceRows(searchRows,query);
  text("ops-search-message",(searchLoading?"Searching… ":matches.length+" matching result(s). ")+searchNotes.join(" "));
  for(const group of ["Modules","Events","Saved Drinks POs","Products","Drink recipes"]){
   const rows=matches.filter(r=>r.group===group);if(!rows.length)continue;
   const section=el("section");section.append(el("h3",group));
   for(const row of rows.slice(0,12)){
    const b=el("button");b.type="button";b.className="ops-search-result";b.append(el("strong",row.title),el("small",row.detail||""));
    b.addEventListener("click",()=>{if(!profile||!searchDialog.open)return;closeDialog(searchDialog);void row.action();});section.append(b);
   }
   if(rows.length>12)section.append(el("small","Showing 12 of "+rows.length+"; refine your search."));
   host.append(section);
  }
 }
 async function openSearch(){
  if(!profile||$("workspace").hidden||searchDialog.open)return;
  resetSearch();const ticket=searchEpoch,current=profile;searchDialog.showModal();searchInput.focus();
  const active=()=>ticket===searchEpoch&&profile===current&&(!getProfile||getProfile()===current)&&searchDialog.open;
  const add=(group,title,detail,search,action)=>searchRows.push({group,title:String(title||""),detail:String(detail||""),search:String(search||""),action});
  for(const b of navButtons().filter(b=>!b.hidden)){
   const key=b.dataset.opsModule;
   const extra={stock:"warehouse dispatch ops unit prep",menuGroup:"menu card recipes allergens packages",planning:"weekly planning",menu:"print studio design",resource:"directories",tasks:"portfolio allocation"}[key]||"";
   add("Modules",b.textContent.trim(),"",b.textContent+" "+extra,()=>{if(!b.hidden)b.click();});
  }
  for(const id of ["open-po","open-cclg","open-linen","open-furniture","open-ice","po-history-open","ops-products-link","ops-suppliers-link","open-venues","open-staff-profiles","open-food-recipes","open-allergen-db","open-soft-packages","open-drinks-packages"]){
   const target=$(id);
   if(target&&!target.hidden&&!target.disabled)add("Modules",target.textContent.trim(),"",target.textContent,()=>{if(!target.hidden&&!target.disabled)target.click();});
  }
  searchLoading=true;renderSearch();
  const jobs=[];
  if(accessible("products")&&!$("ops-products-link").hidden)jobs.push((async()=>{
   const data=await call("/api/admin/studio/master/ingredients");if(!active())return;
   for(const item of productSearchRows(data)){
    add("Products",item.name,item.category,item.search,()=>{
     if(!accessible("products")||$("ops-products-link").hidden)return;
     document.dispatchEvent(new CustomEvent("ops:open-related-settings",{detail:{pane:"ingredients",view:"catalogue",productQuery:item.name}}));
    });
   }
  })().catch(()=>{if(active())searchNotes.push("Product search unavailable.");}));
  if(accessible("planning")||can(current,"kitchenDashboard"))jobs.push((async()=>{
   const data=await call(accessible("planning")?"/api/planning":"/api/ops/events");if(!active())return;
   const state=data.state||{events:data.events||[]},venues=new Map((state.venues||[]).map(v=>[String(v.id),v.name]));
   for(const e of state.events||[]){const venue=venues.get(String(e.venueId))||e.venueName||e.venue||"";const detail=[e.no,venue,dateFormat(e.date)].filter(Boolean).join(" · ");add("Events",e.title||e.no||"Event",detail,[e.title,e.no,e.bookingCode,e.importRef,e.brideName,e.groomName,venue,e.date,e.date?.split("-").reverse().join("/")].join(" "),()=>selectEvent?.({...e,dashboardVenue:venue}));}
  })().catch(()=>{if(active())searchNotes.push("Events unavailable.");}));
  if(accessible("history"))jobs.push((async()=>{
   let offset=0;const seen=new Set();for(let page=0;page<5;page++){
    const result=await call("/api/po/orders?offset="+encodeURIComponent(offset));if(!active())return;
    for(const o of result.orders||[]){if(seen.has(o.id))continue;seen.add(o.id);const title=o.number||o.poNumber||o.po_number||"Saved PO",detail=[o.eventName||o.event_name,o.venue,o.eventDate||o.event_date].filter(Boolean).join(" · ");add("Saved Drinks POs",title,detail,title+" "+detail,()=>selectOrder?.(o));}
    if(result.nextOffset==null)return;
    if(result.nextOffset===offset)break;offset=result.nextOffset;
   }
   if(active())searchNotes.push("Older Drinks POs may not be included; use Saved POs for the full archive.");
  })().catch(()=>{if(active())searchNotes.push("Saved Drinks POs unavailable or incomplete.");}));
  if(accessible("recipeBook"))jobs.push((async()=>{
   const result=await call("/api/catalog/recipes");if(!active())return;
   for(const r of result.items||[]){const ingredients=[...(r.ingredients||[]),...(r.glassware||[]),...(r.garnish||[])].map(x=>x.name);add("Drink recipes",r.name,r.category,[r.name,r.category,...ingredients].join(" "),()=>selectRecipe?.(r));}
  })().catch(()=>{if(active())searchNotes.push("Drink recipes unavailable.");}));
  await Promise.all(jobs);if(active()){searchLoading=false;renderSearch();}
 }
 searchInput.addEventListener("input",renderSearch);
 $("ops-search-open").addEventListener("click",()=>void openSearch());
 searchDialog.addEventListener("close",()=>{if(!searchDialog.open)resetSearch();});
 for(const dialog of [searchDialog,moreDialog])dialog.querySelector("[data-close-dialog]").addEventListener("click",()=>closeDialog(dialog));
 document.addEventListener("keydown",e=>{
  if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="k"&&profile&&!$("workspace").hidden){e.preventDefault();void openSearch();}
 });
 $("ops-new-drinks").addEventListener("click",()=>{if(accessible("newDrinks"))void newDrinks?.();});
 $("ops-new-event").addEventListener("click",()=>{if(accessible("newEvent"))void newEvent?.();});

 const homeCardKeys=new Set(homeCards.map(([key])=>key));
 function navigationPreferenceKey(){
  const id=profile?.id||profile?.username;return id?"raga.home.navigation.v1."+encodeURIComponent(String(id)):"";
 }
 function navigationPreferences(){
  try{const p=JSON.parse(localStorage.getItem(navigationPreferenceKey())||"{}")||{};return {landing:typeof p.landing==="string"?p.landing:"",favorites:Array.isArray(p.favorites)?p.favorites.filter(x=>typeof x==="string"):[]};}catch{return {};}
 }
 function permittedDestinations(){
  return navButtons().filter(b=>!b.closest("[hidden]")&&b.dataset.opsTarget&&b.dataset.opsModule!=="dashboard")
   .filter((b,i,all)=>all.findIndex(x=>x.dataset.opsModule===b.dataset.opsModule)===i);
 }
 function saveNavigationPreferences(value){
  try{const key=navigationPreferenceKey();if(key)localStorage.setItem(key,JSON.stringify(value));}catch{}
 }
 function renderNavigationPreferences(box){
  const prefs=navigationPreferences(),destinations=permittedDestinations();
  const heading=el("strong","Navigation preferences"),label=el("label","Landing page"),select=el("select");
  select.append(new Option("Home",""),...destinations.map(b=>new Option(workspaceHeading(b.dataset.opsModule).title,b.dataset.opsModule)));
  select.value=destinations.some(b=>b.dataset.opsModule===prefs.landing)?prefs.landing:"";
  select.onchange=()=>{prefs.landing=select.value;saveNavigationPreferences(prefs);};
  label.append(select);box.append(heading,label,el("small","Favourite workspaces"));
  for(const b of destinations){
   const row=el("label"),check=el("input");check.type="checkbox";check.checked=(prefs.favorites||[]).includes(b.dataset.opsModule);
   check.onchange=()=>{const set=new Set(prefs.favorites||[]);if(check.checked)set.add(b.dataset.opsModule);else set.delete(b.dataset.opsModule);
    prefs.favorites=[...set];saveNavigationPreferences(prefs);renderFavorites();};
   row.append(check,document.createTextNode(workspaceHeading(b.dataset.opsModule).title));box.append(row);
  }
  const reset=el("button","Reset navigation");reset.type="button";reset.onclick=()=>{saveNavigationPreferences({});applyHomePreferences(profile);};box.append(reset);
 }
 function renderFavorites(){
  const home=$("dashboard-home");if(!home)return;
  let bar=$("raga-home-favorites");if(!bar){bar=el("div");bar.id="raga-home-favorites";bar.className="raga-home-action-links";home.prepend(bar);}
  const favorites=navigationPreferences().favorites||[];
  bar.replaceChildren(...permittedDestinations().filter(b=>favorites.includes(b.dataset.opsModule)).map(b=>{
   const link=el("button",workspaceHeading(b.dataset.opsModule).title);link.type="button";link.onclick=()=>b.click();return link;
  }));bar.hidden=!bar.children.length;
 }
 function openPreferred(){
  const landing=navigationPreferences().landing;
  const b=permittedDestinations().find(n=>n.dataset.opsModule===landing);
  if(!b)return false;b.click();return true;
 }
 function applyHomePreferences(current){
  const box=$("home-card-preferences");if(!box||!current)return;
  const identity=String(current.id||current.username||"");let hidden=[];
  const storageKey=identity?"raga.home.cards.v1."+encodeURIComponent(identity):"";
  try{hidden=JSON.parse(storageKey?localStorage.getItem(storageKey)||"[]":"[]");}catch{}
  if(!Array.isArray(hidden))hidden=[];
  const apply=()=>{for(const node of document.querySelectorAll("[data-home-card]"))node.hidden=hidden.includes(node.dataset.homeCard);};
  box.replaceChildren();
  for(const [key,label] of homeCards){
   const row=el("label"),input=el("input");input.type="checkbox";input.checked=!hidden.includes(key);
   input.onchange=()=>{hidden=hidden.filter(k=>k!==key&&homeCardKeys.has(k));if(!input.checked)hidden.push(key);apply();try{if(storageKey)localStorage.setItem(storageKey,JSON.stringify(hidden));}catch{}};
   row.append(input,document.createTextNode(label));box.append(row);
  }
  renderNavigationPreferences(box);renderFavorites();apply();
 }
 function syncHomeTools(){
  const allowed={tasks:!!profile?.portfolioRole,notifications:!!profile?.portfolioRole,enquiry:accessible("proposals"),planning:accessible("planning")};
  for(const node of document.querySelectorAll("[data-home-tool],[data-home-action]")){
   const key=node.dataset.homeTool||node.dataset.homeAction;
   if(Object.hasOwn(allowed,key))node.hidden=!allowed[key];
  }
 }
 for(const node of document.querySelectorAll("[data-home-tool],[data-home-action]"))node.addEventListener("click",()=>{
  const key=node.dataset.homeTool||node.dataset.homeAction;
  if(key==="search")$("ops-search-open").click();
  if(key==="tasks"&&profile?.portfolioRole)openWork?.("tasks");
  if(key==="notifications"&&profile?.portfolioRole)openWork?.("notifications");
  if(key==="events"){if(document.querySelector('[data-home-card="events"]')?.hidden&&accessible("planning"))open("open-planning");else $("ops-upcoming-events").scrollIntoView({block:"center"});}
  if(key==="account")$("ops-user-menu").click();
  if(key==="planning"&&accessible("planning"))open("open-planning");
  if(key==="enquiry"&&accessible("proposals"))document.dispatchEvent(new CustomEvent("raga-home-new-enquiry"));
 });
 $("ops-period").addEventListener("change",render);
 $("ops-venue").addEventListener("change",render);
 $("ops-priorities-toggle").addEventListener("click",()=>{if(getProfile?.()?.portfolioRole&&openWork)return openWork("notifications");open("open-dashboard");$("ops-priorities").scrollIntoView({behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth",block:"center"});});
 const accountDialog=$("raga-account-dialog");
 $("ops-user-menu").addEventListener("click",()=>{
  if(!profile)return;
  text("raga-account-name",[profile.username,profile.role].filter(Boolean).join(" · "));
  const density=$("raga-density");if(density)$("raga-account-density").append(density);
  if(!accountDialog.open)accountDialog.showModal();
 });
 $("raga-account-close").addEventListener("click",()=>accountDialog.close());
 $("raga-account-password").addEventListener("click",()=>{accountDialog.close();$("open-password")?.click();});
 for(const b of document.querySelectorAll("[data-ops-target]"))b.addEventListener("click",()=>{if(!b.hidden)open(b.dataset.opsTarget);});
 return {
  openPreferred,
  open(next){if(profile!==next){releasePhotos();closeDialog(searchDialog);closeDialog(moreDialog);pending=false;events=[];orders=[];menu=null;progress=[];progressError=false;sourceFailures=[];ordersHasMore=false;activeMetric="";metricRows={};renderMetric();resetSearch();for(const id of ["events","orders","menus","staff"]){const n=$("ops-kpi-"+id);n.textContent="";n.classList.add("ops-loading-value");n.setAttribute("aria-label","Loading");}for(const id of ["ops-priority-list","ops-activity-list","ops-event-progress-list"]){const n=el("span");n.className="ops-skeleton";n.setAttribute("aria-label","Loading");$(id).replaceChildren(n);}const tr=el("tr"),td=el("td"),sk=el("span");td.colSpan=4;sk.className="ops-skeleton";sk.setAttribute("aria-label","Loading events");td.append(sk);tr.append(td);$("ops-upcoming-events").replaceChildren(tr);text("ops-progress-count","");}profile=next;applyAccess();applyHomePreferences(next);syncHomeTools();refresh();void refreshTaskAlerts();},
  refresh,
  clear(){renderRagaHub($("dashboard-home"),null);releasePhotos();clearAlerts();closeDialog(searchDialog);closeDialog(moreDialog);if(accountDialog.open)accountDialog.close();resetSearch();profile=null;pending=false;events=[];orders=[];menu=null;progress=[];progressError=false;activeMetric="";metricRows={};renderMetric();},
  highlight(module,subtitle=""){
   activeModule=module;syncCurrent();
   document.dispatchEvent?.(new CustomEvent("ops:settings-context",{detail:module}));
   for(const b of navButtons()){if(b.dataset.opsModule===({menu:"menuGroup",recipeBook:"menuGroup",recipes:"menuGroup",allergens:"menuGroup",stock:"kitchen",proposals:"proposals",routing:"admin"}[module]||module)){b.setAttribute("aria-current","page");const group=b.closest("details.raga-nav-group");if(group)group.open=true;}else b.removeAttribute("aria-current");}
   const heading=workspaceHeading(module,subtitle),bar=$("ops-topbar");
   const title=bar?.querySelector?.("h1"),description=bar?.querySelector?.("p");
   // Staffing owns a compact heading alongside its period controls.
   if(title)title.hidden=module==="staffing";
   if(description)description.hidden=module==="staffing";
   if(title&&title.textContent!==heading.title)title.textContent=heading.title;
   if(description&&description.textContent!==heading.subtitle)description.textContent=heading.subtitle;
  }
 };
}
