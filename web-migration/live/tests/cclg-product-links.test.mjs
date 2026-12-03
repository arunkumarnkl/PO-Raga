import test from "node:test";
import assert from "node:assert/strict";
import {items} from "../public/cclg-rules.mjs";
import {cclgProductIds,unconfirmedGlassIds,requiresCrateConfirmation} from "../cclg-product-links.mjs";

test("All CCLG formula references have product links",()=>{
 for(const id of Object.keys(items))
  assert.ok(cclgProductIds(id).length,id);
});

test("Tea service and cutlery teaspoons share product IDs",()=>{
 assert.deepEqual(cclgProductIds("C117s"),cclgProductIds("C117S"));
});

test("Unconfirmed glassware remains blocked by the crate confirmation helper",()=>{
 assert.ok(unconfirmedGlassIds.length);
 for(const id of unconfirmedGlassIds){
  assert.equal(requiresCrateConfirmation({id,unit:"Each","case size":1}),true);
  assert.equal(requiresCrateConfirmation({id,unit:"Rack","case size":24}),false);
 }
});

test("Existing verified glassware does not require new crate confirmation",()=>{
 assert.equal(requiresCrateConfirmation({id:"205",unit:"Rack","case size":40}),false);
});
