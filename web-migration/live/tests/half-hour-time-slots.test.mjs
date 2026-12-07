import test from "node:test";
import assert from "node:assert/strict";
import {halfHourChoices,roundShiftClock} from "../public/staffing-summary.mjs";
test("half-hour selectors provide 48 valid slots and a blank choice",()=>{
 const rows=halfHourChoices();
 assert.equal(rows.length,49);
 assert.deepEqual(rows[0],["","Not set"]);
 assert.equal(rows[1][0],"00:00");
 assert.equal(rows.at(-1)[0],"23:30");
 assert.equal(rows.find(([v])=>v==="08:30")[1],"8:30 AM");
 assert.equal(rows.find(([v])=>v==="20:30")[1],"8:30 PM");
 assert.ok(rows.slice(1).every(([v])=>/:(00|30)$/.test(v)));
});
test("historical off-slot times stay visible without changing the standard slots",()=>{
 const rows=halfHourChoices("08:15");
 assert.equal(rows.length,50);
 assert.deepEqual(rows.at(-1),["08:15","08:15 (existing — review)"]);
 assert.equal(halfHourChoices("08:30").length,49);
 assert.equal(halfHourChoices("invalid").length,49);
});
test("suggested staffing and delivery times preserve coverage and midnight",()=>{
 assert.equal(roundShiftClock("08:15"),"08:00");
 assert.equal(roundShiftClock("08:15",true),"08:30");
 assert.equal(roundShiftClock("23:45",true),"00:00");
 assert.equal(roundShiftClock("09:30",true),"09:30");
 assert.equal(roundShiftClock(""),"");
});
