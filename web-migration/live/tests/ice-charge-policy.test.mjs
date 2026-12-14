import test from "node:test";
import assert from "node:assert/strict";
import {iceChargeId,validateIceCharge,validatePlannerIceConfirmation,projectIceCharge} from "../ice-charge-policy.mjs";
const charge={category:"Ice",description:"Additional ice provision",quantity:1,units:1,unitCostPence:2500,unitSalePence:5000,vatBasisPoints:2000};
const row={category:"Ice",description:charge.description,quantity:1,units:1,unit_cost_pence:2500,unit_sale_pence:5000,vat_basis_points:2000,client_status:"Draft",billing_status:"Unbilled",operational_key:"",operational_target:"",note:"private reference"};
test("one deterministic event charge ID; distinct events are independent",async()=>{
 const id=await iceChargeId("event-a");
 assert.match(id,/^[0-9a-f-]{36}$/);
 assert.equal(id,await iceChargeId("event-a"));
 assert.notEqual(id,await iceChargeId("event-b"));
});
test("only an explicit positive aggregate additional charge is supported",()=>{
 assert.equal(validateIceCharge(charge),charge);
 for(const change of [{category:"Drinks"},{quantity:2},{units:2},{unitSalePence:0},{vatBasisPoints:1000}])assert.throws(()=>validateIceCharge({...charge,...change}),/INVALID_ICE_CHARGE/);
});
test("confirmation requires authorised Planner, evidence and an unbilled draft",()=>{
 const input={authorised:true,confirmed:true,evidence:"Agreed by email"};
 assert.equal(validatePlannerIceConfirmation(row,input),"Agreed by email");
 assert.throws(()=>validatePlannerIceConfirmation(row,{...input,authorised:false}),/ROLE_FORBIDDEN/);
 assert.throws(()=>validatePlannerIceConfirmation(row,{...input,evidence:" "}),/CLIENT_EVIDENCE_REQUIRED/);
 assert.throws(()=>validatePlannerIceConfirmation({...row,billing_status:"Invoiced"},input),/ICE_CHARGE_REVIEW_REQUIRED/);
 assert.throws(()=>validatePlannerIceConfirmation({...row,operational_key:"cclg:IC10"},input),/ICE_CHARGE_REVIEW_REQUIRED/);
});
test("client sees only confirmed sale amount, VAT and gross; never internal costs or evidence",()=>{
 assert.equal(projectIceCharge(row),null);
 assert.deepEqual(projectIceCharge({...row,client_status:"Accepted"}),{label:"Ice Charges (Unlimited, including delivery)",netPence:5000,vatPence:1000,grossPence:6000});
 assert.equal(projectIceCharge({...row,client_status:"Accepted",operational_target:"Ice"}),null);
});
