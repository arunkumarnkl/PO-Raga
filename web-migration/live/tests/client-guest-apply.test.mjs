import test from "node:test";
import assert from "node:assert/strict";
import {clientGuestPlan} from "../client-guest-apply.mjs";
const sessions=[{name:"Lunch",hall:"A",pax:250,pack:"Full"},{name:"Dinner",hall:"B",pax:300,pack:"Full"}];
const event={id:"event",sessions,po:{status:"Issued",items:[1]},dispatch:"Printed",readyRevision:3,readyStamp:"saved",staffing:{counts:{"Floor waiter":20}},cclg:{finalised:true,items:[1]}};
const sheet={eventInfo:{sessions},menus:[{session:"Dinner"}],clientApprovalEvidence:"prior"};
const evidence={decision:"changes",reviewed:true,proposals:{guestCounts:[{sessionIndex:0,name:"Lunch",hall:"A",previous:250,requested:240},{sessionIndex:1,name:"Dinner",hall:"B",previous:300,requested:320}]}};
test("Applies selected absolute count to both records without changing other sessions or saved orders",()=>{
 const p=clientGuestPlan(event,sheet,evidence,[1]);
 assert.deepEqual(p.event.sessions.map(s=>s.pax),[250,320]);assert.deepEqual(p.sheet.eventInfo.sessions.map(s=>s.pax),[250,320]);
 assert.deepEqual(p.event.cclg,event.cclg);assert.deepEqual(p.event.staffing,event.staffing);assert.deepEqual(p.event.po.items,event.po.items);
 assert.equal(p.event.po.status,"Needs review");assert.equal(p.event.dispatch,"Needs reprint");assert.equal(p.event.readyRevision,0);
 assert.equal(p.sheet.clientApprovalEvidence,undefined);assert.equal(event.sessions[1].pax,300);
});
test("Stale counts and hall changes block application rather than overwrite",()=>{
 const p=clientGuestPlan(event,sheet,evidence,[1]);assert.throws(()=>clientGuestPlan(p.event,p.sheet,evidence,[1]),/GUEST_COUNTS_CHANGED/);
 const edited=structuredClone(event);edited.sessions[1].hall="C";assert.throws(()=>clientGuestPlan(edited,sheet,evidence,[1]),/GUEST_COUNTS_CHANGED/);
});
test("Rejects duplicate selections, unsubmitted requests, and locked sheets",()=>{
 for(const selection of [[],[0,0],[2]])assert.throws(()=>clientGuestPlan(event,sheet,evidence,selection),/INVALID_GUEST_SELECTION/);
 assert.throws(()=>clientGuestPlan(event,sheet,{...evidence,reviewed:false},[0]),/CLIENT_REVIEW_STALE/);
 assert.throws(()=>clientGuestPlan(event,{...sheet,proMenuApproval:{}},evidence,[0]),/CLIENT_REVIEW_STALE/);
});
