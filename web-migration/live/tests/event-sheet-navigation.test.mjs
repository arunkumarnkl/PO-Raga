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
 assert.match(app,/operations\.open\("event"\)/);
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
