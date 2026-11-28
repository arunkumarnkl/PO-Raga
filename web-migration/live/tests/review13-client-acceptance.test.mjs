import test from "node:test";
import assert from "node:assert/strict";
import {validateClientAcceptance} from "../event-client-acceptance.mjs";
const args={"approved":true,"previous":{"revision":1},"revised":false,"evidence":"Email acceptance 28 Nov 2026","canEdit":true};
test("assigned planner or OPM can evidence acceptance of the exact saved material revision",()=>{
 assert.equal(validateClientAcceptance(args),null);
 assert.equal(validateClientAcceptance({...args,canEdit:false}).status,403);
});
test("client evidence must be nonempty and current material must already be saved",()=>{
 for(const evidence of [" ","x".repeat(501),"email\nreference",null])assert.equal(validateClientAcceptance({...args,evidence}).error,"CLIENT_APPROVAL_EVIDENCE_REQUIRED");
 assert.equal(validateClientAcceptance({...args,previous:null}).status,409);
 assert.equal(validateClientAcceptance({...args,revised:true}).status,409);
 assert.equal(validateClientAcceptance({...args,approved:false,evidence:""}),null);
});
