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
 const css=readFileSync(new URL("../public/operations-workspaces.css",import.meta.url),"utf8");
 assert.doesNotMatch(ui,/el\("style"/);
 assert.match(css,/#venue-profiles-workspace \.venue-inline-grid\{[^}]*max-height:70vh;overflow:auto/);
 assert.match(css,/#venue-profiles-workspace \.venue-inline-table th\{[^}]*position:sticky;top:0/);
 assert.match(ui,/archiveFilter\.onchange=render/);
});

test("Master Settings has no second venue editor; historical links lead to the Venue module",()=>{
 const plan=readFileSync(new URL("../public/planning.mjs",import.meta.url),"utf8");
 const admin=readFileSync(new URL("../public/admin-ui.mjs",import.meta.url),"utf8");
 const html=readFileSync(new URL("../public/index.html",import.meta.url),"utf8");
 const ui=readFileSync(new URL("../public/venue-profile-ui.mjs",import.meta.url),"utf8");
 assert.doesNotMatch(html,/data-directory-tab="venue"|<option value="venue">/);
 assert.doesNotMatch(admin,/function renderVenueContacts/);
 assert.match(plan,/Venue management has moved to the Venue module/);
 const app=readFileSync(new URL("../public/app.mjs",import.meta.url),"utf8");
 assert.match(app,/\["planning","admin"\]\.includes\(workspace\)&&query\.get\("section"\)==="venues"/);
 assert.doesNotMatch(admin,/if\(requested==="venues"\)/);
 const css=readFileSync(new URL("../public/operations-workspaces.css",import.meta.url),"utf8");
 assert.match(css,/#venue-profiles-workspace \.venue-inline-table td:first-child,[^{]*\{[^}]*position:sticky;left:0/);
 assert.match(ui,/function detailsPopup/);
 assert.match(ui,/function fieldPopup/);
 assert.match(ui,/function batchPopup/);
});
