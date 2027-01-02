import {hubGroupFor,hubGroups} from './hub-navigation.mjs';
import {renderRagaHub} from "./raga-hub.mjs";
import {eventAlertGroups} from "./save-notice.mjs";
import {sameSummaryScope,combineTaskAlerts} from "./task-overview-summary.mjs";
// Navigation-owned heading: one source of truth for the active workspace.
const headings={overview:["Event Overview","Readiness by department"],tasks:["My Tasks","Assignments and reviews"],notifications:["Notifications","Actions and deadlines"],resource:["Resource","Directories"],
 dashboard:["Operations Studio","Unified planning, purchase orders & menu operations"],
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
// Search and mobile ordering are presentation helpers; inputs are already authorised.
export function mobilePrimaryModules(visible){
 const preferred=["dashboard","planning","purchaseGroup","event","staffing","kitchen","menuGroup"];
 return [...new Set([...preferred.filter(k=>visible.includes(k)),...visible])].slice(0,4);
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
  if(module==="tastingMenus")return !profile.mustReset;
  if(module==="menuGroup")return !profile.mustReset||can(profile,"recipeBook")||can(profile,"recipes")||can(profile,"eventSheets","edit")||["menuEvents","menuMaster","menuTemplates","menuClients","menuAdmin"].some(f=>can(profile,f));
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
  ta.onclick=()=>document.dispatchEvent(new CustomEvent("raga-takeaway"));anchor.after(ta);
 }
 const navButtons=()=>[...document.querySelectorAll(".ops-side-nav [data-ops-module]")];
 let activeModule="dashboard";
 const closeDialog=d=>{if(d?.open)d.close();};
 function syncMobile(){
  const visible=navButtons().filter(b=>!b.hidden);
  const preferred=["dashboard","planning"].map(k=>visible.find(b=>b.dataset.opsModule===k)).filter(Boolean);
  const first=preferred.length===2?preferred:mobilePrimaryModules(visible.map(b=>b.dataset.opsModule)).map(k=>visible.find(b=>b.dataset.opsModule===k));
  const mirror=(source,mobile=false)=>{
   const b=source.cloneNode(true);b.removeAttribute("id");b.removeAttribute("data-ops-target");b.removeAttribute("data-ops-module");
   b.dataset.mobileModule=source.dataset.opsModule||"action-"+source.textContent.trim();b.className="ops-mobile-link";
   if(mobile){const short={tasks:"Tasks",dashboard:"Home",planning:"Events",purchaseGroup:"POs",event:"Event Sheet",staffProfiles:"Staff",menuGroup:"Menu",kitchen:"Kitchen",venues:"Venues",stock:"UNIT Prep",admin:"Settings",suppliers:"Suppliers"}[source.dataset.opsModule];if(short){const svg=b.querySelector("svg");b.replaceChildren(...(svg?[svg]:[]),document.createTextNode(short));}}
   b.addEventListener("click",()=>{closeDialog(moreDialog);if(!source.closest("[hidden]"))source.click();});return b;
  };
  mobileNav.replaceChildren(...first.map(b=>mirror(b,true)));
  // Sales and library actions have their own role checks and click handlers.
  // Mirror only visible actions, in the same order as the desktop groups.
  const rest=[...document.querySelectorAll(".ops-side-nav [data-ops-module],.ops-side-nav button.salesChild")]
   .filter(b=>!b.closest("[hidden]")&&!first.includes(b));
  const more=$("ops-more-links");more.replaceChildren();
  for(const [label] of hubGroups){
   const group=rest.filter(b=>hubGroupFor(b)===label);if(!group.length)continue;
   const heading=document.createElement("h3");heading.textContent=label;heading.dataset.hubMobileGroup=label;more.append(heading,...group.map(b=>{const m=mirror(b);m.dataset.hubMobileGroup=label;return m;}));
  }
  const ops=el("button","Operations");ops.type="button";ops.className="ops-mobile-link";ops.dataset.mobileModule="operations";
  ops.addEventListener("click",()=>{for(const n of more.children)n.hidden=n.dataset.hubMobileGroup!=="Operations";moreDialog.showModal();});
  mobileNav.append(ops);
  const prefs=el("button","Hub preferences");prefs.type="button";prefs.onclick=()=>{moreDialog.close();document.dispatchEvent(new Event("raga-hub-preferences"));};more.append(prefs);
  if(rest.length){
   const b=el("button","More");b.type="button";b.className="ops-mobile-link";b.dataset.mobileModule="more";b.setAttribute("aria-haspopup","dialog");b.setAttribute("aria-label","More modules");
   const svg=document.createElementNS("http://www.w3.org/2000/svg","svg");svg.setAttribute("viewBox","0 0 24 24");svg.setAttribute("class","ops-icon");svg.setAttribute("aria-hidden","true");
   for(const x of [5,12,19]){const c=document.createElementNS(svg.namespaceURI,"circle");c.setAttribute("cx",x);c.setAttribute("cy",12);c.setAttribute("r",1.8);c.setAttribute("fill","currentColor");svg.append(c);}b.prepend(svg);
   b.addEventListener("click",()=>{for(const n of more.children)n.hidden=false;moreDialog.showModal();});mobileNav.append(b);
  }
  mobileNav.hidden=!visible.length;syncCurrent();
 }
 function syncCurrent(){
  const isPrimary=[...mobileNav.children].some(b=>b.dataset.mobileModule===activeModule);
  for(const b of document.querySelectorAll("[data-mobile-module]")){
   const selected=b.dataset.mobileModule===activeModule||b.dataset.mobileModule==="more"&&!isPrimary;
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
 function insights(relevant,week,monday){
  const home=$("dashboard-home"),grid=home?.querySelector?.(".ops-bottom-grid");
  if(!grid||!grid.before)return;
  const wasOpen=!!$("ops-insights")?.open;
  $("ops-insights")?.remove();
  const disclosure=el("details");disclosure.id="ops-insights";disclosure.open=wasOpen;
  const caption=el("summary","Schedule & department readiness");
  const panel=el("div");panel.className="ops-insights-content";disclosure.append(caption,panel);grid.before(disclosure);
  const card=(heading,sub)=>{
   const item=el("section");item.className="estate-panel";item.append(el("h3",heading),el("small",sub));panel.append(item);return item
  };
  const chart=card("Weekly schedule",dateFormat(monday)+" – "+dateFormat(dateOffset(monday,6)));
  const bars=el("div");bars.className="estate-bars";
  const days=Array.from({length:7},(_,i)=>week.filter(e=>e.date===dateOffset(monday,i)));
  const max=Math.max(1,...days.map(d=>d.length));
  if(sourceFailures[0]||!accessible("planning")&&!can(profile,"kitchenDashboard"))chart.append(el("p","Schedule unavailable for this account."));
  else{
   days.forEach((list,i)=>{
    const b=el("button"),bar=el("i"),day=dateOffset(monday,i);
    b.type="button";b.disabled=!list.length;b.title=dateFormat(day);
    bar.style.height=Math.round(80*list.length/max)+"px";
    if(list.length===max)bar.className="peak";
    b.append(el("strong",list.length),bar,el("span",["Mon","Tue","Wed","Thu","Fri","Sat","Sun"][i]),el("small",day.slice(-2)));
    b.onclick=()=>{metricRows.day={title:dateFormat(day),rows:list.map(e=>[e.no,e.dashboardVenue,e.title].filter(Boolean).join(" · ")),eventRows:list,target:accessible("planning")?"open-planning":""};activeMetric="day";renderMetric();$("ops-kpi-detail")?.scrollIntoView?.({block:"nearest"})};
    bars.append(b)
   });
   chart.append(bars);
   if(!week.length)chart.append(el("p","No bookings visible this week."));
  }
  const summary=card("Department readiness",$("ops-period").selectedOptions[0]?.textContent+" · "+relevant.length+" events");
  const groups=new Map(),ids=new Set(relevant.map(e=>e.id));
  for(const p of progress)if(ids.has(p.id))for(const section of p.sections||[]){
   if(!section.label||section.status==="Not required")continue;
   const g=groups.get(section.label)||[0,0];g[1]++;
   if(/^(complete|completed|approved|released|ready|final|finalised)$/i.test(section.status))g[0]++;
   groups.set(section.label,g)
  }
  const list=el("div");list.className="estate-readiness";
  for(const [name,[ready,total]] of groups){
   const row=el("label"),meter=el("progress");meter.max=total;meter.value=ready;
   row.append(el("span",name),meter,el("b",ready+"/"+total));list.append(row)
  }
  summary.append(list);
  if(!groups.size)summary.append(el("p",progressError?"Department records unavailable.":"No department checks in this selection."));
  const stats=el("div");stats.className="estate-totals";
  const guests=relevant.flatMap(e=>e.sessions||[]).reduce((a,s)=>a+(Number(s.pax)||0),0);
  stats.append(el("strong",relevant.length+" events"),el("strong",guests?guests.toLocaleString("en-GB")+" meal covers":"Covers —"),el("strong",new Set(relevant.map(e=>e.dashboardVenue).filter(Boolean)).size+" venues"));
  if(!sourceFailures[0])caption.append(el("small"," · "+relevant.length+" events · "+(guests?guests.toLocaleString("en-GB")+" covers":"covers pending")));
  if(!sourceFailures[0])panel.prepend(stats);
 }
 function render(){
  if(!profile)return;
  const pageTitle=$("dashboard-home")?.querySelector?.(".ops-hero h2");if(pageTitle)pageTitle.textContent="Operations dashboard";
  const term="",venue=$("ops-venue").value,period=$("ops-period").value;
  const now=londonDate(),monday=startOfWeek(now),sunday=dateOffset(monday,6),after30=dateOffset(now,29);
  const week=events.filter(e=>e.date>=monday&&e.date<=sunday&&(!venue||e.dashboardVenue===venue));
  const relevant=events.filter(e=>{
   const v=e.dashboardVenue||"Venue not set";
   if(venue&&v!==venue)return false;
   if(term&&![e.title,e.no,e.dashboardVenue,e.date].join(" ").toLowerCase().includes(term))return false;
   return period==="all"||period==="week"&&e.date>=monday&&e.date<=sunday||period==="30"&&e.date>=now&&e.date<=after30;
  }).sort((a,b)=>String(a.date||"").localeCompare(String(b.date||"")));
  text("ops-kpi-events",sourceFailures[0]?"Unavailable":accessible("planning")||can(profile,"kitchenDashboard")?week.length:"N/A");
  text("ops-kpi-events-label","Events visible to your role");
  text("ops-kpi-orders",sourceFailures[1]?"Unavailable":accessible("history")?orders.length+(ordersHasMore?"+":""):"N/A");
  const hasMenu=menu?.migrated===true&&typeof menu.counts?.pendingMenus==="number";
  text("ops-kpi-menus",hasMenu?menu.counts.pendingMenus:sourceFailures[2]?"Unavailable":"N/A");
  text("ops-kpi-menus-label",hasMenu?"Pending client menu approvals":"Awaiting verified Menu Studio data");
  const staffingEvents=events.filter(e=>e.staffing?.status||e.staffingStatus||e.bookings?.Staffing?.status);
  const incomplete=staffingEvents.filter(e=>!/(complete|confirmed|finalis|booked|approved)/i.test(String(e.staffing?.status||e.staffingStatus||e.bookings?.Staffing?.status)));
  text("ops-kpi-staff",sourceFailures[0]?"Unavailable":staffingEvents.length?incomplete.length:"N/A");
  const eventLabel=e=>[e.no||e.title||"Event",e.dashboardVenue,dateFormat(e.date)].filter(Boolean).join(" · ");
  metricRows={
   events:{title:"Events this week",rows:week.map(eventLabel),eventRows:week,target:accessible("planning")?"open-planning":""},
   orders:{title:"Saved Drinks POs",rows:orders.map(o=>[o.number||o.poNumber||o.po_number||"Saved PO",o.venue,o.eventDate||o.event_date].filter(Boolean).join(" · ")),target:accessible("history")?"po-history-open":""},
   menus:{title:"Menus awaiting approval",rows:null,target:accessible("event")?"open-ops-event-sheet":""},
   staff:{title:"Staffing to finalise",rows:incomplete.map(eventLabel),eventRows:incomplete,target:accessible("staffing")?"open-staffing":""}
  };
  if(activeMetric==="day")activeMetric="";
  insights(relevant,week,monday);
  renderMetric();
  renderProgress(relevant,monday,sunday,now,after30,term,venue,period);
  for(const url of photoURLs)URL.revokeObjectURL(url);photoURLs=[];
  const rows=$("ops-upcoming-events");rows.replaceChildren();
  const upcoming=relevant.filter(e=>e.date>=now).slice(0,5);
  if(!upcoming.length){const row=el("tr"),cell=el("td",sourceFailures[0]?"Events unavailable. Refresh to retry.":events.length?"No matching upcoming events.":"No accessible event records.");cell.colSpan=4;row.append(cell);rows.append(row);}
  for(const e of upcoming){
   const row=el("tr"),title=el("td",e.title||"Event "+(e.no||"")),v=el("td",e.dashboardVenue||"—"),date=el("td",dateFormat(e.date));
   title.className="ops-event-title";void venuePhoto(v,e);
   if(selectEvent&&(accessible("planning")||can(profile,"kitchenDashboard"))){const button=el("button",title.textContent);button.type="button";button.className="secondary";button.addEventListener("click",()=>profile.portfolioRole&&openWork?openWork("overview",e.id):selectEvent(e));title.replaceChildren(button);}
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
  const recent=orders.filter(o=>!term||[o.venue,o.event_name,o.po_number].join(" ").toLowerCase().includes(term))
   .sort((a,b)=>Number(b.updatedAt??b.updated_at??b.created_at??0)-Number(a.updatedAt??a.updated_at??a.created_at??0)).slice(0,5);
  for(const o of recent)activity.append(card("▢",(o.number||o.poNumber||o.po_number||"Saved PO")+" · "+(o.venue||"Venue"),(o.eventName||o.event_name||"")+(o.eventDate||o.event_date?" · "+dateFormat(o.eventDate||o.event_date):"")));
  if(!recent.length){const p=el("p",sourceFailures[1]?"Saved POs unavailable. Refresh to retry.":"No accessible recent saved orders.");p.className="ops-empty";activity.append(p);}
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
  }else if(done[0].status==="rejected")failures++;
  if(done[1].status==="fulfilled"&&done[1].value){orders=done[1].value.orders||[];ordersHasMore=done[1].value.nextOffset!=null;}
  else if(done[1].status==="rejected")failures++;
  if(done[2].status==="fulfilled")menu=done[2].value;
  else if(done[2].status==="rejected")failures++;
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

 $("ops-period").addEventListener("change",render);
 $("ops-venue").addEventListener("change",render);
 $("ops-priorities-toggle").addEventListener("click",()=>{if(getProfile?.()?.portfolioRole&&openWork)return openWork("notifications");open("open-dashboard");$("ops-priorities").scrollIntoView({behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth",block:"center"});});
 $("ops-user-menu").addEventListener("click",()=>document.getElementById("open-password")?.click());
 for(const b of document.querySelectorAll("[data-ops-target]"))b.addEventListener("click",()=>{if(!b.hidden)open(b.dataset.opsTarget);});
 return {
  open(next){if(profile!==next){releasePhotos();closeDialog(searchDialog);closeDialog(moreDialog);pending=false;events=[];orders=[];menu=null;progress=[];progressError=false;sourceFailures=[];ordersHasMore=false;activeMetric="";metricRows={};renderMetric();resetSearch();for(const id of ["events","orders","menus","staff"]){const n=$("ops-kpi-"+id);n.textContent="";n.classList.add("ops-loading-value");n.setAttribute("aria-label","Loading");}for(const id of ["ops-priority-list","ops-activity-list","ops-event-progress-list"]){const n=el("span");n.className="ops-skeleton";n.setAttribute("aria-label","Loading");$(id).replaceChildren(n);}const tr=el("tr"),td=el("td"),sk=el("span");td.colSpan=4;sk.className="ops-skeleton";sk.setAttribute("aria-label","Loading events");td.append(sk);tr.append(td);$("ops-upcoming-events").replaceChildren(tr);text("ops-progress-count","");}profile=next;applyAccess();refresh();void refreshTaskAlerts();},
  refresh,
  clear(){renderRagaHub($("dashboard-home"),null);releasePhotos();clearAlerts();closeDialog(searchDialog);closeDialog(moreDialog);resetSearch();profile=null;pending=false;events=[];orders=[];menu=null;progress=[];progressError=false;activeMetric="";metricRows={};renderMetric();},
  highlight(module,subtitle=""){
   activeModule=module;syncCurrent();
   document.dispatchEvent?.(new CustomEvent("ops:settings-context",{detail:module}));
   for(const b of navButtons()){if(b.dataset.opsModule===module)b.setAttribute("aria-current","page");else b.removeAttribute("aria-current");}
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
