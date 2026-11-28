import test from "node:test";
import assert from "node:assert/strict";
import {archiveEventMeta,archiveMetadata,readEventRelease,listEventReleases} from "../event-release-history.mjs";
import {readFileSync} from "node:fs";
test("archive projection prefers captured event details and excludes private Planning fields",()=>{
 const e={"id":"e","no":"20","title":"Old","date":"2026-11-28","venueId":"venue-old","sessions":[{"name":"Dinner","pax":200}],"privateCost":999,"staffing":{"counts":{"waiter":10}}};
 const r=archiveEventMeta("e",e,{eventInfo:{title:"Approved title",venueName:"Approved venue",sessions:[{name:"Lunch",pax:120}]}});
 assert.equal(r.title,"Approved title");assert.equal(r.venue,"Approved venue");assert.equal(r.sessions[0].pax,120);
 assert.equal(r.privateCost,undefined);assert.equal(r.staffing,undefined);
 assert.equal(archiveEventMeta("another",e,{}).title,"");assert.equal(archiveEventMeta("e",e,{}).venue,"venue-old");
 assert.equal(archiveMetadata({sheet_revision:3,provenance:"legacy-capture",has_planning:0}).hasPlanningSnapshot,false);
});
test("archive read is event and revision scoped; missing Planning not replaced by live data",async()=>{
 const record={sheet_revision:4,provenance:"legacy-capture",captured_at:123,planner_approved_at:1,client_approved_at:2,sheet_payload:'{"eventInfo":{"title":"Prior"}}',planning_event_payload:null};
 const db={prepare(sql){assert.match(sql,/ops_event_release_history/);return {bind(...args){assert.equal(args[0],"e");return {first:async()=>{assert.equal(args[1],4);return record},all:async()=>({results:[record]})}}}}};
 const r=await readEventRelease(db,"e",4);assert.equal(r.sheet.archive.provenance,"legacy-capture");assert.equal(r.event.title,"Prior");assert.equal(r.sheet.menuReview,null);assert.equal(r.sheet.archive.hasPlanningSnapshot,false);
 assert.equal((await listEventReleases(db,"e")).releases[0].revision,4);
});
test("history is read only and ownership scoped; archive print marked non-current",()=>{
 const ops=readFileSync(new URL("../ops-core.mjs",import.meta.url),"utf8");
 const route=ops.slice(ops.indexOf("const releaseHistoryPath="),ops.indexOf("const timingPath="));
 assert.match(route,/method!=="GET"/);assert.match(route,/canPlannerEdit\(session,access,found.event\)/);
 const ui=readFileSync(new URL("../public/event-seating-ui.mjs",import.meta.url),"utf8");
 assert.match(ui,/ARCHIVED REVISION — NOT A CURRENT SERVICE ISSUE/);
});
