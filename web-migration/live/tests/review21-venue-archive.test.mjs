import test from "node:test";
import assert from "node:assert/strict";
import {archiveVenueChange,venueAssignmentAllowed,venueArchived} from "../venue-registration.mjs";
test("archive preserves historical events and profiles; future bookings block archive",()=>{
 const data={"events":[{"venueId":"1","date":"2026-11-27"},{"venueId":"2","date":"2026-11-28"}],"venueProfiles":{"1":{"hire":"Full Hire"}}},today="2026-11-28";
 const r=archiveVenueChange(data,{id:"1"},true,today);
 assert.equal(r.ok,true);assert.equal(r.data.events,data.events);assert.equal(r.data.venueProfiles,data.venueProfiles);
 assert.equal(venueArchived(data,"1"),false);assert.equal(venueArchived(r.data,"1"),true);
 assert.equal(archiveVenueChange(data,{id:"2"},true,today).error,"VENUE_HAS_CURRENT_OR_FUTURE_EVENTS");
 assert.equal(venueAssignmentAllowed(r.data,"1",null,today),false);
 assert.equal(venueAssignmentAllowed(r.data,"1",data.events[0],"2026-11-27"),true);
 assert.equal(venueAssignmentAllowed(r.data,"1",data.events[0],today),false);
 assert.equal(venueArchived(archiveVenueChange(r.data,{id:"1"},false,today).data,"1"),false);
 assert.equal(archiveVenueChange(data,{id:"x",temporary:true},true,today).ok,false);
});
