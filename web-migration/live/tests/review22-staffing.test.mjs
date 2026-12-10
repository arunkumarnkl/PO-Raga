import test from "node:test";
import assert from "node:assert/strict";
import {cleanKitchenStaffing,financeStaffingProjection,chefShiftCost,chefProfiles,kitchenAgencyOptions,preserveLegacyKitchenStaffing,cleanPlannerPay,plannerShiftPay} from "../review22-staffing.mjs";
import {can,defaults,normalizePermissions} from "../public/permissions.mjs";
const profiles=[{id:"c1",role:"Chef",name:"Sample Chef",singleShiftRate:120,doubleShiftRate:210},{id:"c2",role:"Chef",name:"Another Chef",singleShiftRate:150,doubleShiftRate:240},{id:"bad",role:"Chef",name:"Agency Chef",agencyId:"a"}];
const teams=[{id:"a",roles:["Chef","Kitchen Porter"],chefSingleShiftRate:999,chefDoubleShiftRate:999},{id:"floor",roles:["Floor waiter"]}];
const chef={id:"row",role:"Chef",quantity:1,chefId:"c1",agencyId:"",shift:"Double"};
const porter={id:"p",role:"Kitchen Porter",quantity:1,agencyId:"a",shift:"Single",payBasis:"shift"};
const clean=rows=>cleanKitchenStaffing({status:"confirmed",rows},teams,profiles).rows;
test("Chef and Kitchen Porter both use fixed shifts",()=>{
 assert.equal(clean([chef])[0].plannedMinutes,null);assert.equal(clean([chef])[0].name,"Sample Chef");assert.equal(clean([porter])[0].plannedMinutes,null);assert.equal(clean([porter])[0].payBasis,"shift");assert.equal(clean([{...porter,quantity:2}])[0].quantity,2);
 assert.throws(()=>clean([{...chef,shift:""}]));assert.throws(()=>clean([{...chef,role:"Floor waiter"}]));assert.throws(()=>clean([{...porter,agencyId:"floor"}]));
});
test("only independent named profiles can be assigned once per event",()=>{
 assert.deepEqual(chefProfiles(profiles).map(p=>p.id),["c1","c2"]);
 assert.deepEqual(kitchenAgencyOptions(teams),[{id:"a",name:undefined,roles:["Kitchen Porter"]}]);
 for(const r of [{...chef,agencyId:"a"},{...chef,quantity:2},{...chef,chefId:"bad"},{...chef,chefId:"missing"},{...chef,chefId:"",name:"Sample Chef"}])assert.throws(()=>clean([r]));
 assert.throws(()=>clean([chef,{...chef,id:"duplicate"}]),/DUPLICATE_CHEF_ASSIGNMENT/);
 assert.equal(clean([chef,{...chef,id:"other",chefId:"c2"}]).length,2);
});
test("Finance rates are profile-specific, not hours or agency rates",()=>{
 assert.equal(chefShiftCost(chef,teams,profiles).totalPence,21000);
 assert.equal(chefShiftCost({...chef,shift:"Single",start:"10:00",finish:"11:00"},teams,profiles).totalPence,12000);
 assert.equal(chefShiftCost({...chef,agencyId:"a"},teams,profiles).totalPence,null);
 assert.equal(chefShiftCost({...chef,chefId:"",name:"Sample Chef"},teams,profiles).totalPence,null);
 assert.equal(chefShiftCost({...chef,chefId:"c2"},teams,profiles).totalPence,24000);
});
test("Finance does not combine legacy kitchen counts with new kitchen plan",()=>{
 const p=financeStaffingProjection({staffing:{counts:{Chef:2,"Floor waiter":10,"Kitchen Porter":1},chefAssignments:[{count:2}]},specialShifts:[{role:"Kitchen Porter",count:1}]},{rows:[chef]},teams,profiles);
 assert.deepEqual(p.operations.staffing.counts,{"Floor waiter":10});assert.equal(p.operations.specialShifts.length,0);assert.equal(p.legacyReviewRequired,true);assert.equal(p.kitchen.rows[0].totalPence,21000);
});
test("new capabilities are role-scoped and legacy saved matrices do not gain access",()=>{
 assert.equal(can({role:"Bartenders",policyRole:"Kitchen",permissions:defaults("Kitchen")},"kitchenStaffing","edit"),true);
 assert.equal(can({role:"Standard user",policyRole:"Standard user",permissions:{...defaults("Standard user"),kitchenStaffing:["view","edit"]}},"kitchenStaffing","edit"),false);
 assert.equal(can({role:"Bartenders",policyRole:"Finance",permissions:defaults("Finance")},"financeStaffing"),true);
 const old=defaults("Kitchen");delete old.kitchenStaffing;assert.equal(can({role:"Bartenders",policyRole:"Kitchen",permissions:normalizePermissions(old,"Kitchen")},"kitchenStaffing"),false);
});


