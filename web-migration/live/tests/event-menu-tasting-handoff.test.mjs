import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=path=>readFileSync(new URL(path,import.meta.url),"utf8");

test("Planning menu button stays inside the authenticated Event Sheet for the selected event",()=>{
 const planning=read("../public/planning.mjs");
 assert.match(planning,/url\.searchParams\.set\("workspace","event-sheet"\)/);
 assert.match(planning,/url\.searchParams\.set\("planningEvent",e\.id\)/);
 assert.match(planning,/button\("Pro Menu Studio","menu-studio",e\.id\)/);
 assert.match(planning,/new URL\("\/",window\.location\.origin\)/);
 assert.match(planning,/url\.searchParams\.set\("section","menu"\)/);
 const app=read("../public/app.mjs");
 assert.match(app,/await operations\.open\("event",planningEvent\|\|""\)/);
 assert.match(app,/query\.get\("section"\)==="menu"&&planningEvent/);
 assert.match(app,/data-ops-pro-tab="menu"/);
 assert.doesNotMatch(planning,/window\.open\(menuStudioOrigin/);
});

test("Event Sheet starts with Planning meal sessions and Bride/Groom names, then edits course dropdowns",()=>{
 const ui=read("../public/operations-workspaces.mjs");
 assert.match(ui,/e\.sessions\|\|\[\]\)\.map\(s=>\(\{session:s\.name/);
 assert.match(ui,/d\.brideName\?\?e\.brideName/);
 assert.match(ui,/d\.groomName\?\?e\.groomName/);
 assert.match(ui,/select name="course"/);
 assert.match(ui,/select name="servingType"/);
 assert.match(ui,/data-ops-action="add-dish"/);
 assert.match(ui,/name="welcomeNote"/);
 assert.doesNotMatch(ui,/Advanced print wording \(optional\)/);
 assert.match(ui,/<input type="hidden" name="printWording"/);
});

test("Menu master and explicitly linked approved menu endpoints enforce Planning event access",()=>{
 const api=read("../ops-core.mjs");
 assert.match(api,/path==="\/api\/ops\/menu\/dishes"/);
 assert.match(api,/path==="\/api\/ops\/menu\/linked"/);
 assert.match(api,/eventContext\(db,session,access,eventId,false\)/);
 assert.match(api,/!canPlannerEdit\(session,access,found\.event\)/);
 assert.match(api,/WHERE planning_event_id=\? AND status='approved'/);
 assert.match(api,/Legacy client-link choices are not synchronized/);
 assert.match(api,/if\(x\.clientApproved===true/);
});

test("Event Sheet stores food tasting follow-up and client selection as revision-scoped fields",()=>{
 const ui=read("../public/operations-workspaces.mjs");
 const api=read("../ops-core.mjs");
 assert.match(ui,/Tasting outcome &amp; menu selections/);
 assert.doesNotMatch(ui,/name="tasting(Date|Time|Status|ClientNotes)"|import-tasting/);
 assert.match(ui,/data-live-tasting/);
 assert.match(ui,/op:'eventSummary'/);
 assert.match(ui,/op:'outcome'/);
 assert.match(ui,/name="tastingFollowupDate"/);
 assert.match(ui,/name="tastingFinalisedDate"/);
 assert.match(ui,/name="clientMenuReference"/);
 assert.match(ui,/sourceId:state\.sheet\?\.sheet\?\.data\?\.clientMenu\?\.sourceId/);
 assert.match(api,/UNSUPPORTED_EVENT_SHEET_FIELDS/);
 assert.match(api,/INVALID_TASTING_DETAILS/);
 assert.match(api,/INVALID_CLIENT_MENU_REFERENCE/);
});

test("Readable contrast and shared staffing directory do not imply a live data migration",()=>{
 const css=read("../public/operations-workspaces.css"),plan=read("../public/planning.css");
 const planning=read("../public/planning.mjs");
 assert.match(css,/ops-work-source/);
 assert.match(css,/color:var\(--ui-muted/);
 assert.match(plan,/topbar \.sub/);
 const directory=read("../public/staff-profile-ui.mjs");
 assert.match(planning,/m\.mountStaffProfiles\(/);
 assert.match(directory,/const endpoint="\/api\/planning\/staff-profiles"/);
 assert.match(directory,/await call\(endpoint\)/);
 assert.match(directory,/Existing profiles retain their IDs and legacy baseline rates/);
});
