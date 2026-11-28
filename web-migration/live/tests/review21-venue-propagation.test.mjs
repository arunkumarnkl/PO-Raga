import test from "node:test";
import assert from "node:assert/strict";
import {changedVenueProfiles,refreshVenueBookingDefaults} from "../venue-profile-propagation.mjs";
const p={"id":"e","venueId":"v","date":"2026-12-01","sessions":[{"name":"Dinner","pax":100}],"hall":"Main","dispatch":"To prepare","bookings":{"CCG":{"status":"Not required","supplier":"","userSet":false},"Linen":{"status":"Not required","supplier":"","userSet":true}},"staffing":{"counts":{"Waiter":10}}};
const args={today:"2026-11-28",oldDefault:()=>"Not required",newDefault:()=>"To assign"};
test("venue change refreshes only previously untouched automatic booking defaults",()=>{
 const r=refreshVenueBookingDefaults(p,structuredClone(p),args);
 assert.equal(r.changes.length,1);assert.equal(r.event.bookings.CCG.status,"To assign");assert.equal(r.event.bookings.Linen.status,"Not required");assert.equal(p.bookings.CCG.status,"Not required");
});
test("historical, linked, issued and released events retain existing booking records",()=>{
 for(const [e,opts] of [[p,{locked:true}],[p,{linked:true}],[{...p,dispatch:"Printed"},{}],[{...p,cclg:{}},{}],[p,{today:"2026-12-02"}]])assert.equal(refreshVenueBookingDefaults(e,e,{...args,...opts}).changes.length,0);
});
test("object ordering does not count as a profile change",()=>{
 assert.deepEqual(changedVenueProfiles({v:{hire:"Full Hire",band:"Regular"}},{v:{band:"Regular",hire:"Full Hire"}}),[]);
});
