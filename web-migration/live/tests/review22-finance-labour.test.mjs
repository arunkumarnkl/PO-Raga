import test from "node:test";
import assert from "node:assert/strict";
import {financeLabourView} from "../review22-finance-labour.mjs";
const teams=[{id:"ops",name:"Operations Agency",roles:["Floor waiter"],hourlyRate:15},{id:"k",name:"Kitchen Agency",roles:["Kitchen Porter"],hourlyRate:12}];
const staff=[{id:"m",role:"Event Manager",name:"Manager",singleShiftRate:100,doubleShiftRate:190},{id:"c",role:"Chef",name:"Chef",singleShiftRate:125,doubleShiftRate:210},{id:"p",role:"Planner",name:"Planner",plannerContactId:"p1",singleShiftRate:110,doubleShiftRate:200}];
const event={plannerId:"p1",staffing:{status:"Confirmed",plannerPay:{useAssigned:true,plannerId:"p1",shift:"Single"},managerId:"m",managerShift:"Double",counts:{"Floor waiter":2,"Event Manager":1}},waiterShifts:[{count:2,agencyId:"ops",start:"18:00",end:"01:00",breakMinutes:30}]};
const kitchen={status:"confirmed",rows:[{role:"Chef",chefId:"c",quantity:1,shift:"Double"},{role:"Kitchen Porter",quantity:2,agencyId:"k",start:"16:00",finish:"22:00",breakMinutes:30}]};
test("Finance estimates both departments with fixed pay excluded from hours",()=>{
 const x=financeLabourView(event,kitchen,teams,staff,[{id:"p1",name:"Planner"}]).labour;
 assert.equal(x.totals.operations.plannedMinutes,780);assert.equal(x.totals.kitchen.plannedMinutes,660);
 assert.equal(x.totals.operations.knownCostPence,49500);assert.equal(x.totals.kitchen.knownCostPence,34200);
 assert.equal(x.estimatedTotalPence,83700);assert.equal(x.actualRecorded,false);
 assert.equal(x.rows.filter(r=>r.payBasis==="shift").every(r=>r.plannedMinutes===null&&r.actualMinutes===null),true);
});
test("Missing rates and unmatched requirements do not create a complete total",()=>{
 const x=financeLabourView({...event,staffing:{...event.staffing,counts:{...event.staffing.counts,Hostess:2}}},kitchen,teams.filter(t=>t.id!=="k"),staff).labour;
 assert.equal(x.estimatedTotalPence,null);assert.equal(x.rows.find(r=>r.role==="Kitchen Porter").totalPence,null);assert.ok(x.warnings.some(w=>w.includes("Hostess")));
});
test("Legacy kitchen rows do not contribute to estimated costs",()=>{
 const x=financeLabourView({...event,staffing:{...event.staffing,counts:{...event.staffing.counts,Chef:9},chefAssignments:[{count:9}]}},kitchen,teams,staff).labour;
 assert.equal(x.estimatedTotalPence,null);assert.equal(x.totals.kitchen.knownCostPence,34200);assert.ok(x.warnings.some(w=>w.includes("Legacy Kitchen")));
});

test("independent Kitchen Porter uses own shift rate, not agency hourly rates",()=>{
 const named={id:"port1",role:"Kitchen Porter",name:"Named Porter",singleShiftRate:95,doubleShiftRate:160};
 const plan={status:"confirmed",rows:[{id:"named",role:"Kitchen Porter",quantity:1,porterId:"port1",agencyId:"",name:named.name,shift:"Double",payBasis:"shift"}]};
 const x=financeLabourView(event,plan,teams,[...staff,named],[{id:"p1",name:"Planner"}],[],true).labour;
 const row=x.rows.find(r=>r.role==="Kitchen Porter");
 assert.equal(row.name,"Named Porter");assert.equal(row.totalPence,16000);assert.equal(row.plannedMinutes,null);assert.equal(row.agencyId,"");assert.equal(x.totals.kitchen.knownCostPence,16000);
});
