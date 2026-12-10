import test from "node:test";
import assert from "node:assert/strict";
import {appendEffectiveRate,effectiveRateAt,cleanRateSnapshot} from "../staff-profile-rates.mjs";
const first=()=>appendEffectiveRate([],{effectiveDate:"2026-12-10",rates:{singlePence:10000,drivingAllowancePence:3000}});
test("select the event-date rate and preserve previous versions",()=>{
 const a=first(),b=appendEffectiveRate(a,{effectiveDate:"2027-01-01",rates:{singlePence:11000,drivingAllowancePence:3500}});
 assert.equal(a.length,1);assert.equal(effectiveRateAt(b,"2026-12-31").rates.singlePence,10000);
 assert.equal(effectiveRateAt(b,"2027-01-01").rates.drivingAllowancePence,3500);
 assert.equal(effectiveRateAt(b,"2026-12-09"),null);
});
test("reject overwrites and backdated rates pending explicit review",()=>{
 for(const effectiveDate of ["2026-12-09","2026-12-10"])assert.throws(()=>appendEffectiveRate(first(),{effectiveDate,rates:{singlePence:9000}}),/REVIEW_REQUIRED/);
});
test("invalid dates, fractional pence, negative amounts, incomplete snapshots",()=>{
 assert.throws(()=>appendEffectiveRate([],{effectiveDate:"2027-02-30",rates:{singlePence:1}}),/INVALID_STAFF_RATE_DATE/);
 assert.throws(()=>cleanRateSnapshot({singlePence:-1}),/INVALID_STAFF_RATE/);
 assert.throws(()=>cleanRateSnapshot({singlePence:1.5}),/INVALID_STAFF_RATE/);
 assert.throws(()=>appendEffectiveRate(first(),{effectiveDate:"2027-01-01",rates:{singlePence:11000}}),/INCOMPLETE/);
 assert.deepEqual(cleanRateSnapshot({singlePence:null,drivingAllowancePence:0}),{singlePence:null,drivingAllowancePence:0});
});
