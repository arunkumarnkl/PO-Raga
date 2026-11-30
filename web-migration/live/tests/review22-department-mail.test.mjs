import test from "node:test";
import assert from "node:assert/strict";
import "../public/planning-engine.mjs";
import "../public/planning-method.mjs";
import {buildPlanningMail,kitchenMailEvent} from "../planning-mail.mjs";
test("Kitchen mail source uses confirmed Porter rows and never named Chef or legacy kitchen rows",()=>{
 const ev={id:"e",staffing:{plannerPay:{plannerId:"p",useAssigned:false},counts:{Chef:9}},specialShifts:[{role:"Kitchen Porter",count:99}]};
 const plan={status:"confirmed",rows:[{role:"Chef",chefId:"c",quantity:1,shift:"Single"},{role:"Kitchen Porter",agencyId:"k",quantity:2,start:"10:00",finish:"22:00",breakMinutes:30}]};
 assert.equal(kitchenMailEvent(ev,{...plan,status:"draft"}),null);
 const source=kitchenMailEvent(ev,plan);assert.equal(source.specialShifts.length,1);assert.equal(source.specialShifts[0].count,2);assert.deepEqual(source.staffing.counts,{});assert.equal(source.staffing.plannerPay.plannerId,"p");
});

test("confirmed named Chef can receive optional direct email, without rates or agency details",async()=>{
 const ev={id:"event-1",date:"2026-11-30",venueId:"v",title:"Example",sessions:[],staffing:{counts:{}}};
 const data={events:[ev],teams:[],staffRecords:[{id:"c",name:"Sample Chef",role:"Chef",email:"chef@example.test",singleShiftRate:125,doubleShiftRate:225}],kitchenPlan:{status:"confirmed",rows:[{role:"Chef",chefId:"c",quantity:1,shift:"Double",agencyId:""}]}};
 const input={kind:"staffing",department:"kitchen",eventIds:[ev.id]},venues=[{id:"v",name:"Example venue"}];
 const result=await buildPlanningMail(input,data,venues,{});
 assert.equal(result.drafts.length,1);assert.equal(result.drafts[0].to,"chef@example.test");assert.equal(result.drafts[0].id,"chef:c");assert.match(result.drafts[0].body,/Double shift/);assert.doesNotMatch(result.drafts[0].body,/225|125/);
 assert.equal((await buildPlanningMail(input,{...data,kitchenPlan:{...data.kitchenPlan,status:"draft"}},venues,{})).drafts.length,0);
 assert.equal((await buildPlanningMail({...input,department:"operations"},data,venues,{})).drafts.length,0);
});
