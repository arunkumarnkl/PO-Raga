import test from "node:test";
import assert from "node:assert/strict";
import {portalEventDetails,normalizePortalRequests} from "../client-portal-model.mjs";
test("Client portal projects only explicitly allowed event fields",()=>{
 const raw={eventInfo:{clientContactName:"Client",clientContactPhone:"0123",venueContactName:"Private venue contact",dayPhone:"internal"},brideName:"Bride",welcomeNote:"Welcome",staffingNotes:"private",financeNotes:"costs",supplierPlan:[{supplier:"secret"}],itinerary:[{activity:"Reception",start:"17:00",end:"18:30",hall:"A",team:"internal",notes:"secret"}],hallSetup:[{session:"Dinner",tables:30,layout:"Round",equipment:"private",notes:"secret"}]};
 const result=portalEventDetails(raw);
 assert.deepEqual(result.clientContact,{name:"Client",phone:"0123"});
 assert.equal(result.itinerary[0].start,"17:00");assert.equal(result.hallSetup[0].tables,30);
 assert.ok(!/private|secret|internal|costs/.test(JSON.stringify(result)));
});
test("Client portal requests require explicit share permission and reject unknown fields",()=>{
 assert.throws(()=>normalizePortalRequests({contactName:"New"},{}),/INVALID_PORTAL_REQUEST/);
 const model={portal:{}};
 assert.deepEqual(normalizePortalRequests({contactName:" New ",dietary:"Table 3: vegan"},model),{contactName:"New",dietary:"Table 3: vegan"});
 assert.equal(normalizePortalRequests({contactName:" "},model),null);
 for(const input of [{staffing:"x"},{finance:"x"},{contactName:4},{dietary:"x".repeat(401)}])assert.throws(()=>normalizePortalRequests(input,model),/INVALID_PORTAL_REQUEST/);
});
