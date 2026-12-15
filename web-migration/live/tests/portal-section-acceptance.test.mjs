import test from "node:test";
import assert from "node:assert/strict";
import {portalAcceptanceSections,normalizePortalAcceptance,projectPortalPermissions,revisedPortalInvitation,portalSectionProgress} from "../client-portal-model.mjs";

const model=()=>projectPortalPermissions({event:{sessions:[]},portal:{clientContact:{name:"Example"},itinerary:[],hallSetup:[]},menu:[],drinks:{},iceCharge:{grossPence:100}}, {food:"hidden",drinks:"hidden",extras:"hidden",contact:"hidden"});
test("Portal acceptance requires all released sections, never hidden sections",()=>{
 const m=model(),keys=portalAcceptanceSections(m).map(s=>s.key);
 assert.deepEqual(keys,["eventDetails","guests","itinerary","hallSetup"]);
 assert.deepEqual(normalizePortalAcceptance([...keys].reverse(),m),keys);
 assert.throws(()=>normalizePortalAcceptance(keys.slice(1),m),/CLIENT_SECTION_REVIEW_REQUIRED/);
 assert.throws(()=>normalizePortalAcceptance([...keys,"food"],m),/CLIENT_SECTION_REVIEW_REQUIRED/);
 assert.throws(()=>normalizePortalAcceptance([...keys.slice(1),keys[1]],m),/CLIENT_SECTION_REVIEW_REQUIRED/);
 assert.throws(()=>normalizePortalAcceptance(undefined,m),/CLIENT_SECTION_REVIEW_REQUIRED/);
});
test("Narrow menu review is not a full portal section acceptance",()=>{
 assert.deepEqual(portalAcceptanceSections({menu:[]}),[]);
 assert.throws(()=>normalizePortalAcceptance([],{menu:[]}),/CLIENT_SECTION_REVIEW_REQUIRED/);
});
test("Displayed drinks and ice charges are included in full portal section evidence",()=>{
 const m=projectPortalPermissions({event:{sessions:[]},portal:{},menu:[],drinks:{},iceCharge:{grossPence:100}}, {});
 const keys=portalAcceptanceSections(m).map(s=>s.key);
 assert.ok(keys.includes("drinks"));
 assert.ok(keys.includes("extras"));
 assert.throws(()=>normalizePortalAcceptance(keys.filter(k=>k!=="extras"),m),/CLIENT_SECTION_REVIEW_REQUIRED/);
});

const now=Date.parse("2026-12-15T12:00:00Z"),oldExpiry="2026-12-19T12:00:00Z",later="2026-12-22T12:00:00Z";
const previous={sharePortal:true,sheetRevision:2,menuRevision:3,accessCodeHash:"a".repeat(64),clientDraft:{revision:1},clientLogoRefs:["old"]};
const revised={sharePortal:true,sheetRevision:3,menuRevision:4,sectionReviewRequired:true};
test("Revised portal keeps existing access code digest and never extends expiry or copies stale drafts",()=>{
 const result=revisedPortalInvitation(previous,revised,oldExpiry,later,now);
 assert.deepEqual(result.label,{...revised,accessCodeHash:previous.accessCodeHash});
 assert.equal(result.expiresAt,"2026-12-19T12:00:00.000Z");
 assert.equal(previous.clientDraft.revision,1);
 assert.equal(previous.clientLogoRefs[0],"old");
});
test("Revised portal rejects unchanged, regressed, expired and non-portal releases",()=>{
 assert.throws(()=>revisedPortalInvitation(previous,{...revised,sheetRevision:2,menuRevision:3},oldExpiry,later,now),/PORTAL_REVISION_UNCHANGED/);
 assert.throws(()=>revisedPortalInvitation(previous,{...revised,sheetRevision:1},oldExpiry,later,now),/CLIENT_REVIEW_STALE/);
 assert.throws(()=>revisedPortalInvitation(previous,revised,"2026-12-14T00:00:00Z",later,now),/CLIENT_REVIEW_STALE/);
 assert.throws(()=>revisedPortalInvitation({...previous,revisionReview:true},revised,oldExpiry,later,now),/INVALID_PORTAL_REPUBLISH/);
});

test("Partial section progress can be saved, restored and revised without final acceptance",()=>{
 const m=model(),first=portalSectionProgress(["guests"],m,null,0,"2026-12-15T12:00:00Z");
 assert.deepEqual(first,{revision:1,sections:["guests"],savedAt:"2026-12-15T12:00:00Z"});
 const second=portalSectionProgress(["itinerary","eventDetails"],m,first,1,"2026-12-15T12:01:00Z");
 assert.deepEqual(second.sections,["eventDetails","itinerary"]);
 assert.equal(second.revision,2);
 assert.deepEqual(first.sections,["guests"]);
 assert.throws(()=>normalizePortalAcceptance(second.sections,m),/CLIENT_SECTION_REVIEW_REQUIRED/);
 assert.deepEqual(portalSectionProgress([],m,second,2).sections,[]);
});
test("Partial review rejects stale versions, duplicates and sections hidden by the release",()=>{
 const m=model(),first=portalSectionProgress(["guests"],m,null,0);
 assert.throws(()=>portalSectionProgress(["guests"],m,first,0),/CLIENT_SECTION_REVIEW_CONFLICT/);
 assert.throws(()=>portalSectionProgress(["food"],m,first,1),/CLIENT_SECTION_REVIEW_REQUIRED/);
 assert.throws(()=>portalSectionProgress(["guests","guests"],m,first,1),/CLIENT_SECTION_REVIEW_REQUIRED/);
});
test("Same-link republish resets preliminary section progress",()=>{
 const result=revisedPortalInvitation({...previous,sectionProgress:{revision:1,sections:["food"]}},revised,oldExpiry,later,now);
 assert.equal(result.label.sectionProgress,undefined);
});

test("Planner online acceptance verification rejects missing or out-of-scope receipts",async()=>{
 const {verifyPortalAcceptance}=await import("../menu-client-review.mjs");
 await assert.rejects(()=>verifyPortalAcceptance(null,"event-a","invalid",1,1,{}),/CLIENT_PORTAL_ACCEPTANCE_STALE/);
 let bind;
 const db={prepare:sql=>({bind:(...args)=>{bind=args;assert.match(sql,/d.status='submitted'/);assert.match(sql,/l.revoked_at IS NULL/);return {first:async()=>null};}})};
 await assert.rejects(()=>verifyPortalAcceptance(db,"event-a","unified-client-review:old",1,1,{}),/CLIENT_PORTAL_ACCEPTANCE_STALE/);
 assert.deepEqual(bind,["unified-client-review:old","unified-draft:event-a"]);
});
