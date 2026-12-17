import test from "node:test";
import assert from "node:assert/strict";
import {legacyVenuePlanningFields} from "../venue-profile.mjs";
import "../public/planning-engine.mjs";
import "../public/planning-method.mjs";

test("Legacy Premium and Elite are venue staffing profiles, not halls",()=>{
 const source=Object.freeze({hall_name:" Premium "});
 assert.deepEqual(legacyVenuePlanningFields(source),{band:"Regular",halls:[]});
 assert.deepEqual(legacyVenuePlanningFields({hall_name:"eLiTe"}),{band:"Premium",halls:[]});
 assert.equal(source.hall_name," Premium ");
});
test("Real hall names and unknown placeholders are handled without inferring a tier",()=>{
 assert.deepEqual(legacyVenuePlanningFields({hall_name:"Main Hall; Premium Ballroom | East Wing, 32, unknown"}),{band:"",halls:["Main Hall","Premium Ballroom","East Wing"]});
 assert.deepEqual(legacyVenuePlanningFields({hall_name:"Elite Suite"}),{band:"",halls:["Elite Suite"]});
 assert.deepEqual(legacyVenuePlanningFields({hall_name:""}),{band:"",halls:[]});
});
test("A duplicate legacy venue ID must not infer a staffing tier",()=>{
 for(const hall_name of ["Premium","Elite"])assert.deepEqual(legacyVenuePlanningFields({hall_name},true),{band:"",halls:[]});
 assert.deepEqual(legacyVenuePlanningFields({hall_name:"Main Hall"},true),{band:"",halls:["Main Hall"]});
});
test("Mapped tiers use the established staffing matrix without changing its ratios",()=>{
 const run=label=>globalThis.WeeklyMethod.previewStaffMatrix({}, {guests:120,tables:10,band:legacyVenuePlanningFields({hall_name:label}).band}).rows.find(r=>r.name==="Table service");
 assert.equal(run("Premium").staff,6);
 assert.equal(run("Elite").staff,7);
 assert.equal(run("Premium").minutes,2610);
 assert.equal(run("Elite").minutes,3120);
});
