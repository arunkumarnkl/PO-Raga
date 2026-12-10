import test from "node:test";
import assert from "node:assert/strict";
import {targetVanArrival,planVanDeparture,eligibleVanDrivers,vanDriverCost} from "../van-schedule-rules.mjs";

const at=(h,m=0)=>Date.UTC(2026,11,10,h,m);
const sample={accessAt:at(9),firstMealAt:at(14),travelSeconds:3600};
test("target arrival is three hours before meal, not before access",()=>{
 assert.equal(targetVanArrival(sample).arrivalAt,at(11));
 assert.equal(planVanDeparture(sample).suggestedAt,at(9,45));
 assert.equal(planVanDeparture({...sample,trafficMinutes:0}).suggestedAt,at(10));
});
test("short preparation window and early arrival waiting are explicit",()=>{
 const v=planVanDeparture({...sample,firstMealAt:at(11)});
 assert.equal(v.arrivalAt,at(9));assert.equal(v.preparationShortfallMinutes,60);
 assert.equal(v.waitBeforeAccessMinutes,15);
 assert.equal(planVanDeparture({...sample,accessAt:at(15)}).status,"access_after_meal");
});
test("missing source inputs never generate an invented route or departure",()=>{
 for(const [key,status] of [["accessAt","missing_access"],["firstMealAt","missing_meal"],["travelSeconds","missing_route"]]){
  const v=planVanDeparture({...sample,[key]:null});
  assert.equal(v.status,status);assert.equal(v.suggestedAt,null);
 }
 assert.equal(planVanDeparture({...sample,travelSeconds:null,overrideAt:at(8)}).departureAt,at(8));
});
test("prior-day departures, rounding and overrides retain absolute dates",()=>{
 assert.equal(planVanDeparture({...sample,accessAt:at(0),firstMealAt:at(2)}).suggestedAt,at(0)-75*60000);
 assert.equal(planVanDeparture({...sample,travelSeconds:3610}).suggestedAt,at(9,40));
 const v=planVanDeparture({...sample,overrideAt:at(10,30)});
 assert.equal(v.departureAt,at(10,30));assert.equal(v.suggestedAt,at(9,45));assert.equal(v.lateForTarget,true);
});
test("invalid configuration and overrides are rejected",()=>{
 assert.throws(()=>planVanDeparture({...sample,trafficMinutes:-1}),/INVALID_TRANSPORT_SETTINGS/);
 assert.throws(()=>planVanDeparture({...sample,prepMinutes:2.5}),/INVALID_PREPARATION_ALLOWANCE/);
 assert.throws(()=>planVanDeparture({...sample,overrideAt:"09:00"}),/INVALID_DEPARTURE_OVERRIDE/);
});
const chef={id:"c",name:"Chef A",role:"Chef",canDrive:true,drivingAllowancePence:3000};
const driver={id:"d",name:"Driver A",role:"Driver"};
test("drivers use independent profiles; assigned eligible chefs first",()=>{
 assert.deepEqual(eligibleVanDrivers([driver,chef,{...chef,id:"off",active:false},{...chef,id:"agency",agencyId:"a"},{id:"x",role:"Chef"}],["c"]).map(p=>p.id),["c","d"]);
});
test("Chef driving allowance adds cost without a second headcount",()=>{
 assert.deepEqual(vanDriverCost({profile:chef,chefIds:["c"]}),{status:"ready",additionalPence:3000,additionalHeadcount:0,kind:"chef_driving_allowance"});
 assert.equal(vanDriverCost({profile:chef}).status,"chef_allocation_required");
 assert.equal(vanDriverCost({profile:{...chef,drivingAllowancePence:null},chefIds:["c"]}).status,"allowance_review");
});
test("dedicated drivers contribute one allocation; missing rates require review",()=>{
 assert.deepEqual(vanDriverCost({profile:driver,driverPayPence:9000}),{status:"ready",additionalPence:9000,additionalHeadcount:1,kind:"dedicated_driver"});
 assert.equal(vanDriverCost({profile:driver}).status,"driver_rate_review");
 assert.equal(vanDriverCost({profile:{...driver,active:false}}).status,"invalid_driver");
});
