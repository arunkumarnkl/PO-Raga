import test from "node:test";
import assert from "node:assert/strict";
import {portalAcceptanceSections,normalizePortalAcceptance,projectPortalPermissions} from "../client-portal-model.mjs";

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
