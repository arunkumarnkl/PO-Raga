import test from "node:test";
import assert from "node:assert/strict";
import "../public/planning-engine.mjs";
import "../public/planning-method.mjs";
const M=globalThis.WeeklyMethod;
test("Staff matrix simulation uses the real calculation and does not mutate inputs",()=>{
 const sample={guests:250,tables:25,band:"Regular"},raw={lunchGuests:20};
 const before=M.previewStaffMatrix(raw,sample),after=M.previewStaffMatrix({...raw,lunchGuests:25},sample);
 assert.equal(before.rows.find(r=>r.session==="Lunch").staff,13);
 assert.equal(after.rows.find(r=>r.session==="Lunch").staff,10);
 assert.equal(before.bar,2);
 assert.deepEqual(raw,{lunchGuests:20});
 assert.equal(M.previewStaffMatrix(raw,{...sample,guests:351}).bar,null);
 assert.throws(()=>M.previewStaffMatrix(raw,{...sample,tables:0}));
});
