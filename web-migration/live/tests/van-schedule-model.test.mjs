import test from "node:test";
import assert from "node:assert/strict";
import {londonEpoch,vanEventBasis,cleanVanInput,vanScheduleProjection} from "../van-schedule-model.mjs";
test("London timestamps include summer time and reject ambiguous clock changes",()=>{
 assert.equal(londonEpoch("2026-07-01","09:00"),Date.parse("2026-07-01T08:00:00Z"));
 assert.equal(londonEpoch("2026-12-10","09:00"),Date.parse("2026-12-10T09:00:00Z"));
 assert.equal(londonEpoch("2026-10-25","01:30"),null);
 assert.equal(londonEpoch("2026-03-29","01:30"),null);
});
const event={date:"2026-12-10",venueId:"v",sessions:[{name:"Dinner",pax:100},{name:"Lunch",pax:100}],calc:{accessTime:"09:00",lunchStart:"14:00",lunchEnd:"15:00",dinnerServiceStart:"19:00",dinnerServiceEnd:"21:00"}};
const profiles=[{id:"c",name:"Chef A",role:"Chef",canDrive:true},{id:"d",name:"Driver B",role:"Driver"}],plan={rows:[{role:"Chef",quantity:1,chefId:"c"},{role:"Kitchen Porter",quantity:2,agencyId:"a",shift:"Double"}]};
test("uses shared first meal and access, no guessed travel estimate; transport overrides stay separate",()=>{
 const basis=vanEventBasis(event,{},plan,{address:"Test address"},profiles,[{id:"a",name:"Agency A"}]);
 assert.equal(basis.firstMeal,"Lunch");assert.equal(basis.drivers[0].id,"c");assert.equal(basis.porters[0].quantity,2);
 assert.equal(vanScheduleProjection(basis,null).calculation.suggestedAt,null);
 const saved=cleanVanInput({driverId:"c",travelMinutes:60,chefOverride:"Chef review"},basis);
 assert.equal(vanScheduleProjection(basis,saved).calculation.departureAt,Date.parse("2026-12-10T09:45:00Z"));
 assert.equal(vanScheduleProjection({...basis,fingerprint:"changed"},saved).stale,true);
 assert.throws(()=>cleanVanInput({driverId:"missing"},basis),/DRIVER_NOT_ELIGIBLE/);
 const manual=cleanVanInput({driverId:"c",travelMinutes:60,departureDate:"2026-12-10",departureTime:"09:30"},basis);
 assert.equal(vanScheduleProjection(basis,manual).calculation.departureAt,Date.parse("2026-12-10T09:30:00Z"));
});
test("missing active meal timing prevents false first meal inference",()=>{
 const basis=vanEventBasis({...event,calc:{...event.calc,lunchStart:""}},{},plan,{},profiles,[]);
 assert.equal(basis.firstMealAt,null);
});

import {cleanKitchenStaffing} from "../review22-staffing.mjs";
test("Travel Agreed follows one eligible chef through van save and withdrawal",()=>{
 const profiles=[{id:"c",role:"Chef",name:"C",canDrive:true},{id:"d",role:"Driver",name:"D"}];
 const row={role:"Chef",id:"1",quantity:1,chefId:"c",shift:"Single",travelAgreed:true};
 const input={rows:[row],status:"confirmed"};
 const plan=cleanKitchenStaffing(input,[],profiles);
 const basis=vanEventBasis(event,{},plan,{},profiles,[]);
 assert.equal(vanScheduleProjection(basis,{driverId:"d"}).effectiveDriverId,"c");
 assert.throws(()=>cleanVanInput({driverId:"d"},basis),/AGREEMENT/);
 const record=cleanVanInput({driverId:"c"},basis);
 const cleared=vanEventBasis(event,{},null,{},profiles,[]);
 assert.equal(vanScheduleProjection(cleared,record).effectiveDriverId,"");
 assert.equal(vanScheduleProjection(cleared,{driverId:"d"}).effectiveDriverId,"d");
 assert.throws(()=>cleanKitchenStaffing(input,[],[{...profiles[0],canDrive:false}]),/NOT_ELIGIBLE/);
 assert.throws(()=>cleanKitchenStaffing({...input,rows:[row,row]},[],profiles),/MULTIPLE/);
});
