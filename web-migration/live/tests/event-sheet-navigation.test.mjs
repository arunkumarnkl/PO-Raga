import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const text=path=>readFileSync(new URL(path,import.meta.url),"utf8");

test("Event Sheet has one role-gated sidebar link and no duplicate dashboard tile",()=>{
 const page=text("../public/index.html");
 const sidebar=page.match(/<nav class="ops-side-nav"[^>]*>[\s\S]*?<\/nav>/)?.[0]||"";
 assert.match(sidebar,/<button[^>]*data-ops-target="open-ops-event-sheet" data-ops-module="event" hidden>[\s\S]*?<\/svg>Event Sheet<\/button>/);
 assert.equal((page.match(/data-ops-target="open-ops-event-sheet" data-ops-module="event"/g)||[]).length,1);
 assert.doesNotMatch(page,/class="ops-module-grid"/);
 assert.match(page,/id="ops-event-workspace"/);
});

test("dashboard refresh respects Event Sheet role visibility instead of hiding it",()=>{
 const dash=text("../public/operations-dashboard.mjs");
 assert.match(dash,/module==="event"/);
 assert.match(dash,/if\(module==="event"\)return can\(profile,"eventSheets"\)/);
 assert.match(dash,/profile\.role==="Admin"/);
 const app=text("../public/app.mjs");
 assert.match(app,/\["open-ops-event-sheet",eventOps\]/);
 assert.match(app,/operations\.open\("event",e\.id\)/);
});

