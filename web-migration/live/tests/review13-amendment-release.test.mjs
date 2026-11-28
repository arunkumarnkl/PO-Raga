import test from "node:test";
import assert from "node:assert/strict";
import {releaseCandidate} from "../event-amendment-release.mjs";
const event={"id":"e","sessions":[{"name":"Dinner","pax":100}],"calc":{"dinnerStart":"19:00"},"staffing":{"status":"Confirmed"}},base={"revision":8,"status":"Final","planner_approved_at":1,"client_approved_at":2,"payload":"{\"itinerary\":[{\"activity\":\"Dinner\",\"start\":\"19:00\",\"end\":\"21:00\",\"session\":\"Dinner\"}],\"runSheet\":\"Original\",\"menus\":[{\"course\":\"Starter\"}],\"proMenuApproval\":{\"test\":\"preserve\"}}"},draft={"base_revision":8,"revision":2,"reason":"Clarified wording","patch":"{\"itinerary\":[{\"activity\":\"Dinner\",\"start\":\"19:00\",\"end\":\"21:00\",\"session\":\"Dinner\"}],\"runSheet\":\"Clarified instructions\"}"},history={"sheet_payload":"{\"itinerary\":[{\"activity\":\"Dinner\",\"start\":\"19:00\",\"end\":\"21:00\",\"session\":\"Dinner\"}],\"runSheet\":\"Original\",\"menus\":[{\"course\":\"Starter\"}],\"proMenuApproval\":{\"test\":\"preserve\"}}","planning_event_payload":"{\"id\":\"e\",\"sessions\":[{\"name\":\"Dinner\",\"pax\":100}],\"calc\":{\"dinnerStart\":\"19:00\"},\"staffing\":{\"status\":\"Confirmed\"}}"},receipts=[{"id":"amendment-approval:e:8:2:planner","action":"planner-confirmed","recorded_at":4,"payload":"{\"baseRevision\":8,\"revision\":2,\"reason\":\"Clarified wording\",\"patch\":{\"itinerary\":[{\"activity\":\"Dinner\",\"start\":\"19:00\",\"end\":\"21:00\",\"session\":\"Dinner\"}],\"runSheet\":\"Clarified instructions\"},\"evidence\":\"\"}"},{"id":"amendment-approval:e:8:2:client","action":"client-confirmed","recorded_at":4,"payload":"{\"baseRevision\":8,\"revision\":2,\"reason\":\"Clarified wording\",\"patch\":{\"itinerary\":[{\"activity\":\"Dinner\",\"start\":\"19:00\",\"end\":\"21:00\",\"session\":\"Dinner\"}],\"runSheet\":\"Clarified instructions\"},\"evidence\":\"Signed acceptance\"}"}];
test("notes-only release preserves structured timings and pinned menu",()=>{
 const r=releaseCandidate(base,draft,history,event,receipts);
 assert.equal(r.ok,true);assert.equal(r.revision,9);assert.equal(r.payload.runSheet,"Clarified instructions");
 assert.deepEqual(r.payload.itinerary,JSON.parse(base.payload).itinerary);
 assert.deepEqual(r.payload.proMenuApproval,JSON.parse(base.payload).proMenuApproval);
 assert.equal(JSON.parse(base.payload).runSheet,"Original");
});
test("release requires both exact receipts and unchanged operational dependencies",()=>{
 assert.equal(releaseCandidate(base,draft,history,event,receipts.slice(0,1)).reason,"BOTH_APPROVALS_REQUIRED");
 assert.equal(releaseCandidate(base,{...draft,revision:3},history,event,receipts).reason,"BOTH_APPROVALS_REQUIRED");
 assert.equal(releaseCandidate(base,draft,null,event,receipts).reason,"APPROVED_SNAPSHOT_UNAVAILABLE");
 assert.equal(releaseCandidate(base,draft,history,{...event,calc:{dinnerStart:"20:00"}},receipts).reason,"PLANNING_DEPENDENCIES_CHANGED");
 const patch=JSON.parse(draft.patch);patch.itinerary[0].start="20:00";
 assert.equal(releaseCandidate(base,{...draft,patch:JSON.stringify(patch)},history,event,receipts).reason,"STRUCTURED_TIMINGS_REQUIRE_SYNCHRONISATION");
});
