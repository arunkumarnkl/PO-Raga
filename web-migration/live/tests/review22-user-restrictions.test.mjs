import test from "node:test";
import assert from "node:assert/strict";
import {defaults,can} from "../public/permissions.mjs";
import {validateUserRestrictions,restrictUserPermissions,applyUserRestriction} from "../review22-user-restrictions.mjs";
test("individual restriction cannot grant capabilities or orphan dependencies",()=>{
 const base=defaults("Standard user"),p=restrictUserPermissions(base,{orders:["view"],planning:["edit"]});
 assert.deepEqual(p.orders,[]);assert.deepEqual(p.word,[]);assert.deepEqual(p.batchAssignOverwrite,[]);
 assert.equal(can({role:"Standard user",permissions:p},"orders"),false);
 assert.throws(()=>validateUserRestrictions({accounts:["view"]}));
 assert.throws(()=>validateUserRestrictions({orders:["approve"]}));
});
test("role mismatch fails closed; no existing override keeps original policy",async()=>{
 const session={id:"u",role:"Standard user",policyRole:"Planner",permissions:defaults("Planner")};
 const mock=row=>({prepare:()=>({bind:()=>({first:async()=>row})})});
 assert.equal(await applyUserRestriction(mock(null),session),session);
 await applyUserRestriction(mock({policy_role:"Standard user",permissions_json:"{}"}),session);
 assert.equal(can(session,"planning"),false);
});

test("unexpected restriction storage errors propagate rather than granting access",async()=>{
 const db={prepare:()=>({bind:()=>({first:async()=>{throw Error("storage unavailable");}})})};
 await assert.rejects(()=>applyUserRestriction(db,{id:"u",role:"Standard user",policyRole:"Planner",permissions:defaults("Planner")}),/storage unavailable/);
});
