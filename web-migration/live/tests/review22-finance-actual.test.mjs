import test from "node:test";
import assert from "node:assert/strict";
import {actualLabour} from "../review22-finance-actual.mjs";
const labour={incomplete:false,rows:[{department:"operations",role:"Planner",payBasis:"shift",quantity:1,shiftRates:{Single:11000,Double:20000}},{department:"kitchen",role:"Kitchen Porter",payBasis:"hourly",quantity:2,ratePence:1250}]};
test("actual fixed shifts and hourly attendance use server rates, not supplied costs",()=>{
 const x=actualLabour(labour,[{actualShift:"Double",actualCostPence:1},{actualMinutes:600}],true);
 assert.equal(x.actualCostPence,32500);assert.equal(x.rows[0].actualMinutes,null);assert.equal(x.totals.kitchen.actualMinutes,600);
});
test("unrecorded actuals and unresolved plans prevent finalisation",()=>{
 assert.throws(()=>actualLabour(labour,[{},{}],true),/LABOUR_REVIEW_REQUIRED/);
 assert.throws(()=>actualLabour({...labour,incomplete:true},[{actualShift:"Not worked"},{actualMinutes:0}],true),/LABOUR_REVIEW_REQUIRED/);
 assert.throws(()=>actualLabour(labour,[{actualShift:"Single"},{actualMinutes:-1}]),/INVALID_ACTUAL_MINUTES/);
 assert.equal(actualLabour(labour,[{actualShift:"Not worked"},{actualMinutes:0}],true).actualCostPence,0);
});
