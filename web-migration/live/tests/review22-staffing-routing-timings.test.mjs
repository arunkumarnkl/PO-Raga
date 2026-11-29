import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import "../public/planning-engine.mjs";
import {staffingAgencyAllocations} from "../planning-mail.mjs";
const E=globalThis.WeeklyPlanning;
const data={teams:[{id:"floor",name:"Floor only",roles:["Floor waiter"]},{id:"kitchen",name:"Kitchen only",roles:["Chef","Kitchen Porter"]}],staffRecords:[]};
test("Kitchen roles never fall back to the legacy floor agency",()=>{
 const s={teamId:"floor",roleAgencies:{"Kitchen Porter":"kitchen"}};
 assert.equal(E.staffingRoleAgency(s,"Chef",data),"");
 assert.equal(E.staffingRoleAgency(s,"Kitchen Porter",data),"kitchen");
 assert.equal(E.staffingRoleAgency(s,"Floor waiter",data),"floor");
 assert.equal(E.agencySuppliesRole(data.teams[0],"Chef"),false);
 assert.equal(E.agencySuppliesRole(data.teams[1],"Kitchen Porter"),true);
 assert.equal(E.staffingRoleAgency({teamId:"floor",roleAgencies:{"Floor waiter":""}},"Floor waiter",data),"");
});
test("Agency email excludes missing or ineligible kitchen allocations from floor agency",()=>{
 const prior=globalThis.WeeklyMethod;
 try {
  globalThis.WeeklyMethod={staffingSuggestions:()=>({floor:{},bar:{}}),staffingReviewState:()=>"reviewed",actualShift:()=>({breakMinutes:0,minutes:240}),norm:x=>String(x||"").toLowerCase()};
  const event={id:"example",date:"2026-12-01",title:"Synthetic",sessions:[],staffing:{teamId:"floor",counts:{"Floor waiter":2,"Chef":1,"Kitchen Porter":1},chefAssignments:[{agencyId:"",count:1,shift:"Single"}]},waiterShifts:[{count:2,start:"12:00",end:"14:00"}],specialShifts:[{role:"Kitchen Porter",count:1,start:"12:00",end:"16:00",agencyId:"floor"}]};
  const missing=staffingAgencyAllocations(event,data,{name:"Test venue"});
  assert.deepEqual(missing.sections.get("floor").rows.map(r=>r.role),["Floor staff"]);
  assert.equal(missing.warnings.length,2);
  event.staffing.chefAssignments[0].agencyId="kitchen";
  event.specialShifts[0].agencyId="kitchen";
  const assigned=staffingAgencyAllocations(event,data,{name:"Test venue"});
  assert.deepEqual(assigned.sections.get("floor").rows.map(r=>r.role),["Floor staff"]);
  assert.deepEqual(assigned.sections.get("kitchen").rows.map(r=>r.role),["Kitchen Porter","Chef (Single shift)"]);
  assert.equal(assigned.warnings.length,0);
 }finally{globalThis.WeeklyMethod=prior;}
});
test("Staffing uses a single timing input table and real editable suggestion cells",()=>{
 const p=readFileSync(new URL("../public/planning.mjs",import.meta.url),"utf8"),css=readFileSync(new URL("../public/planning.css",import.meta.url),"utf8");
 assert.match(p,/staffTimingInputs\(e,c,timingFields\)/);
 assert.doesNotMatch(p,/staffTimingProjectionHTML|id="staff-timing-preview"|Default staffing agency/);
 assert.match(p,/target\.dataset\.staffValue="edited"/);
 assert.match(p,/field\.dataset\.staffValue="suggested"/);
 assert.match(p,/if\(status==="pending"\|\|status==="cleared"\)return null/);
 assert.match(css,/\[data-staff-value="suggested"\]/);
 assert.match(css,/\[data-staff-value="confirmed"\]/);
});
