import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {sha256Hex} from "../auth.mjs";
import "../public/planning-engine.mjs";
import "../public/planning-method.mjs";
import {buildPlanningMail} from "../planning-mail.mjs";
import {currentSupplierOrders,supplierConfirmationView,cleanSupplierConfirmation,saveSupplierConfirmation} from "../supplier-confirmation.mjs";
const vendor={id:"v1",vendor_name:"Supplier A",mail_group:"supplier@example.test"};
const venue={id:"venue1",name:"Test Venue",address:"Test address"};
const line={source:"Supplier A",name:"Dinner plate",hall:"Main",qty:100,order:100,pack:1};
const event={id:"e1",venueId:venue.id,date:"2026-12-01",no:"1",sessions:[],cclg:{finalised:true,deliveries:[line]}};
test("individual supplier fingerprint changes with saved quantities and excludes internal routes",async()=>{
 const rows=await currentSupplierOrders(event,venue,[vendor]);
 assert.equal(rows.length,1);
 const revised={...event,cclg:{...event.cclg,deliveries:[{...line,qty:120,order:120}]}};
 assert.notEqual(rows[0].orderHash,(await currentSupplierOrders(revised,venue,[vendor]))[0].orderHash);
 const internal={...event,cclg:{...event.cclg,deliveries:[{...line,source:"Warehouse"},{...line,source:"Venue provided"},{...line,source:"Unassigned"}]}};
 assert.deepEqual(await currentSupplierOrders(internal,venue,[vendor]),[]);
 assert.deepEqual(await currentSupplierOrders(event,venue,[vendor,{...vendor,id:"v2"}]),[]);
});
test("current receipt key matches the existing Planning mail draft exactly",async()=>{
 const rows=await currentSupplierOrders(event,venue,[vendor]);
 const mail=await buildPlanningMail({kind:"cclg",eventIds:[event.id],orderType:"CCLG"},{events:[event]},[venue],{vendors:[vendor]});
 assert.equal(mail.drafts.length,1);
 const draft=mail.drafts[0];
 assert.equal(rows[0].dispatchKey,"cclg:"+await sha256Hex(JSON.stringify([draft.eventIds,draft.id,draft.orderKey])));
});
test("mail submission and actual confirmation evidence are independent",async()=>{
 const rows=await currentSupplierOrders(event,venue,[vendor]);
 const db={prepare(sql){return {bind(){return {first:async()=>sql.includes("po_mail_dispatch")?{state:"submitted"}:null}}}}};
 const view=await supplierConfirmationView(db,event.id,rows);
 assert.equal(view[0].mailState,"submitted");assert.equal(view[0].status,"not-recorded");assert.equal(view[0].revision,0);
 assert.ok(!Object.hasOwn(view[0],"dispatchKey"));
 const ambiguous=await supplierConfirmationView(db,event.id,[rows[0],{...rows[0],kind:"Linen"}]);
 assert.ok(ambiguous.every(r=>r.mailState==="ambiguous"));
});
test("evidence required and stale fingerprint rejected before a write",async()=>{
 const rows=await currentSupplierOrders(event,venue,[vendor]),row=rows[0];
 const input={kind:row.kind,supplierKey:row.supplierKey,orderHash:row.orderHash,expectedRevision:0,action:"confirm",evidence:"Reply received"};
 assert.ok(cleanSupplierConfirmation(input));
 assert.equal(cleanSupplierConfirmation({...input,evidence:" "}),null);
 assert.equal(cleanSupplierConfirmation({...input,action:"revoke"}),null);
 assert.equal((await saveSupplierConfirmation({}, {eventId:event.id,orders:[],input,planningRevision:1,actor:"planner"})).error,"SUPPLIER_ORDER_CHANGED");
});
test("supplier route requires event assignment and edit permission; task master source is complete",()=>{
 const api=readFileSync(new URL("../ops-core.mjs",import.meta.url),"utf8"),planning=readFileSync(new URL("../weekly-planning.mjs",import.meta.url),"utf8");
 const route=api.slice(api.indexOf("const supplierConfirmationPath"),api.indexOf("const venueVisitPath"));
 assert.ok(route.includes("taskEventScope([found.event],access.role,session)"));assert.ok(route.includes("canPlannerEdit(session,access,found.event)"));
 assert.ok(route.includes('method==="POST"&&!canEdit'));
 assert.ok(planning.includes("const d=rec.data,masters=await masterData(db),linked=await links(db,events)"));
});
