import test from "node:test";
import assert from "node:assert/strict";
import {validPin,pinEligible,pinEnabled,pinBinding,validatePinSession} from "../trusted-device-pin.mjs";
const env={AUTH_PIN_SECRET:"test-only-secret-not-for-production-0000"};
const planner={id:"u1",username:"planner",role:"Standard user",policyRole:"Planner",permissions:{planning:["view","edit"]},must_reset:0,finance:false};
test("PIN is a string of four digits, including leading zeros, without common patterns",()=>{
 assert.equal(validPin("0473"),true);
 for(const p of [473,"047","1234","0000","4321","1212"," 473","12345","abcd"])assert.equal(validPin(p),false);
});
test("only ordinary staff with scoped permissions can enrol",()=>{
 assert.equal(pinEligible(planner),true);
 for(const p of [{role:"Admin",policyRole:"Admin"},{policyRole:"GM"},{finance:true},{must_reset:1},{permissions:{accounts:["view"]}},{permissions:{menuMaster:["view"]}}])assert.equal(pinEligible({...planner,...p}),false);
 assert.equal(pinEnabled({}),false);
 assert.equal(pinEnabled(env),true);
});
test("permission and assignment changes change the trust binding",async()=>{
 assert.notEqual(await pinBinding(planner),await pinBinding({...planner,planner_contact_id:"other"}));
 assert.notEqual(await pinBinding(planner),await pinBinding({...planner,permissions:{planning:["view"]}}));
});
test("ordinary password sessions never query PIN tables; PIN markers are mandatory",async()=>{
 const fail={prepare(){throw Error("unexpected database access");}};
 const token="A".repeat(43);
 assert.equal(await validatePinSession(fail,planner,{},token),true);
 assert.equal(await validatePinSession(fail,planner,{},"pin_"+token),false);
 const empty={prepare(){return {bind(){return this;},async first(){return null;}};}};
 assert.equal(await validatePinSession(empty,planner,env,"pin_"+token),false);
});
