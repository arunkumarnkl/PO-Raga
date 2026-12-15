import test from "node:test";
import assert from "node:assert/strict";
import {protectedPO,protectedEvent,assertProtectedPOEdit,assertProtectedPlanningQuantities,assertProtectedProcurementSnapshot,assertProtectedSavedOrder,protectedPOAmendment,assertProtectedArchive} from "../po-protected-order.mjs";
const service={source:"client",sharedSessions:["Reception","Dinner"],earlyExceptions:["Breakfast"],overrides:[]};
const plan={planningEventId:"event-1",planningInputStamp:"stamp-1",guests:{Breakfast:40,Lunch:0,Dinner:100},alcoholGuests:100,packagePolicy:{alcoholService:service}};
const event={id:"event-1",sessions:[{name:"Breakfast",pax:40},{name:"Reception",pax:80},{name:"Dinner",pax:100}],approvedDrinksPackages:{alcoholService:service}};
const link={event,stamp:"stamp-1",order:{id:"order-1",stale:false}};
const snapshot={order:[{id:"2",quantity:3,source:"Supplier"},{id:"3",quantity:2,source:"Unit"}],excludedSupplyProductIds:["1"],externalAlcoholRequirements:[{productId:"1",quantity:5}],unassignedAlcoholRequirements:[]};
test("Protected saved PO cannot switch event, replace service with standalone policy or silently change approved supply responsibility",()=>{
 assert.equal(protectedPO(plan),true);
 assert.equal(protectedEvent(event),true);
 assert.doesNotThrow(()=>assertProtectedPOEdit(plan,plan,structuredClone(plan)));
 for(const input of [{...plan,planningEventId:"other"},{...plan,planningInputStamp:""},{...plan,standalonePackageSelection:{}}])assert.throws(()=>assertProtectedPOEdit(plan,input),/PROTECTED_PO_PLANNING_LINK_REQUIRED/);
 assert.throws(()=>assertProtectedPOEdit(plan,plan,{}),/PROTECTED_PO_AMENDMENT_REQUIRED/);
 assert.throws(()=>assertProtectedPOEdit(plan,plan,{...plan,packagePolicy:{alcoholService:{...service,source:"ragasaan"}}}),/PROTECTED_PO_AMENDMENT_REQUIRED/);
 assert.doesNotThrow(()=>assertProtectedPOEdit({},{}));
});
test("Protected PO uses actual planned meal counts rather than shared evening chargeable PAX",()=>{
 assert.doesNotThrow(()=>assertProtectedPlanningQuantities(plan,event));
 assert.throws(()=>assertProtectedPlanningQuantities({...plan,guests:{...plan.guests,Dinner:80}},event),/PROTECTED_PO_PAX_CHANGED/);
 assert.throws(()=>assertProtectedPlanningQuantities({...plan,guests:{...plan.guests,Lunch:20}},event),/PROTECTED_PO_PAX_CHANGED/);
 assert.doesNotThrow(()=>assertProtectedPlanningQuantities(plan,{}));
});
test("Protected issue and routing require same fresh linked order and exclude external items from every procurement destination",()=>{
 assert.doesNotThrow(()=>assertProtectedSavedOrder(plan,snapshot,link,"order-1"));
 for(const changed of [null,{...link,stamp:"new"},{...link,order:{id:"order-2",stale:false}},{...link,order:{...link.order,stale:true}}])assert.throws(()=>assertProtectedSavedOrder(plan,snapshot,changed,"order-1"),/PROTECTED_PO_PLANNING_REVIEW_REQUIRED/);
 assert.throws(()=>assertProtectedSavedOrder(plan,snapshot,{...link,event:{...event,approvedDrinksPackages:{alcoholService:{...service,source:"external"}}}},"order-1"),/PROTECTED_PO_AMENDMENT_REQUIRED/);
 for(const source of ["Supplier","Unit"])assert.throws(()=>assertProtectedProcurementSnapshot(plan,{...snapshot,order:[...snapshot.order,{id:"1",quantity:1,source}]}),/PROTECTED_PO_SUPPLY_REVIEW_REQUIRED/);
 assert.throws(()=>assertProtectedProcurementSnapshot(plan,{order:[]}),/PROTECTED_PO_SNAPSHOT_REVIEW_REQUIRED/);
 assert.throws(()=>assertProtectedProcurementSnapshot(plan,{...snapshot,unassignedAlcoholRequirements:[{productId:"4"}]}),/PROTECTED_PO_SUPPLY_REVIEW_REQUIRED/);
 const quote={format:"Canned",approvalRequired:true};
 const premium={...plan,packagePolicy:{premiumMixerUpgrade:quote}};
 const premiumLink={...link,event:{...event,approvedDrinksPackages:{mixerActivation:{quote}}}};
 assert.doesNotThrow(()=>assertProtectedSavedOrder(premium,{order:[]},premiumLink,"order-1"));
 assert.throws(()=>assertProtectedSavedOrder(premium,{order:[]},{...premiumLink,event:{...event,approvedDrinksPackages:{mixerActivation:{quote:{...quote,format:"Glass Btl"}}}}},"order-1"),/PROTECTED_PO_AMENDMENT_REQUIRED/);
});

test("Protected operational amendments require explicit confirmation and retain actor, reason and prior revision",()=>{
 const context={revision:7,actor:"planner-1",kind:"routing",at:123};
 assert.deepEqual(protectedPOAmendment(plan,{amendmentReason:" Revised warehouse allocation ",confirmAmendment:true},context),{version:1,previousRevision:7,reason:"Revised warehouse allocation",actor:"planner-1",kind:"routing",recordedAt:123});
 for(const input of [{},{amendmentReason:"reason"},{confirmAmendment:true,amendmentReason:" "},{confirmAmendment:true,amendmentReason:"x".repeat(501)}])assert.throws(()=>protectedPOAmendment(plan,input,context),/PROTECTED_PO_AMENDMENT_REASON_REQUIRED/);
 assert.throws(()=>protectedPOAmendment(plan,{amendmentReason:"reason",confirmAmendment:true},{...context,revision:0}),/PROTECTED_PO_AMENDMENT_REVIEW_REQUIRED/);
 assert.equal(protectedPOAmendment({},{}),null);
 assert.throws(()=>assertProtectedArchive(plan),/PROTECTED_PO_CANCELLATION_REVIEW_REQUIRED/);
 assert.doesNotThrow(()=>assertProtectedArchive({}));
});
