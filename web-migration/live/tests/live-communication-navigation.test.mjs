import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {DatabaseSync} from "node:sqlite";
import {portfolioRoute} from "../portfolio-allocation.mjs";
import {openIntegratedRenderer,MAIN} from "../public/menu-renderer-direct.mjs";
const source=p=>readFileSync(new URL(p,import.meta.url),"utf8");
test("Portfolio allows same Owner/Reviewer on existing underscore task identifiers",async()=>{
 const sql=new DatabaseSync(":memory:");
 try{
  sql.exec("CREATE TABLE auth_users(id TEXT PRIMARY KEY); CREATE TABLE ops_operations_audit(id TEXT,event_id TEXT,record_type TEXT,record_id TEXT,action TEXT,payload TEXT,actor_id TEXT);");
  sql.exec(source("../migrations/0024_portfolio_allocations.sql"));
  const db={prepare(query){const stmt=sql.prepare(query);let args=[];return {bind(...v){args=v;return this;},run:async()=>({meta:{changes:Number(stmt.run(...args).changes)}}),first:async()=>stmt.get(...args)||null};}};
  const input={taskKey:"cclg_po",ownerRole:"Operations",reviewerRole:"Operations",dueLabel:"Event week",requirement:"Required",enabled:true,expectedRevision:1};
  const req=()=>new Request("https://example.test/api/portfolio/config",{method:"POST",body:JSON.stringify(input)});
  assert.equal((await portfolioRoute(req(),{DB:db},{id:"admin",role:"Admin"},()=>false)).status,403);
  assert.equal((await portfolioRoute(req(),{DB:db},{id:"planner",role:"Standard user"},()=>true)).status,403);
  const response=await portfolioRoute(req(),{DB:db},{id:"admin",role:"Admin"},()=>true);
  assert.equal(response.status,200);assert.equal((await response.json()).revision,2);
  const row=sql.prepare("SELECT owner_role,reviewer_role,revision FROM ops_portfolio_rules WHERE task_key='cclg_po'").get();
  assert.equal(row.owner_role,"Operations");assert.equal(row.reviewer_role,"Operations");assert.equal(row.revision,2);
  assert.equal((await portfolioRoute(req(),{DB:db},{id:"admin",role:"Admin"},()=>true)).status,409);
 }finally{sql.close();}
});
test("Detached Menu Entry mount must never open a fullscreen fallback",async()=>{
 let called=false;
 await assert.rejects(openIntegratedRenderer(()=>{called=true;},{location:{origin:MAIN}},null,{mount:{isConnected:false}}),/Menu view changed/);
 assert.equal(called,false);
});
test("Menu editor and summary use distinct visibility and a current connected mount",()=>{
 const ws=source("../public/operations-workspaces.mjs");
 assert.ok(ws.includes("panel.hidden=!editing"));
 assert.ok(ws.includes("summary.hidden=editing"));
 assert.ok(ws.includes('eventMenuSummaryMarkup(display,revision,state.eventId,window.location.origin,{reference:true,instructionSlots:true,selectedSessions:'));
 assert.ok(ws.includes('parkMealNotes(host())'));
 assert.ok(ws.includes('placeMealNotes(host())'));
 assert.ok(!ws.includes('native.className="ops-native-summary-mount"'));
 assert.ok(ws.includes('state.eventSectionView==="menu"&&state.menuPane!=="summary"&&mount?.isConnected'));
 const nav=ws.split("\n").find(s=>s.includes("const kitchenNav="));
 assert.ok(!nav.includes("Ops UNIT Prep"));assert.ok(!nav.includes("kitchen-dispatch:BLUE"));
 assert.ok(ws.includes('state.mode==="dispatch"&&state.zone==="BLUE"'));
 assert.ok(ws.includes('unitZone()?"":kitchenNav()+miseNav()'));
 const zones=ws.split("\n").find(s=>s.includes("const miseNav="));
 for(const zone of ["PURPLE","GREEN","YELLOW"])assert.ok(zones.includes("kitchen-dispatch:"+zone));
 assert.ok(!zones.includes("kitchen-dispatch:BLUE"));
});
test("Staffing communication actions use the current event and retain permission and manual review guards",()=>{
 const planning=source("../public/planning.mjs"),kitchen=source("../public/department-staffing-ui.mjs");
 assert.ok(planning.includes('const canNotifyStaff=()=>allowed("plan:edit")&&rights.staffEdit===true'));
 assert.ok(planning.includes('button("Email","email-staffing",e.id)'));
 assert.ok(planning.includes('button("WhatsApp","whatsapp-staffing",e.id)'));
 assert.ok(planning.includes('case "email-staffing":if(e)reviewPlanningMail("staffing",[e])'));
 assert.ok(kitchen.includes('action:"manual-review"'));assert.ok(kitchen.includes('data.plan?.status!=="confirmed"'));
});
test("PO email review explains missing supplier recipient rather than silently disabling the control",()=>{
 const po=source("../public/po-ui.mjs");
 assert.ok(po.includes("send.disabled=!previewData||!select.value||sending;"));
 assert.ok(po.includes("No valid PO mail group for this supplier."));
 assert.ok(po.includes("submit.disabled=!review.directMail"));
 assert.ok(po.includes("Internal Blue Zone dispatch. No separate Warehouse Word PO or PO email is required."));
});
