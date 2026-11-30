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
