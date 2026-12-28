import test from "node:test";import assert from "node:assert/strict";import {weeklyLabourReport} from "../weekly-finance-labour.mjs";
const row=(department,name,totalPence)=>({department,name,role:department==="kitchen"?"Kitchen Porter":"Floor waiter",quantity:2,plannedMinutes:department==="kitchen"?null:600,totalPence});
const l={rows:[row("operations","Agency A",10000),row("kitchen","Agency A",16000)]};
const saved={rows:[{actualCostPence:11000},{actualCostPence:17000}]};
const event=(id,record,labour=l)=>({id,date:"2026-12-07",title:id,venue:"Hall",labour,record});
test("Finalised labour snapshots, current drafts and stale drafts are never mixed",()=>{
 const r=weeklyLabourReport([event("1",{status:"finalised",stale:true,planned:l,actual:saved},{rows:[row("kitchen","New rate",99999)]}),event("2",{status:"draft",stale:false,actual:saved}),event("3",{status:"draft",stale:true,actual:saved})]);
 assert.equal(r.total.plannedPence,78000);assert.equal(r.total.finalActualPence,28000);assert.equal(r.total.draftActualPence,28000);assert.equal(r.total.unrecordedRows,2);assert.equal(r.groups.length,2);assert.equal(r.departments.kitchen.finalActualPence,17000);assert.equal(r.events[2].status,"Stale draft");
});
