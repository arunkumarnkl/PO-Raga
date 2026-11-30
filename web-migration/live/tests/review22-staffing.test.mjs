import test from "node:test";
import assert from "node:assert/strict";
import {cleanKitchenStaffing,financeStaffingProjection,chefShiftCost} from "../review22-staffing.mjs";
import {can,defaults,normalizePermissions} from "../public/permissions.mjs";
const chef={id:"chef",role:"Chef",quantity:2,agencyId:"a",shift:"Double",start:"18:00",finish:"01:00",breakMinutes:30};
test("Chef has fixed shift pay and only Kitchen Porter calculates overnight hours",()=>{
 const rows=cleanKitchenStaffing({status:"confirmed",rows:[chef]},[{id:"a",roles:["Chef"]}]).rows;
 assert.equal(rows[0].plannedMinutes,null);assert.equal(rows[0].shift,"Double");
 assert.equal(cleanKitchenStaffing({status:"confirmed",rows:[{...chef,role:"Kitchen Porter"}]},[{id:"a",roles:["Kitchen Porter"]}]).rows[0].plannedMinutes,780);
 assert.throws(()=>cleanKitchenStaffing({status:"confirmed",rows:[{...chef,shift:""}]},[{id:"a",roles:["Chef"]}]));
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

test("Chef shift pay uses configured rates independently of duration",()=>{
 const teams=[{id:"a",chefSingleShiftRate:120,chefDoubleShiftRate:210,hourlyRate:99}];
 assert.equal(chefShiftCost(chef,teams).totalPence,42000);
 assert.equal(chefShiftCost({...chef,shift:"Single",start:"10:00",finish:"11:00"},teams).totalPence,24000);
 assert.equal(chefShiftCost(chef,[{id:"a",hourlyRate:99}]).totalPence,null);
 assert.equal(chefShiftCost({...chef,shift:""},teams).plannedMinutes,null);
 assert.equal(chefShiftCost({...chef,agencyId:"",name:"Sample Chef"},[],[{role:"Chef",name:"Sample Chef",doubleShiftRate:200}]).totalPence,40000);
});