test("legacy Operations write cannot replace Kitchen counts, agencies, assignments or shifts",()=>{
 const old={staffing:{counts:{Chef:2,"Kitchen Porter":3,"Floor waiter":8},roleAgencies:{"Kitchen Porter":"k"},assignments:{Chef:"old"},chefAssignments:[{name:"Existing Chef",count:2}]},specialShifts:[{role:"Kitchen Porter",count:3},{role:"Wine waiter",count:2}]};
 const raw={staffing:{counts:{Chef:99,"Kitchen Porter":99,"Floor waiter":10},roleAgencies:{"Kitchen Porter":"wrong"},assignments:{Chef:"wrong"},chefAssignments:[]},specialShifts:[{role:"Kitchen Porter",count:99},{role:"Wine waiter",count:4}]};
 const safe=preserveLegacyKitchenStaffing(raw,old);assert.deepEqual(safe.staffing.counts,{Chef:2,"Kitchen Porter":3,"Floor waiter":10});assert.equal(safe.staffing.roleAgencies["Kitchen Porter"],"k");assert.equal(safe.staffing.assignments.Chef,"old");assert.deepEqual(safe.staffing.chefAssignments,old.staffing.chefAssignments);assert.deepEqual(safe.specialShifts,[{role:"Wine waiter",count:4},{role:"Kitchen Porter",count:3}]);
 const fresh=preserveLegacyKitchenStaffing(raw,null);assert.deepEqual(fresh.staffing.counts,{"Floor waiter":10});assert.equal(fresh.specialShifts.length,1);
});

test("staffing Planner defaults to event owner, can be replaced for attendance without changing ownership",()=>{
 const people=[{id:"p1",name:"Planner 1"},{id:"p2",name:"Planner 2"}],profiles=[{role:"Planner",plannerContactId:"p1",singleShiftRate:100,doubleShiftRate:180},{role:"Planner",plannerContactId:"p2",singleShiftRate:125,doubleShiftRate:220}];
 const event={plannerId:"p1",staffing:{}};assert.equal(plannerShiftPay(event,profiles,people).plannerId,"p1");assert.equal(plannerShiftPay(event,profiles,people).totalPence,null);
 event.staffing.plannerPay=cleanPlannerPay({useAssigned:false,plannerId:"p2",shift:"Double"},event,"p1",people,true);
 assert.equal(event.plannerId,"p1");assert.equal(plannerShiftPay(event,profiles,people).totalPence,22000);assert.equal(plannerShiftPay(event,profiles,people).plannedMinutes,null);
 assert.deepEqual(cleanPlannerPay({useAssigned:true,shift:"Single"},event,"p1",people,false),event.staffing.plannerPay);
 const defaultPay=cleanPlannerPay({useAssigned:true,shift:"Single"},event,"p1",people,true);assert.equal(cleanPlannerPay(undefined,{staffing:{plannerPay:defaultPay}},"p2",people,false),null);
 assert.throws(()=>cleanPlannerPay({useAssigned:false,plannerId:"unknown",shift:"Single"},event,"p1",people,true));
});

test("independent Porter is a named single-headcount shift allocation",()=>{
 const named={id:"port1",role:"Kitchen Porter",name:"Independent Porter",singleShiftRate:95,doubleShiftRate:160};
 const row={id:"named",role:"Kitchen Porter",quantity:1,porterId:"port1",agencyId:"",shift:"Double"};
 const saved=cleanKitchenStaffing({status:"confirmed",rows:[row,porter]},teams,[...profiles,named]).rows;
 assert.equal(saved[0].porterId,"port1");assert.equal(saved[0].name,"Independent Porter");assert.equal(saved[0].plannedMinutes,null);
 assert.throws(()=>cleanKitchenStaffing({status:"confirmed",rows:[row,{...row,id:"duplicate"}]},teams,[...profiles,named]),/DUPLICATE_PORTER_ASSIGNMENT/);
 for(const invalid of [{...row,quantity:2},{...row,agencyId:"a"},{...row,porterId:"missing"}])assert.throws(()=>cleanKitchenStaffing({status:"confirmed",rows:[invalid]},teams,[...profiles,named]),/INVALID_NAMED_PORTER/);
});
test("inactive Kitchen profiles are retained in original allocations, not available for new ones",()=>{
 const inactiveChef={...profiles[0],active:false},named={id:"port1",role:"Kitchen Porter",name:"Porter",active:false},row={id:"named",role:"Kitchen Porter",quantity:1,porterId:"port1",agencyId:"",shift:"Single"};
 assert.deepEqual(chefProfiles([inactiveChef]),[]);
 assert.equal(chefProfiles([inactiveChef],[chef])[0].active,false);
 assert.throws(()=>cleanKitchenStaffing({status:"confirmed",rows:[chef]},teams,[inactiveChef]));
 assert.equal(cleanKitchenStaffing({status:"confirmed",rows:[chef]},teams,[inactiveChef],[chef]).rows[0].chefId,"c1");
 assert.throws(()=>cleanKitchenStaffing({status:"confirmed",rows:[row]},teams,[named]));
 assert.equal(cleanKitchenStaffing({status:"confirmed",rows:[row]},teams,[named],[row]).rows[0].porterId,"port1");
 const inactiveTeams=[{...teams[0],active:false}];
 assert.throws(()=>cleanKitchenStaffing({status:"confirmed",rows:[porter]},inactiveTeams,profiles),/INACTIVE_PORTER_AGENCY/);
 assert.equal(cleanKitchenStaffing({status:"confirmed",rows:[porter]},inactiveTeams,profiles,[porter]).rows[0].agencyId,"a");
});
