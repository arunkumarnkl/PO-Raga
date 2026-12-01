import test from "node:test";
import assert from "node:assert/strict";
import {guestExtraPlan} from "../guest-extra-application.mjs";
const extra={id:"guest-extra-1",category:"Guests",client_status:"Accepted",units:1,quantity:20,revision:4};
const event={id:"event-1",sessions:[{name:"Lunch",pax:300,hall:"A"},{name:"Dinner",pax:300,hall:"B"}],po:{id:"po-1",status:"Issued",items:[1]},dispatch:"Printed",readyRevision:3,readyStamp:"test",staffing:{counts:{"Floor waiter":20}},approvedDrinksPackages:{scopes:[{name:"Gold",price:15}]}};
const sheet={eventInfo:{sessions:[{name:"Lunch",pax:300,hall:"A"},{name:"Dinner",pax:300,hall:"B"}]},menus:[{session:"Dinner"}]};
test("Accepted guest extra increases selected meal counts once, preserving manual shifts and existing order contents",()=>{
 const p=guestExtraPlan(event,extra,["Dinner"],sheet);
 assert.deepEqual(p.event.sessions.map(x=>x.pax),[300,320]);
 assert.deepEqual(p.sheet.eventInfo.sessions.map(x=>x.pax),[300,320]);
 assert.deepEqual(p.application.changes,[{session:"Dinner",before:300,after:320}]);
 assert.equal(p.event.po.status,"Needs review");
 assert.deepEqual(p.event.po.items,event.po.items);
 assert.equal(p.event.dispatch,"Needs reprint");
 assert.equal(p.event.readyRevision,0);
 assert.deepEqual(p.event.staffing,event.staffing);
 assert.deepEqual(p.event.approvedDrinksPackages,event.approvedDrinksPackages);
 assert.deepEqual(p.sheet.menus,sheet.menus);
 assert.equal(event.sessions[1].pax,300);
 assert.throws(()=>guestExtraPlan(p.event,extra,["Lunch"],p.sheet),/GUEST_EXTRA_ALREADY_APPLIED/);
});
test("Rejected and historical multiplier extras cannot change meal counts",()=>{
 for(const variant of [{client_status:"Draft"},{client_status:"Rejected"},{units:2},{quantity:0},{quantity:1.5}])assert.throws(()=>guestExtraPlan(event,{...extra,...variant},["Dinner"],sheet),/ACCEPTED_GUEST_EXTRA_REQUIRED/);
});
test("Session selection and stale Event Sheet counts are validated",()=>{
 assert.throws(()=>guestExtraPlan(event,extra,[],sheet),/SELECT_GUEST_MEAL_SESSIONS/);
 assert.throws(()=>guestExtraPlan(event,extra,["Dinner","Dinner"],sheet),/SELECT_GUEST_MEAL_SESSIONS/);
 assert.throws(()=>guestExtraPlan(event,extra,["Breakfast"],sheet),/INVALID_GUEST_SESSION/);
 const stale=structuredClone(sheet);stale.eventInfo.sessions[1].pax=310;
 assert.throws(()=>guestExtraPlan(event,extra,["Dinner"],stale),/SYNC_EVENT_SHEET_FIRST/);
 const p=guestExtraPlan(event,extra,["Lunch","Dinner"],sheet);
 assert.deepEqual(p.event.sessions.map(x=>x.pax),[320,320]);
 assert.equal(p.application.quantity,20);
});
