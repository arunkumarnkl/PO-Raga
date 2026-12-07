import test from "node:test";
import assert from "node:assert/strict";
import {masterPriceInputValue,masterFieldChanged} from "../public/admin-ui.mjs";
test("Two-decimal price display does not create an unrelated master edit",()=>{
 for(const field of ["unit_price","net_price"]){
  assert.equal(masterPriceInputValue(8),"8.00");
  assert.equal(masterFieldChanged(field,8,"8.00"),false);
  assert.equal(masterFieldChanged(field,"8.0","8.00"),false);
  assert.equal(masterFieldChanged(field,8.123,"8.12"),false);
  assert.equal(masterFieldChanged(field,0,"0.00"),false);
  assert.equal(masterFieldChanged(field,null,""),false);
  assert.equal(masterFieldChanged(field,8,"8.25"),true);
  assert.equal(masterFieldChanged(field,"","0.00"),true);
  assert.equal(masterFieldChanged(field,8,""),true);
 }
 assert.equal(masterFieldChanged("item","Still Water","New Water"),true);
 assert.equal(masterFieldChanged("Source","Supplier","Supplier"),false);
});
