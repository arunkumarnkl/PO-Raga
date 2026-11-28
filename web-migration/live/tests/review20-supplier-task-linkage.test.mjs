import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {supplierTaskSource,readSupplierTaskStates} from "../supplier-confirmation.mjs";
import {projectOperationalTasks} from "../event-task-overview.mjs";
const vendor={id:"v1",vendor_name:"Supplier A"},venue={id:"venue1",name:"Test Venue",address:"Test address"};
const line={source:"Supplier A",name:"Dinner plate",hall:"Main",qty:100,order:100,pack:1};
const event={id:"e1",venueId:venue.id,date:"2026-12-01",no:"1",sessions:[],cclg:{finalised:true,deliveries:[line]},linen:{finalised:true,deliveries:[{...line,source:"Unassigned"}]}};
test("current supplier source retains unresolved positive routes and excludes warehouse and venue provided lines",async()=>{
 const source=await supplierTaskSource({...event,cclg:{...event.cclg,deliveries:[line,{...line,source:"Warehouse"},{...line,source:"Venue provided"},{...line,source:"Unknown vendor"}]}},venue,[vendor]);
 assert.equal(source.orders.length,1);assert.deepEqual(source.unresolved,["CCLG","Linen"]);
 assert.deepEqual((await supplierTaskSource(event,venue,[vendor,{...vendor,id:"v2"}])).unresolved,["CCLG","Linen"]);
});
test("current evidence lookup excludes obsolete fingerprints and private evidence",async()=>{
 const source=await supplierTaskSource(event,venue,[vendor]),order=source.orders[0];
 const queries=[],db={prepare(sql){return {bind(...args){queries.push({sql,args});return {all:async()=>({results:sql.includes("ops_supplier_confirmation")?[{event_id:event.id,kind:order.kind,supplier_key:order.supplierKey,order_hash:order.orderHash,status:"confirmed"}]:[{dispatch_key:order.dispatchKey,state:"submitted"}]})}}}}};
 const state=(await readSupplierTaskStates(db,[source])).get(event.id);
 assert.equal(state.orders[0].status,"confirmed");assert.equal(state.orders[0].mailState,"submitted");assert.ok(!Object.hasOwn(state.orders[0],"evidence"));
 const changed=await supplierTaskSource({...event,date:"2026-12-02"},venue,[vendor]);
 const next=(await readSupplierTaskStates(db,[changed])).get(event.id);
 assert.equal(next.orders[0].status,"not-recorded");assert.equal(next.orders[0].mailState,"not-recorded");
 assert.equal(JSON.parse(queries[0].args[0])[0].eventId,event.id);
 assert.ok(!queries[0].sql.includes("c.evidence"));
});
test("individual confirmations override only the derived supplier tasks, not saved category states",()=>{
 const source={bookingStatus:{CCG:"Confirmed",Linen:"Supplier assigned"},supplierTasks:{unresolved:["Linen"],orders:[{kind:"CCLG",supplierKey:"a",supplier:"A",status:"confirmed",mailState:"submitted"},{kind:"CCLG",supplierKey:"b",supplier:"B",status:"not-recorded",mailState:"not-recorded"},{kind:"Linen",supplierKey:"c",supplier:"C",status:"not-recorded",mailState:"submitted"},{kind:"Linen",supplierKey:"d",supplier:"D",status:"revoked",mailState:"submitted"}]}};
 const tasks=projectOperationalTasks(event,source),find=k=>tasks.find(t=>t.key===k);
 assert.equal(find("supplier-confirmation:cclg:a"),undefined);
 assert.equal(find("supplier-confirmation:cclg:b").status,"Needs review");
 assert.equal(find("supplier-confirmation:linen:c").status,"Pending");
 assert.equal(find("supplier-confirmation:linen:d").status,"Needs review");
 assert.equal(find("supplier-send:linen:unresolved").status,"Needs review");
 assert.equal(source.bookingStatus.CCG,"Confirmed");
});
test("operational source shares confirmation route venue overlays and scoped current lookup",()=>{
 const src=readFileSync(new URL("../weekly-planning.mjs",import.meta.url),"utf8");
 assert.ok(src.includes("supplierTaskSource(e,mailVenues.find(v=>v.id===e.venueId),lookup.vendors)"));
 assert.ok(src.includes("supplierTasks:supplierStates.get(e.id)"));
});
