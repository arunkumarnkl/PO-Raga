import test from "node:test";
import assert from "node:assert/strict";
import {eventGroups,eventGroupFor,renderRagaHub} from "../public/raga-hub.mjs";

test("Event Sheet has five distinct navigation groups",()=>{
 assert.deepEqual(eventGroups.map(([key])=>key),["overview","details","menu","operations","finance"]);
 assert.equal(new Set(eventGroups.map(([key])=>key)).size,eventGroups.length);
 for(const key of ["menu","drinks","client","tasting","client-portal","personalisation"])assert.equal(eventGroupFor(key),"menu");
 for(const key of ["details","itinerary","setup","floor"])assert.equal(eventGroupFor(key),"details");
 assert.equal(eventGroupFor("finance"),"finance");
 assert.equal(eventGroupFor("hub-overview"),"overview");
 assert.equal(eventGroupFor("staffing"),"operations");
});

test("The daily Hub removes the obsolete shortcut panel",()=>{
 const calls=[],home={toggleAttribute:(...args)=>calls.push(args),querySelector:()=>({remove:()=>calls.push(["removed"])})};
 renderRagaHub(home,{role:"Admin"});renderRagaHub(home,null);renderRagaHub(null,null);
 assert.deepEqual(calls,[["data-raga-hub",true],["removed"],["data-raga-hub",false],["removed"]]);
});
