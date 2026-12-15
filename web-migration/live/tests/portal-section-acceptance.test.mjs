import test from "node:test";
import assert from "node:assert/strict";
import {portalAcceptanceSections,normalizePortalAcceptance,projectPortalPermissions,revisedPortalInvitation} from "../client-portal-model.mjs";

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
