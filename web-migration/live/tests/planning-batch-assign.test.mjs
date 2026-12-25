import test from "node:test";
import assert from "node:assert/strict";
import {buildBatchAssignments} from "../weekly-planning.mjs";
import {defaults,normalizePermissions,can} from "../public/permissions.mjs";
const view={workflow:{},venues:[],fields:[]};
const event=(id,more={})=>({id,plannerId:"",staffing:{status:"To plan",managerId:"",teamId:""},bookings:{CCG:{status:"To assign",supplier:"",userSet:true},Linen:{status:"To assign",supplier:"",userSet:true}},drinkOrder:"To order",dispatch:"Printed",...more});
test("multiple fields, fill-only default, no original mutation",()=>{
 const e=event("e",{plannerId:"old"});
 const r=buildBatchAssignments([e],{plannerId:"new",managerId:"m",teamId:"a"},{view});
 assert.equal(r.updates.get("e").plannerId,"old");
 assert.equal(r.updates.get("e").staffing.managerId,"m");
 assert.equal(r.updates.get("e").staffing.teamId,"a");
 assert.equal(r.updates.get("e").dispatch,"Needs reprint");
 assert.equal(e.staffing.managerId,"");
 assert.equal(r.rows.filter(x=>x.status==="change").length,2);
});
test("overwrite still preserves approval and saved order locks",()=>{
 const a=event("a",{plannerId:"old"}),b=event("b",{plannerId:"old"}),c=event("c",{drinkSupplier:"old"});
 const r=buildBatchAssignments([a,b,c],{plannerId:"new",drinkSupplier:"new"},{view,overwrite:true,locked:new Set(["b"]),linked:new Set(["c"])});
 assert.equal(r.updates.get("a").plannerId,"new");
 assert.equal(r.updates.has("b"),false);
 assert.equal(r.updates.get("c").drinkSupplier,"old");
});
test("CCLG inheritance is previewed and explicit Linen is preserved",()=>{
 const e=event("e");
 const r=buildBatchAssignments([e],{CCG:"supplier"},{view});
 assert.equal(r.updates.get("e").bookings.Linen.supplier,"supplier");
 assert.ok(r.rows.some(x=>x.field==="Linen"&&x.status==="change"));
 const s=buildBatchAssignments([e],{CCG:"supplier",Linen:"linen"},{view});
 assert.equal(s.updates.get("e").bookings.Linen.supplier,"linen");
 assert.equal(s.updates.get("e").bookings.Linen.supplierOverridden,true);
});
test("staffing confirmation and booking sent remain protected",()=>{
 const e=event("e",{staffing:{status:"Confirmed"},bookings:{CCG:{status:"Order sent",supplier:"old",userSet:true}}});
 const r=buildBatchAssignments([e],{managerId:"m",CCG:"new"},{view,overwrite:true});
 assert.equal(r.updates.size,0);
});
test("permissions default to Admin and require Planning edit, overwrite separate",()=>{
 assert.equal(can({role:"Admin"},"batchAssign","edit"),true);
 assert.equal(can({role:"Planner"},"batchAssign","edit"),false);
 const p=defaults("Planner");p.batchAssign=["view","edit"];
 const normalized=normalizePermissions(p,"Planner");
 assert.equal(can({role:"Planner",permissions:normalized},"batchAssign","edit"),true);
 assert.equal(can({role:"Planner",permissions:normalized},"batchAssignOverwrite","edit"),false);
 assert.throws(()=>normalizePermissions({...p,planning:["view"]},"Planner"));
});

import {eventViewAccess} from "../weekly-planning.mjs";
test("Event View requires planning access and a Director, admin or operations identity",()=>{
 for(const [role,policyRole,expected] of [["GM","GM",true],["OPM","Admin",true],["OPM","Standard user",true],["Finance","Finance",false],["Planner","Planner",false]]){
  assert.equal(eventViewAccess({policyRole,permissions:defaults(policyRole)},role),expected);
 }
 assert.equal(eventViewAccess({policyRole:"GM",permissions:{...defaults("GM"),planning:[]}},"GM"),false);
});
test("role agencies and named bar lead stay separate from general staffing",()=>{
 const original=event("e");
 const context={view:{...view,staffRecords:[{id:"lead",agencyId:"bar"}]}};
 const changes={floorAgency:"floor",barAgency:"bar",barLead:"lead"};
 const updated=buildBatchAssignments([original],changes,context).updates.get("e");
 assert.equal(updated.staffing.teamId,"");
 assert.deepEqual(updated.staffing.roleAgencies,{"Floor waiter":"floor","Bar staff":"bar"});
 assert.equal(updated.staffing.assignments["Bar staff"],"lead");
 assert.equal(buildBatchAssignments([updated],{barAgency:"other"},{...context,overwrite:true}).updates.size,0);
 assert.equal(buildBatchAssignments([{...original,barShifts:[{}]}],{barLead:"lead"},context).updates.size,0);
 assert.equal(buildBatchAssignments([original],changes,{...context,locked:new Set(["e"])}).updates.size,0);
});
