import test from "node:test";
import assert from "node:assert/strict";
import {appendEffectiveRate,effectiveRateAt,cleanRateSnapshot,addProfileRate,staffRateFields,resolveStaffDirectoryRates} from "../staff-profile-rates.mjs";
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

test("dated profiles retain undated baseline and resolve event-date rates including agency managers",()=>{
 const chef={id:"c",role:"Chef",singleShiftRate:100,doubleShiftRate:180,drivingAllowancePence:2500};
 const updated=addProfileRate("staff",chef,{effectiveDate:"2027-01-01",rates:{...staffRateFields("staff",chef),singlePence:11000,drivingAllowancePence:3000}});
 const manager={id:"m",singleShiftRate:150,doubleShiftRate:250};
 const agency={id:"a",hourlyRate:12,porterSingleShiftRate:100,porterDoubleShiftRate:180,managerProfiles:[addProfileRate("manager",manager,{effectiveDate:"2027-01-01",rates:{singlePence:16000,doublePence:26000}})]};
 const changedAgency=addProfileRate("agency",agency,{effectiveDate:"2027-01-01",rates:{hourlyPence:1300,porterSinglePence:11000,porterDoublePence:19000}});
 const before=resolveStaffDirectoryRates([changedAgency],[updated],"2026-12-31"),after=resolveStaffDirectoryRates([changedAgency],[updated],"2027-01-01");
 assert.equal(before.staffRecords[0].singleShiftRate,100);assert.equal(after.staffRecords[0].singleShiftRate,110);
 assert.equal(after.staffRecords[0].drivingAllowancePence,3000);assert.equal(after.teams[0].porterDoubleShiftRate,190);
 assert.equal(after.teams[0].managerProfiles[0].singleShiftRate,160);assert.equal(before.teams[0].hourlyRate,12);
 assert.equal(updated.singleShiftRate,100);assert.equal(changedAgency.hourlyRate,12);
 assert.throws(()=>addProfileRate("staff",chef,{effectiveDate:"2027-01-01",rates:{singlePence:11000}}),/INCOMPLETE/);
});
