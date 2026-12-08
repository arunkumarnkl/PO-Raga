import test from "node:test";
import assert from "node:assert/strict";
import {items} from "../public/cclg-rules.mjs";
import {cclgProductIds,unconfirmedGlassIds,requiresCrateConfirmation,mappedProductOptions} from "../cclg-product-links.mjs";

test("Static CCLG formulas have product links; bowl forks resolve from the current catalogue",()=>{
 for(const id of Object.keys(items))if(id!=="BOWLFORK")assert.ok(cclgProductIds(id).length,id);
 const catalogue={fork:{item:"Small / Oyster Forks",category:"Unit List",unit:"Each"},other:{item:"Dinner Fork",category:"Cutlery",unit:"Each"}};
 const links=mappedProductOptions(catalogue,{fork:[{source:"Unit"}]});
 assert.deepEqual(links.BOWLFORK.map(p=>p.id),["fork"]);
 assert.equal(links.BOWLFORK[0].requiresAvailability,true);
 assert.equal(mappedProductOptions({other:catalogue.other}).BOWLFORK,undefined);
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
