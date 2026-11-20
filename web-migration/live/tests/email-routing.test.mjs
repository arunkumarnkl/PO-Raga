import test from "node:test";
import assert from "node:assert/strict";
import {MAIL_ROUTES,normalizeEmailList,vendorMailGroup,warehouseMailGroup} from "../email-routing.mjs";
test("sender policy is separate from recipient groups",()=>{
 assert.deepEqual(MAIL_ROUTES,{staffingFrom:"eventsteam4@ragasaan.com",staffingCc:"staffing@ragasaan.com",poFrom:"kumar@ragasaan.com"});
 assert.equal(vendorMailGroup({mail_group:"Kumar@ragasaan.com; orders@example.com"}),"orders@example.com");
 assert.equal(vendorMailGroup({contact1_email:"ordinary-contact@example.com"}),"","No fallback to an unapproved contact");
 assert.equal(warehouseMailGroup([{vendor_name:"RAGASAAN-UNIT",mail_group:"unit@example.com"}]),"unit@example.com");
});
test("recipient list accepts comma and semicolon separated addresses and removes duplicates",()=>{
 assert.equal(normalizeEmailList("Kumar@ragasaan.com; eventsteam4@ragasaan.com, Kumar@ragasaan.com"),"Kumar@ragasaan.com, eventsteam4@ragasaan.com");
});
test("recipient list rejects empty, malformed and oversized lists",()=>{
 assert.equal(normalizeEmailList(""),null);
 assert.equal(normalizeEmailList("not-an-email"),null);
 assert.equal(normalizeEmailList("x@y.z; bad"),null);
 assert.equal(normalizeEmailList(Array.from({length:11},(_,i)=>`u${i}@example.com`).join(",")),null);
});
