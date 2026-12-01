import test from "node:test";
import assert from "node:assert/strict";
import {clientProfileChanges,applyClientProfileChanges} from "../client-profile-apply.mjs";
const raw={eventInfo:{clientContactName:"Old name",clientContactPhone:"0123",sessions:[{name:"Dinner",pax:250}]},brideName:"Old bride",staffingNotes:"Retain",menus:[{session:"Dinner"}],clientApprovalEvidence:"Earlier evidence"};
const receipt={decision:"changes",reviewed:true,proposals:{portal:{contactName:"New name",contactPhone:"0456",itinerary:"Change start"},selection:{preferences:{bride:"New bride",welcome:"Welcome",dietaryNotes:"Review"}}}};
const permissions={contact:"edit",personalisation:"edit"};
test("Only selected structured client profile fields are applied; operational records preserved",()=>{
 const r=applyClientProfileChanges(raw,receipt,permissions,["contactName","bride"]);
 assert.equal(r.data.eventInfo.clientContactName,"New name");
 assert.equal(r.data.eventInfo.clientContactPhone,"0123");
 assert.equal(r.data.brideName,"New bride");
 assert.deepEqual(r.data.eventInfo.sessions,raw.eventInfo.sessions);
 assert.deepEqual(r.data.menus,raw.menus);
 assert.equal(r.data.staffingNotes,"Retain");
 assert.equal(r.data.clientApprovalEvidence,undefined);
 assert.equal(raw.eventInfo.clientContactName,"Old name");
});
test("Locked sheet, unreviewed receipt and restricted permissions cannot produce applicable changes",()=>{
 assert.deepEqual(clientProfileChanges({...raw,proMenuApproval:{}},receipt,permissions),[]);
 assert.deepEqual(clientProfileChanges(raw,{...receipt,reviewed:false},permissions),[]);
 assert.deepEqual(clientProfileChanges(raw,receipt,{contact:"view",personalisation:"hidden"}),[]);
});
test("Unsupported or duplicate fields cannot be applied",()=>{
 for(const selected of [["itinerary"],["contactName","contactName"],[],["dietaryNotes"]])assert.throws(()=>applyClientProfileChanges(raw,receipt,permissions,selected),/INVALID_CLIENT_PROFILE_SELECTION/);
});
