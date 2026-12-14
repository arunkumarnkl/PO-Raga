import test from "node:test";
import assert from "node:assert/strict";
import "../public/planning-engine.mjs";
const E=globalThis.WeeklyPlanning;
const event={sessions:[{name:"Reception",pax:100,hall:"Garden",pack:"Full"},{name:"Dinner",pax:100,hall:"Ballroom",pack:"Full"}]};
const venue={facilities:{Ice:{status:"Not provided"}},hallProfiles:[{name:"Ballroom",facilities:{Ice:{status:"Provided"}}}]};
test("ice availability follows each hall; quantity and charges are never inferred",()=>{
 const result=E.iceAvailabilityReview(event,venue);
 assert.equal(result.needsOrder,true);
 assert.deepEqual(result.halls.map(h=>[h.hall,h.status]),[["Garden","Not provided"],["Ballroom","Provided"]]);
 assert.equal(result.ordered,false);
 assert.ok(!Object.hasOwn(result,"quantity"));
 assert.ok(!Object.hasOwn(result,"charge"));
});
test("unknown and limited venue facilities remain a review, not a zero quantity",()=>{
 for(const status of ["Limited","Unknown"]){
  const result=E.iceAvailabilityReview(event,{facilities:{Ice:{status}}});
  assert.equal(result.needsCheck,true);
  assert.equal(result.needsOrder,false);
 }
});
test("venue item exception overrides the generic availability",()=>{
 const result=E.iceAvailabilityReview(event,{facilities:{Ice:{status:"Provided"}},itemExceptions:{IC10:"Not provided"}});
 assert.ok(result.halls.every(h=>h.exception&&h.status==="Not provided"));
});
test("no-drinks and table-only scopes do not create an automatic ice order",()=>{
 const result=E.iceAvailabilityReview({...event,approvedDrinksPackages:{scopes:[{packageId:"table-only",sessions:["Reception","Dinner"]}]}},venue);
 assert.deepEqual(result.halls,[]);
});
test("an existing saved order is retained and displayed for review",()=>{
 const result=E.iceAvailabilityReview({...event,ice:{finalised:true,deliveries:[{id:"IC10",variety:"Cubed",order:4}]}},venue);
 assert.equal(result.ordered,true);
 assert.equal(result.needsOrder,true);
});
test("manual ice request remains visible even without a drinks package",()=>{
 const result=E.iceAvailabilityReview({sessions:[],hall:"Garden",bookings:{Ice:{supplier:"Warehouse / Unit",unitQty:2}}},venue);
 assert.equal(result.manualOrder,true);
 assert.equal(result.needsOrder,true);
});
