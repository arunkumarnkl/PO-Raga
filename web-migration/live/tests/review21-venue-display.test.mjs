import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import "../public/planning-engine.mjs";
const E=globalThis.WeeklyPlanning;

test("Review 21 hides only legacy venue display columns without mutating facility master fields",()=>{
 const fields=["CCLG","Thali","Katori","Trolley","Trolleys","Thali / Katori / Trolly","Ice","Furniture","Trolley accessories"];
 const original=[...fields];
 assert.deepEqual(E.venueDisplayFields(fields),["CCLG","Ice","Furniture","Trolley accessories"]);
 assert.deepEqual(fields,original);
 const venue={hire:"Full Hire",facilities:{Thali:{status:"Provided",amount:120},Katori:{status:"Limited",amount:200},Trolley:{status:"Provided",amount:2}}};
 const profile=E.facilityProfile(venue,fields);
 assert.equal(profile.facilities.find(f=>f.name==="Thali").amount,120);
 assert.equal(profile.facilities.find(f=>f.name==="Katori").amount,200);
 assert.equal(profile.facilities.find(f=>f.name==="Trolley").amount,2);
 assert.equal(E.facilityProfile({...venue,hire:"Dry Hire"},fields).facilities.find(f=>f.name==="Thali").status,"Not provided");
});
test("Review 21 venue grid header, body, filters and batch editor use the same display projection",()=>{
 const ui=readFileSync(new URL("../public/planning.mjs",import.meta.url),"utf8");
 const grid=ui.slice(ui.indexOf("function venueView(){"),ui.indexOf("function changeVenue("));
 const batch=ui.slice(ui.indexOf("function batchVenue(){"),ui.indexOf("function share(){"));
 assert.ok(grid.includes("const displayFields=E.venueDisplayFields(state.fields)"));
 assert.ok(grid.includes("...displayFields]"));
 assert.equal((grid.match(/E\.facilityProfile\(v,displayFields\)/g)||[]).length,2);
 assert.ok(batch.includes("const displayFields=E.venueDisplayFields(state.fields)"));
 assert.equal((batch.match(/displayFields\.map\(/g)||[]).length,2);
});
