import test from "node:test";
import assert from "node:assert/strict";
import {sharedSoftCommercialScope,assertSharedSoftTransition} from "../drinks-shared-soft-scope.mjs";
const sessions=[{name:"Reception",pax:120},{name:"Dinner",pax:100}];
const selection={alcohol:null,soft:sessions.map(s=>({session:s.name,packageId:"soft-drinks-mixers",mixersRequired:true}))};
test("shared Reception/Dinner soft package charged once using maximum PAX",()=>{
 const scope=sharedSoftCommercialScope(selection,sessions);
 assert.equal(scope.slot,"shared");assert.equal(scope.type,"soft");assert.equal(scope.pax,120);assert.equal(scope.paxReview,true);
 assert.deepEqual(scope.sessions,sessions);
});
test("ordinary soft packages retain their existing per-session scope",()=>{
 assert.equal(sharedSoftCommercialScope({soft:[{session:"Dinner",packageId:"standard-soft"}]},sessions),null);
});
test("incomplete shared choices or disabled mixers fail closed",()=>{
 assert.throws(()=>sharedSoftCommercialScope({...selection,soft:selection.soft.slice(0,1)},sessions),/SHARED_SOFT_SCOPE_INCOMPLETE/);
 assert.throws(()=>sharedSoftCommercialScope({...selection,soft:selection.soft.map(s=>({...s,mixersRequired:false}))},sessions),/SHARED_SOFT_SCOPE_INCOMPLETE/);
 assert.throws(()=>sharedSoftCommercialScope({...selection,alcohol:{packageId:"gold"}},sessions),/SHARED_SOFT_ALCOHOL_SCOPE_CONFLICT/);
});
test("existing active split commercial scope cannot silently migrate to shared billing",()=>{
 const scope=sharedSoftCommercialScope(selection,sessions);
 for(const status of ["Confirmed","Provisional"])assert.throws(()=>assertSharedSoftTransition(scope,[{scope_type:"soft",scope_slot:"Dinner",status}]),/DRINKS_SHARED_SOFT_EXISTING_SCOPE_REVIEW_REQUIRED/);
 assert.doesNotThrow(()=>assertSharedSoftTransition(scope,[{scope_type:"soft",scope_slot:"Dinner",status:"Cancelled"}]));
});
