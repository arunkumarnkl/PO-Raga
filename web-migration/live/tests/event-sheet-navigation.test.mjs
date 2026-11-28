import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const text=path=>readFileSync(new URL(path,import.meta.url),"utf8");

test("Event Sheet is offered in sidebar and dashboard with role-gated links",()=>{
 const page=text("../public/index.html");
 assert.match(page,/data-ops-target="open-ops-event-sheet" data-ops-module="event"/);
 assert.match(page,/<strong>Event Sheet<\/strong>/);
 assert.match(page,/id="ops-event-workspace"/);
});

test("dashboard refresh respects Event Sheet role visibility instead of hiding it",()=>{
 const dash=text("../public/operations-dashboard.mjs");
 assert.match(dash,/module==="event"/);
 assert.match(dash,/profile\.policyRole==="Planner"/);
 assert.match(dash,/profile\.planningRole==="Planner"/);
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
 assert.match(ops,/<h3>Event Type &amp; Menu Card Personalisation<\/h3>/);
 assert.match(ops,/Save Event Sheet Draft/);
 assert.match(ops,/Planner: Approve Current Revision/);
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

test("Fixed Event Sheet navigation scrolls to sections while retaining one live form and inline summary",()=>{
 const ops=text("../public/operations-workspaces.mjs"),css=text("../public/operations-workspaces.css");
 assert.match(ops,/overview\.dataset\.opsProTab='overview'/);
 assert.match(ops,/data-doc-section/);
 assert.match(ops,/anchor\?\.scrollIntoView\(/);
 assert.match(ops,/main\?\.classList\.remove\('ops-event-overview-only','ops-event-document-only','ops-event-floor-only'\)/);
 assert.match(ops,/if\(food\)\{food\.append\(panel\);if\(summary\)food\.append\(summary\);\}/);
 assert.match(ops,/shell\.append\(nav,content\)/);
 assert.match(ops,/content\.append\(main\)/);
 assert.doesNotMatch(ops,/n\.hidden=!!previous\.get\(n\)/);
 assert.match(css,/\.ops-event-fixed-nav\{position:sticky/);
 assert.match(css,/\.ops-event-fixed-content \[data-ops-form="event"\]\{display:grid!important/);
});

test("All normal logins open a single dashboard; Planning tabs never embed it",()=>{const app=text("../public/app.mjs"),css=text("../public/operations-theme.css");assert.match(app,/function openDashboardHome\(\)\{[\s\S]*?showTool\("dashboard-home"\);dashboard\.open\(signedIn\)/);assert.match(app,/else openDashboardHome\(\);/);assert.match(app,/\$\("open-dashboard"\)\.addEventListener\("click",\(\)=>openDashboardHome\(\)\)/);assert.doesNotMatch(app,/ops-planning-home-summary|\$\("dashboard-home"\)\.hidden\s*=/);assert.doesNotMatch(css,/ops-planning-home-summary/);});

test("Portfolio is hosted once within the main dashboard, never in an independent workspace",()=>{const page=text("../public/index.html"),app=text("../public/app.mjs");assert.ok(page.indexOf('id="dashboard-portfolio-root"')>page.indexOf('id="dashboard-home"'));assert.ok(page.indexOf('id="dashboard-portfolio-root"')<page.indexOf('id="ops-event-progress"'));assert.doesNotMatch(page,/id="ops-portfolio-workspace"/);assert.match(app,/dashboard\.open\(signedIn\);portfolioUI\.open\(signedIn\)/);});
