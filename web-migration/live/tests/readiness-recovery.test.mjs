import test from "node:test";
import assert from "node:assert/strict";
import {missingMealServices,planningFailure} from "../public/planning-read.mjs";
test("Staffing flags only populated meals missing service and leaves saved values unchanged",()=>{
 const event={floorBasis:[{session:"Dinner",pax:100,style:" "},{session:"Lunch",pax:120,style:"Buffet"},{session:"Breakfast",pax:0},{session:"Reception",pax:100},{session:"Canapés",pax:100}]};
 const before=structuredClone(event);
 assert.deepEqual(missingMealServices(event),["Dinner"]);
 assert.deepEqual(event,before);
 event.floorBasis[0].style="Plated";
 assert.deepEqual(missingMealServices(event),[]);
 assert.deepEqual(missingMealServices({}),[]);
});
test("CCLG mixed release errors explain recovery without retrying saves",()=>{
 assert.match(planningFailure("does not provide an export named 'confirmPODelivery'"),/reload this page.*confirmPODelivery/);
 assert.equal(planningFailure("Save not confirmed"),"Save not confirmed");
});
