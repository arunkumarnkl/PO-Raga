import test from "node:test";
import assert from "node:assert/strict";
import {EMAIL_ROUTING_DEFAULTS,normalizeEmailList} from "../email-routing.mjs";
test("email routing defaults map staffing and PO mailboxes",()=>{
 assert.equal(EMAIL_ROUTING_DEFAULTS.staffingTo,"Kumar@ragasaan.com");
 assert.equal(EMAIL_ROUTING_DEFAULTS.poTo,"eventsteam4@ragasaan.com");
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