test("assigned Event Sheet deep link selects the specific Planning event",()=>{
 const planning=text("../public/planning.mjs");
 const app=text("../public/app.mjs");
 const ops=text("../public/operations-workspaces.mjs");
 assert.match(planning,/button\("Open Event Sheet","open-event-sheet",e\.id/);
 assert.match(planning,/case "open-event-sheet"/);
 assert.match(planning,/workspace=event-sheet&planningEvent=/);
 assert.match(app,/workspace==="event-sheet"/);
 assert.match(app,/operations\.open\("event",planningEvent\|\|""\)/);
 assert.match(ops,/async function open\(mode,requestedEventId=""\)/);
 assert.match(ops,/requested Event Sheet is unavailable or not assigned/);
});

test("Event Sheet remains the existing role-scoped form, and missing Planning data is explained",()=>{
 const ops=text("../public/operations-workspaces.mjs");
 assert.match(ops,/<h3>Event Details<\/h3>/);
 assert.doesNotMatch(ops,/Event Type &amp; Menu Card Personalisation/);
 assert.match(ops,/>Sync &amp; Save<\/button>/);assert.doesNotMatch(ops,/Save Event Sheet Draft \(without syncing\)/);
 assert.match(ops,/Co-Ordinator: Approve Current Revision/);
 assert.match(ops,/No planning event is available to select/);
 const api=text("../ops-core.mjs");
 assert.ok(api.includes(String.raw`const es=path.match(/^\/api\/ops\/event-sheet\/`));
 assert.match(api,/plannerOwnsEvent\(session,event\)/);
});

test("Independent startup reads run concurrently and account changes discard responses",()=>{
 const app=text("../public/app.mjs");
 const start=app.indexOf("const [appearance,portfolioRole,opsAccess,accountPrefs]=await Promise.all([");
 assert.ok(start>=0,"All four independent startup reads must begin concurrently");
 const finish=app.indexOf("]);",start);
 assert.ok(finish>start);
 const batch=app.slice(start,finish);
 for(const endpoint of ["/api/po/workspace-settings","/api/portfolio/events","/api/ops/events","/api/appearance"])assert.ok(batch.includes('call("'+endpoint+'")'),endpoint);
 assert.ok(batch.includes('call("/api/appearance").catch(()=>null)'),"Optional appearance preference failure must not prevent login");
 assert.ok(app.indexOf("if(signedIn!==profile)return;",finish)<app.indexOf("showAccountAppearance(accountPrefs)",finish));
 assert.match(app,/if\(signedIn!==profile\)return;/);
 assert.match(text("../public/operations-dashboard.mjs"),/if\(profile!==current\)return;/);
});
test("Event workspace starts six independent reads without waiting; only optional reads degrade",async()=>{
 const {fetchEventWorkspaceReads}=await import("../public/operations-workspaces.mjs");
 const pending=new Map(),calls=[];
 const call=path=>{calls.push(path);return new Promise((resolve,reject)=>pending.set(path,{resolve,reject}));};
 const read=fetchEventWorkspaceReads(call,"event 1");
 assert.equal(calls.length,6);
 assert.ok(calls.includes("/api/ops/event-sheet/event%201"));
 for(const [path,p] of pending){
  if(path.includes("/dishes?"))p.reject(Error("unavailable"));
  else p.resolve(path.includes("/extras?")?{extras:[{id:"extra"}]}:{ok:true});
 }
 const result=await read;
 assert.equal(result.dishes.available,false);
 assert.deepEqual(result.extras,[{id:"extra"}]);
 await assert.rejects(fetchEventWorkspaceReads(path=>path.includes("/event-sheet/event")?Promise.reject(Error("required failure")):Promise.resolve({}),"event"),/required failure/);
 const only=[];await fetchEventWorkspaceReads(async path=>{only.push(path);return {};}, "event",true);
 assert.deepEqual(only,["/api/ops/event-sheet/create/options"]);
});
test("Event and dispatch asynchronous responses are guarded before painting",()=>{
 const ops=text("../public/operations-workspaces.mjs");
 assert.match(ops,/epoch===eventLoadEpoch/);
 assert.match(ops,/getProfile\(\)===profile/);
 assert.match(ops,/root\.firstElementChild!==layout/);
 assert.match(ops,/if\(!active\(\)\)return;/);
});

test("Event actions preserve exact event ID and return to selected planning event",()=>{const app=text("../public/app.mjs"),plan=text("../public/planning.mjs");assert.match(app,/onEventTask:openSelectedEventTask/);assert.match(app,/drinksPackages\.open\(e\.id\)/);assert.match(app,/operations\.open\("finance",e\.id\)/);assert.match(app,/planningUI\?\.selectEvent\(selected\.id\)/);assert.match(plan,/async selectEvent\(id\)/);});

test("Legacy PO preparation and the approved package planner are separate event tasks",()=>{const plan=text("../public/planning.mjs");assert.match(plan,/case "drinks-package":if\(e\)drinkPackages\(e\)/);assert.match(plan,/button\("Drinks Packages","event-task",e\.id\+"\|packages"\)/);assert.match(plan,/older package editor cannot overwrite approved selections/);});

test("Fixed Event Sheet navigation isolates the active tab while retaining one live form and inline summary",()=>{
 const ops=text("../public/operations-workspaces.mjs"),css=text("../public/operations-workspaces.css");
 assert.match(ops,/overview\.dataset\.opsProTab='overview'/);
 assert.match(ops,/data-doc-section/);
 assert.match(ops,/anchor\?\.scrollIntoView\(/);
 assert.match(ops,/nav\.append\(details,menu,floor\)/);
 assert.match(ops,/toggleAttribute\(\x27data-event-inactive\x27/);
 assert.match(ops,/tabForSection=id=>id===\x27information\x27\|\|id===\x27sessions\x27\?\x27details\x27/);
 assert.match(text("../public/operations-theme.css"),/\[data-event-inactive\]\{display:none!important\}/);
 assert.match(ops,/main\?\.classList\.remove\('ops-event-overview-only','ops-event-document-only','ops-event-floor-only'\)/);
 assert.match(ops,/if\(food\)\{food\.append\(menuViews,panel\);if\(summary\)food\.append\(summary\);[\s\S]*?applyMenuPane\(\);\}/);
 assert.match(ops,/shell\.append\(nav,content\)/);
 assert.match(ops,/content\.append\(main\)/);
 assert.doesNotMatch(ops,/n\.hidden=!!previous\.get\(n\)/);
 assert.match(css,/\.ops-event-fixed-nav\{position:sticky/);
 assert.match(css,/\.ops-event-fixed-content \[data-ops-form="event"\]\{display:grid!important/);
});

test("All normal logins open a single dashboard; Planning tabs never embed it",()=>{const app=text("../public/app.mjs"),css=text("../public/operations-theme.css");assert.match(app,/function openDashboardHome\(\)\{[\s\S]*?showTool\("dashboard-home"\);dashboard\.open\(signedIn\)/);assert.match(app,/else openDashboardHome\(\);/);assert.match(app,/\$\("open-dashboard"\)\.addEventListener\("click",\(\)=>openDashboardHome\(\)\)/);assert.doesNotMatch(app,/ops-planning-home-summary|\$\("dashboard-home"\)\.hidden\s*=/);assert.doesNotMatch(css,/ops-planning-home-summary/);});

test("Dashboard, event readiness and assignments have distinct destinations",()=>{
 const page=text("../public/index.html"),app=text("../public/app.mjs"),dash=text("../public/operations-dashboard.mjs");
 assert.equal((page.match(/id="dashboard-portfolio-root"/g)||[]).length,1);
 assert.doesNotMatch(app,/dashboard-home".*append.*dashboard-portfolio-root/);
 assert.match(app,/showTool\("dashboard-portfolio-root"\)/);
 assert.match(app,/openWork\("tasks",planningEvent\)/);
 assert.match(dash,/openWork\("notifications"\)/);
 assert.match(dash,/if\(module==="portfolio"\)return false/);
});
test("Dedicated staffing entry retains the permission-checked event shift editor and profile sources",()=>{
 const app=text("../public/app.mjs"),planning=text("../public/planning.mjs");
 assert.match(app,/\$\("open-staffing"\)\.addEventListener\("click",async\(\)=>\{if\(\$\("open-staffing"\)\.hidden\)return;await openPlanningPanel\("Staffing"\)/);
 assert.match(planning,/tab==="Staffing"\?staffingWorkspace\(\)/);
 assert.match(planning,/if\(next==="Staffing"&&rights\.staffView!==true\)throw Error/);
 assert.match(planning,/api\("\/api\/ops\/event-sections"\)/);
 assert.match(planning,/const ready=saved&&validSessions\.length>0/);
 assert.match(planning,/E\.staffingCompletion\(e\)/);
 assert.match(planning,/case "bar-staffing":case "staffing":if\(e&&rights\.staffView!==false\)/);
 assert.match(planning,/state\.teams\.filter\(t=>M\.agencySupportsRole\(t,role\)\)/);
 assert.match(planning,/state\.staffRecords\|\|\[\]/);
 assert.match(planning,/state\.managers\|\|\[\]/);
 assert.match(planning,/m\.mountStaffProfiles\(/);
 const directory=text("../public/staff-profile-ui.mjs"),api=text("../weekly-planning.mjs");
 assert.match(directory,/const endpoint="\/api\/planning\/staff-profiles"/);
 assert.match(api,/staffRecords:!can\(access\.session,"staffTiming"\)\?\[\]/);
});

test("Event Sheet and Purchase Orders open dedicated permission-scoped queues",()=>{
 const app=text("../public/app.mjs"),ops=text("../public/operations-workspaces.mjs"),api=text("../ops-core.mjs"),planning=text("../public/planning.mjs");
 const route=app.match(/\$\("open-ops-event-sheet"\)\.addEventListener\("click",async\(\)=>\{[^\n]+\}\);/)?.[0]||"";
 assert.match(route,/const target=\$\("open-ops-event-sheet"\);if\(target\.hidden\)return/);
 assert.match(route,/id=target\.dataset\.requestedEventId\|\|selectedPlanningEvent\?\.id\|\|""/);
 assert.match(route,/delete target\.dataset\.requestedEventId;delete target\.dataset\.requestedEventSection/);
 assert.match(route,/showTool\("ops-event-workspace"\);if\(!operations\.resumeEvent\(id,section\)\)\{await operations\.open\("event",id\)/);
 assert.match(route,/if\(id\)operations\.showEventGroup\(section\)/);
 assert.match(ops,/call\("\/api\/ops\/event-queue"\)/);
 assert.match(api,/if\(!permitted\(session,"eventSheets"\)\|\|!/);
 assert.match(api,/canEdit:canPlannerEdit\(session,access,e\)/);
 assert.match(api,/canStaff=permitted\(session,"staffTiming"\)/);
 assert.match(ops,/Staffing alerts &amp; activity/);
 assert.match(app,/void openPlanningPanel\("Build"\)/);
 assert.match(planning,/tab==="Build"\?poList\(\)/);
 assert.match(planning,/E\.eventList\(state,period,true\)\.filter\(e=>role==="OPM"\|\|editOwn\(e\)\)/);
 assert.match(planning,/case "new-standalone-drinks":if\(cfg\.createDrinks\)/);
 assert.match(planning,/function poQueueReadiness/);
});

test("Menu tab opens native builder automatically and retains only one visible allergen summary",()=>{const ops=text("../public/operations-workspaces.mjs"),css=text("../public/operations-workspaces.css");assert.match(ops,/showSection\('menu'\);applyMenuPane\(\);activateMenu\(\)/);assert.match(ops,/mount\.dataset\.nativeEditorReady=""/);assert.match(ops,/mount\.removeAttribute\('data-native-editor-ready'\)/);assert.match(css,/:has\(\[data-native-editor-ready\]\) \.ops-saved-menu-summary\{display:none!important\}/);assert.match(ops,/menu\.textContent='Menu Entry'/);assert.doesNotMatch(ops,/Menu Studio · Design & Print/);assert.match(ops,/\['Client Menu','client'/);assert.match(ops,/\['Food Tasting','tasting'/);});

test("Event Sheet uses five permission-scoped groups and remembers the selected section",async()=>{
 const ops=text("../public/operations-workspaces.mjs");
 const {eventGroups,eventGroupFor}=await import("../public/raga-hub.mjs");
 assert.deepEqual(eventGroups.map(([key])=>key),["overview","details","menu","operations","finance"]);
 for(const [group,keys] of Object.entries({
  overview:["hub-overview","prints","approval-department-handover","other"],
  details:["details","itinerary","setup","floor"],
  menu:["menu","summary","drinks","personalisation","client","tasting","client-portal"],
  operations:["staffing","orders","suppliers","arrangements"],finance:["finance"]
 }))for(const key of keys)assert.equal(eventGroupFor(key),group,key);
 assert.match(ops,/raga\.event-ribbon\.v2\./);
 assert.match(ops,/rememberSection\(which\)/);
 assert.match(ops,/routes\.filter\(b=>groupOf\(b\.dataset\.opsProTab\)===group\)/);
 assert.match(ops,/b\.hidden=!routes\.some/);
 assert.match(ops,/shell\.dataset\.documentView='ribbon'/);
 assert.doesNotMatch(ops,/Jump to Event Sheet section/);
});

test("Module ribbon auto-hide applies to the shared application shell, not only Event Sheet",()=>{
 const page=text("../public/index.html"),app=text("../public/app.mjs"),css=text("../public/operations-theme.css");
 assert.match(page,/id="ops-sidebar" class="ops-sidebar"/);
 assert.match(page,/id="ops-module-pin" aria-pressed="false"/);
 assert.ok(app.includes('moduleRibbon.toggleAttribute("data-ribbon-pinned",pinned)'));
 assert.ok(app.includes('button.setAttribute("aria-label",label)'));
 assert.ok(css.includes('body.ops-unified #workspace{padding-left:42px}'));
 assert.ok(css.includes('body.ops-unified #workspace:has(>.ops-sidebar[data-ribbon-pinned]){padding-left:var(--ops-nav-width)}'));
 assert.ok(css.includes('.ops-sidebar:not([data-ribbon-pinned]):is(:not(:hover):not(:focus-within),[data-ribbon-dismissed]){width:42px}'));
 assert.ok(css.includes('.ops-sidebar:not([data-ribbon-pinned]):is(:not(:hover):not(:focus-within),[data-ribbon-dismissed]) .ops-nav-heading{visibility:hidden}'));
 assert.ok(css.includes('.ops-sidebar:not([data-ribbon-pinned]) .ops-side-nav button{height:34px;'));
 assert.ok(css.includes('.ops-event-fixed-nav:not([data-ribbon-pinned]):not(:hover):not(:focus-within){width:38px'));
});


test("Compact itinerary columns and overview-only controls share one render path",()=>{
 const ops=text("../public/operations-workspaces.mjs"),css=text("../public/operations-theme.css"),app=text("../public/app.mjs");
 assert.ok(ops.includes('table(["Open / Start","Close / End","Activity","Hall","Ownership","Instructions","Action"],itineraryRows'));
 assert.ok(ops.includes("for(const node of overviewOnly)setInactive(node,which!=='hub-overview'&&which!=='details');"));
 assert.equal(css.split(".ops-show-hidden{").length-1,1);
 assert.ok(css.includes(".ops-itinerary-table th:nth-child(7){width:6%}"));
 assert.ok(!css.includes(".ops-itinerary-table th:nth-child(2){width:49%}"));
 assert.ok(app.includes('"ops-event-workspace":[["Sync & Save"'));
});


test("Event notes are integrated without a standalone special instructions tab",()=>{
 const ops=text("../public/operations-workspaces.mjs"),api=text("../ops-core.mjs");
 assert.ok(ops.includes("Menu card & Signage Note"));
 assert.ok(ops.includes("data-instruction-session"));
 assert.ok(ops.includes("Unallocated / previous special instructions"));
 assert.ok(!ops.includes("09 · Special instructions"));
 assert.ok(api.includes("INVALID_MEAL_INSTRUCTIONS"));
 assert.ok(api.includes("delete projected.plannerArrangeNote"));
});

test("Planner sync uses the displayed sheet revision even if creation options are stale or missing",async()=>{
 const {fetchEventWorkspaceReads}=await import("../public/operations-workspaces.mjs");
 for(const fallback of [null,3,5]){
  const read=await fetchEventWorkspaceReads(async path=>{
   if(path.endsWith("/create/options")){if(fallback===null)throw Error("options unavailable");return {revision:fallback,canCreate:true};}
   if(path.endsWith("/event-sheet/test"))return {source:{sharedTiming:{planningRevision:4}}};
   return {};
  },"test");
  assert.equal(read.options.revision,4);
  assert.equal(read.options.canCreate,fallback!==null);
 }
});

test('Event navigation keeps hidden route actions and a visible section selector',()=>{
 const js=text('../public/operations-workspaces.mjs'),css=text('../public/raga-hub.css');
 assert.match(js,/for\(const b of routes\)\{b\.hidden=true;b\.dataset\.eventRoute=/);
 assert.match(js,/routePicker\.onchange=\(\)=>routeTo\(routePicker\.value\)/);
 assert.match(js,/routePicker\.replaceChildren/);
 assert.match(js,/b\.setAttribute\('aria-pressed',String\(key===group\)\)/);
 assert.ok(css.includes('[data-event-route] { display:none!important; }'));
 assert.ok(css.includes('.raga-event-picker[hidden]'));
 assert.ok(css.includes('grid-template-columns:minmax(0,1fr)!important'));
});

test('Event 3 read-only sheet opens independently of restricted extras, while editable reads fail closed',async()=>{
 const {fetchEventWorkspaceReads}=await import('../public/operations-workspaces.mjs');
 const read=source=>fetchEventWorkspaceReads(async path=>{
   if(path.includes('/extras?'))throw Error('EVENT_NOT_FOUND');
   return {source,ok:true};
 },'sample');
 assert.equal((await read(null)).extrasRestricted,true);
 await assert.rejects(read({}),/EVENT_NOT_FOUND/);
});
