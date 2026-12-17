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

import {readFileSync} from "node:fs";
test("dedicated Venue Profiles offers revision-checked archive/restore only with the existing archive permission",()=>{
 const ui=readFileSync(new URL("../public/venue-profile-ui.mjs",import.meta.url),"utf8");
 const api=readFileSync(new URL("../weekly-planning.mjs",import.meta.url),"utf8");
 assert.match(api,/canArchive:admin&&can\(session,"planning","edit"\)/);
 assert.match(ui,/if\(busy\|\|draft\|\|!active\(\)\|\|!data\?\.canArchive\)return/);
 assert.match(ui,/call\("\/api\/planning\/venue-archive","POST",\{venueId:venue.id,archive,revision:data.revision\}\)/);
 assert.match(ui,/VENUE_HAS_CURRENT_OR_FUTURE_EVENTS/);
 assert.match(ui,/max-height:70vh;overflow:auto/);
 assert.match(ui,/position:sticky;top:0/);
 assert.match(ui,/archiveFilter\.onchange=render/);
});

test("Master Settings no longer renders a second venue grid or legacy deletion UI",()=>{
 const plan=readFileSync(new URL("../public/planning.mjs",import.meta.url),"utf8");
 const admin=readFileSync(new URL("../public/admin-ui.mjs",import.meta.url),"utf8");
 const view=plan.slice(plan.indexOf("function venueView()"),plan.indexOf("function changeVenue("));
 assert.doesNotMatch(view,/<table\b/);
 assert.match(view,/Open Venue Profiles/);
 assert.match(view,/Hall details/);
 assert.match(view,/Facility quantities/);
 assert.match(view,/Batch edit a column/);
 assert.match(plan,/function settingsVenues\(\)\{return state.venues.filter\(v=>!v.archived&&\(!v.temporary\|\|v.registered===true\)\)/);
 const contact=admin.slice(admin.indexOf("function renderVenueContacts("),admin.indexOf("function renderDirectory("));
 assert.doesNotMatch(contact,/<table\b|createElement\("table"\)|showEditForm|operation:"delete"/);
 assert.match(contact,/expectedRevision:m.revision/);
 assert.match(admin,/if\(m.dataset==="venue"\)return renderVenueContacts\(container\)/);
});
