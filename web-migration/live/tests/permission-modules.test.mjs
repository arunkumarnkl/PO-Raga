import test from "node:test";
import assert from "node:assert/strict";
import {FEATURES,defaults,normalizePermissions,can} from "../public/permissions.mjs";
import {permissionModuleRows} from "../public/permission-modules.mjs";
test("all 17 groups show every existing capability exactly once",()=>{
 const groups=permissionModuleRows(FEATURES);assert.equal(groups.length,17);
 const keys=groups.flatMap(m=>m.entries.map(([k])=>k));
 assert.deepEqual(keys.sort(),Object.keys(FEATURES).sort());
 assert.equal(new Set(keys).size,keys.length);
 assert.throws(()=>permissionModuleRows({...FEATURES,newCapability:{}}));
});
test("grouping leaves restrictions unchanged",()=>{
 const planner={role:"Standard user",policyRole:"Planner",permissions:defaults("Planner")};
 assert.equal(can(planner,"orders"),false);
 const kitchen={role:"Bartenders",policyRole:"Kitchen",permissions:defaults("Kitchen")};
 assert.equal(can(kitchen,"kitchenPacking","edit"),true);
 assert.equal(can(kitchen,"orders"),false);
 assert.throws(()=>normalizePermissions({...defaults("Planner"),prices:["view"]},"Planner"));
});

test("Venue permission is independently configurable for Planners",()=>{
 for(const role of ["Planner","Standard user","Admin"]){
  const profile={role:role==="Admin"?"Admin":"Standard user",policyRole:role,permissions:defaults(role)};
  for(const action of ["view","add","edit"])assert.equal(can(profile,"venueProfiles",action),true);
  assert.equal(can(profile,"venueProfiles","delete"),false);
 }
 const p={role:"Standard user",policyRole:"Planner",permissions:{...defaults("Planner"),venueProfiles:["view"]}};
 assert.equal(can(p,"venueProfiles","edit"),false);assert.equal(can(p,"vendors"),false);
});
