import test from "node:test";
import assert from "node:assert/strict";
import {cleanKitchenStaffing,financeStaffingProjection} from "../review22-staffing.mjs";
import {can,defaults,normalizePermissions} from "../public/permissions.mjs";
const chef={id:"chef",role:"Chef",quantity:2,agencyId:"a",start:"18:00",finish:"01:00",breakMinutes:30};
test("kitchen rows reject operations and calculate overnight kitchen minutes",()=>{
 const rows=cleanKitchenStaffing({status:"confirmed",rows:[chef]},[{id:"a",roles:["Chef"]}]).rows;
 assert.equal(rows[0].plannedMinutes,780);
 assert.throws(()=>cleanKitchenStaffing({status:"confirmed",rows:[{...chef,role:"Floor waiter"}]},[{id:"a",roles:["Chef"]}]));
 assert.throws(()=>cleanKitchenStaffing({status:"confirmed",rows:[chef]},[]));
});
test("finance does not combine legacy kitchen counts with new kitchen plan",()=>{
 const p=financeStaffingProjection({staffing:{counts:{Chef:2,"Floor waiter":10,"Kitchen Porter":1},chefAssignments:[{count:2}]},specialShifts:[{role:"Kitchen Porter",count:1}]},{rows:[chef]});
 assert.deepEqual(p.operations.staffing.counts,{"Floor waiter":10});assert.equal(p.operations.specialShifts.length,0);assert.equal(p.legacyReviewRequired,true);
});
test("new capabilities are role-scoped and legacy saved matrices do not gain access",()=>{
 assert.equal(can({role:"Bartenders",policyRole:"Kitchen",permissions:defaults("Kitchen")},"kitchenStaffing","edit"),true);
 assert.equal(can({role:"Standard user",policyRole:"Standard user",permissions:{...defaults("Standard user"),kitchenStaffing:["view","edit"]}},"kitchenStaffing","edit"),false);
 assert.equal(can({role:"Bartenders",policyRole:"Finance",permissions:defaults("Finance")},"financeStaffing"),true);
 const old=defaults("Kitchen");delete old.kitchenStaffing;assert.equal(can({role:"Bartenders",policyRole:"Kitchen",permissions:normalizePermissions(old,"Kitchen")},"kitchenStaffing"),false);
});

test("role-specific agency selection rejects floor-only agencies",()=>{
 assert.throws(()=>cleanKitchenStaffing({status:"confirmed",rows:[chef]},[{id:"a",roles:["Floor waiter"]}]));
 assert.throws(()=>cleanKitchenStaffing({status:"draft",rows:[{...chef,start:"invalid",finish:""}]},[{id:"a",roles:["Chef"]}]));
});
