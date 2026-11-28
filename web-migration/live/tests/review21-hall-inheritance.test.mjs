import test from "node:test";
import assert from "node:assert/strict";
import "../public/planning-engine.mjs";
import "../public/planning-method.mjs";
const E=globalThis.WeeklyPlanning,M=globalThis.WeeklyMethod;
const v={"hire":"Full Hire","band":"Regular","facilities":{"CCLG":{"status":"Provided"},"Linen":{"status":"Provided"},"Ice":{"status":"Limited"}},"hallProfiles":[{"name":"Main Hall","hire":"Dry Hire","band":"Premium","facilities":{"Ice":{"status":"Not provided"}}},{"name":"Foyer","facilities":{"Linen":{"status":"Unknown"}}}]};
test("hall profile inherits unspecified values and applies explicit overrides",()=>{
 const main=E.hallVenue(v," main  HALL ");
 assert.equal(main.hire,"Dry Hire");assert.equal(main.band,"Premium");assert.equal(main.facilities.Ice.status,"Not provided");
 assert.equal(E.facilityProfile(main,["Linen","Ice"]).facilities[0].status,"Not provided");
 assert.equal(E.hallVenue(v,"Foyer").facilities.Linen.status,"Unknown");
 assert.equal(E.hallVenue(v,"Unknown"),v);assert.equal(v.hire,"Full Hire");
});
test("booking requirements account for every occupied hall",()=>{
 const s={venues:[{id:"v",...v}],fields:["CCLG","Linen","Ice"]};
 const e={venueId:"v",hall:"Foyer",sessions:[{name:"Dinner",pax:120,hall:"Main Hall"},{name:"Reception",pax:100,hall:"Foyer"}]};
 assert.equal(M.bookingDefault(s,e,"CCG"),"To assign");
 assert.equal(M.bookingDefault(s,e,"Linen"),"To assign");
 assert.equal(M.bookingDefault(s,e,"Ice"),"To assign");
});
