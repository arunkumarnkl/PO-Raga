import test from "node:test";
import assert from "node:assert/strict";
import {reconcileEventAgencyBill} from "../event-agency-bill.mjs";
const sample={eventId:"e",agencyId:"a",invoiceReference:"INV-1",paymentStatus:"Unpaid",rows:[{role:"Floor waiter",quantity:20,payBasis:"hourly",start:"14:00",finish:"22:30",finishDayOffset:0,breakMinutes:30,ratePence:1050}],travelPence:10000,additionalPence:2500,vatPence:36100,originalEstimatePence:160000,latestEstimatePence:165000};
test("preserves separate costs and both estimate variances",()=>{
 const v=reconcileEventAgencyBill(sample);
 assert.equal(v.rows[0].paidMinutes,9600);
 assert.equal(v.labourPence,168000);assert.equal(v.travelPence,10000);
 assert.equal(v.additionalPence,2500);assert.equal(v.netPence,180500);
 assert.equal(v.grossPence,216600);assert.equal(v.originalVariancePence,20500);assert.equal(v.latestVariancePence,15500);
});
test("overnight hourly shifts and kitchen fixed shifts",()=>{
 const v=reconcileEventAgencyBill({...sample,rows:[{role:"Bar staff",quantity:2,payBasis:"hourly",start:"22:00",finish:"02:00",finishDayOffset:1,breakMinutes:30,ratePence:1200},{role:"Kitchen Porter",quantity:3,payBasis:"shift",shift:"Double",ratePence:15000}],adjustmentPence:-500});
 assert.equal(v.rows[0].paidMinutes,420);assert.equal(v.labourPence,53400);assert.equal(v.billedLabourPence,52900);
});
test("rejects invalid durations, status and negative or fractional costs",()=>{
 assert.throws(()=>reconcileEventAgencyBill({...sample,paymentStatus:"Part paid"}),/INVALID_PAYMENT_STATUS/);
 assert.throws(()=>reconcileEventAgencyBill({...sample,travelPence:-1}),/INVALID_BILL/);
 assert.throws(()=>reconcileEventAgencyBill({...sample,additionalPence:1.5}),/INVALID_BILL/);
 assert.throws(()=>reconcileEventAgencyBill({...sample,rows:[{...sample.rows[0],finish:"01:00"}]}),/INVALID_BILLED_DURATION/);
});
test("missing estimates stay unknown and paid status is supported",()=>{
 const v=reconcileEventAgencyBill({...sample,originalEstimatePence:null,latestEstimatePence:null,paymentStatus:"Paid"});
 assert.equal(v.originalVariancePence,null);assert.equal(v.latestVariancePence,null);assert.equal(v.paymentStatus,"Paid");
});
