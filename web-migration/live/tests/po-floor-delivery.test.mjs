import test from "node:test";
import assert from "node:assert/strict";
import {firstFloorArrival,deliveryLimit,deliveryProblem,confirmPODelivery,defaultCCLGLogistics,cleanCCLGLogistics} from "../public/cclg-engine.mjs";
import {halfHourChoices} from "../public/staffing-summary.mjs";
const event={date:"2027-01-01",arrivalTime:"06:00",waiterShifts:[{start:"07:30"},{start:"06:45",count:2},{start:"05:00",count:0}],barShifts:[{start:"05:00"}],calc:{accessTime:"06:30"}};
test("floor shift controls the exact default regardless of venue, guest and bar arrival",()=>{
 assert.equal(firstFloorArrival(event),"06:45");
 const l=defaultCCLGLogistics(event);
 assert.equal(l.deliveryDate,event.date);
 assert.equal(l.deliveryTime,"06:15");
 assert.equal(deliveryProblem(event,l),"");
 assert.match(deliveryProblem(event,{...l,deliveryTime:"06:16",floorArrival:"08:00"}),/06:15/);
 assert.equal(deliveryProblem(event,{...l,deliveryDate:"2026-12-31",deliveryTime:"23:59"}),"");
 assert.match(deliveryProblem(event,{...l,deliveryDate:"2027-01-02",deliveryTime:"00:00"}),/06:15/);
 assert.equal(defaultCCLGLogistics(event,{}, {...l,deliveryTime:"05:45"}).deliveryTime,"05:45");
});
test("manual floor arrival required without a floor shift",()=>{
 const e={date:event.date,arrivalTime:"07:00"};
 assert.match(deliveryProblem(e,{}),/first floor/);
 const l=defaultCCLGLogistics(e,{},cleanCCLGLogistics({floorArrival:"06:00"}));
 assert.equal(l.deliveryTime,"05:30");
 assert.equal(deliveryProblem(e,l),"");
});
test("midnight rollover requires explicit confirmation",()=>{
 assert.deepEqual(deliveryLimit(event.date,"00:15"),{date:"2026-12-31",time:"23:45",crossesMidnight:true});
 const e={date:event.date,firstArrival:"00:15"},l=defaultCCLGLogistics(e);
 assert.ok(confirmPODelivery(e,l,()=>false));
 assert.equal(confirmPODelivery(e,l,()=>true),"");
 assert.equal(deliveryLimit(event.date,"00:30").date,event.date);
});
test("time choices run 05:00 through 04:30, retaining precise existing values",()=>{
 const values=halfHourChoices("06:13").map(([v])=>v);
 assert.deepEqual(values.slice(1,5),["05:00","05:30","06:00","06:13"]);
 assert.equal(values.at(-1),"04:30");
 assert.equal(new Set(values).size,50);
});

test("Live Editor reads confirmed floor shifts from the sheet even when the event queue omits timings",async()=>{
 const {sheetFloorArrival}=await import('../public/operations-workspaces.mjs');
 const rows=[{role:"Bar Staff",count:3,start:"05:00"},{role:"Floor Staff",count:2,start:"05:30",suggestedTiming:true},{role:"Floor Staff",count:0,start:"06:00"}];
 assert.equal(sheetFloorArrival({rows},{}),"");
 rows.push({role:"Floor Staff",count:4,start:"10:00"},{role:"Floor Staff",count:12,start:"06:30"});
 const arrival=sheetFloorArrival({rows},{});
 assert.equal(arrival,"06:30");
 assert.equal(deliveryLimit("2026-12-26",arrival).time,"06:00");
});
