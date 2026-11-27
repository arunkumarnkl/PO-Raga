import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const read=path=>readFileSync(new URL(path,import.meta.url),"utf8");

test("Finance has a role-gated sidebar entry and dashboard tile",()=>{
 const html=read("../public/index.html");
 assert.match(html,/data-ops-target="open-ops-finance" data-ops-module="finance"/);
 assert.match(html,/<strong>Finance<\/strong>/);
 assert.match(html,/id="ops-finance-workspace"/);
});
test("Finance visibility follows account authorization; no Planner or Kitchen Finance grant",()=>{
 const dashboard=read("../public/operations-dashboard.mjs");
 assert.match(dashboard,/if\(module==="finance"\)return profile\.role==="Admin"\|\|profile\.finance===true\|\|profile\.policyRole==="Finance"/);
 const app=read("../public/app.mjs");
 assert.match(app,/const financeOps=adminOps\|\|profile\.finance===true\|\|profile\.policyRole==="Finance"/);
 assert.match(app,/\["open-ops-finance",financeOps\]/);
 assert.match(app,/operations\.open\("finance"\)/);
});
test("Finance deep link remains role-gated and loads the existing Finance workspace",()=>{
 const app=read("../public/app.mjs");
 assert.match(app,/workspace==="finance"&&!\$\("open-ops-finance"\)\.hidden/);
 assert.match(app,/operations\.open\("finance",planningEvent\|\|""\)/);
 const ui=read("../public/operations-workspaces.mjs");
 assert.match(ui,/header\("Finance Dashboard"/);
 assert.match(ui,/Event financial overview/);
});
test("The backend protects Finance ledger, contracts and totals",()=>{
 const api=read("../ops-core.mjs");
 assert.match(api,/const isFinance=a=>\["OPM","Finance"\]\.includes\(a\.role\)/);
 assert.match(api,/if\(!isFinance\(access\)\)return fail\("FINANCE_ROLE_REQUIRED",403\)/);
 assert.match(api,/\/api\/ops\/finance\/overview/);
 assert.match(api,/\/api\/ops\/finance\/ledger/);
});

test("Finance shares the Weekly Planning home while explicit finance routes remain role gated",()=>{
 const app=read("../public/app.mjs");assert.match(app,/else await openPlanningHome\(\)/);assert.match(app,/if\(!\$\("open-planning"\)\.hidden\)\{await openPlanningPanel\("Plan"\);return;\}/);
});
