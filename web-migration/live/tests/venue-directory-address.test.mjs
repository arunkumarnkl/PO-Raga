import test from "node:test";
import assert from "node:assert/strict";
import {venueDirectoryOverlay,venueContactField} from "../po-master-options.mjs";
test("Venue address overlays preserve stable venue IDs and blank addresses are explicit",()=>{
 const legacy={id:"42",name:"Sample Hall",address:"Old address",contactName:"Duty Manager",contactPhone:"07700000001"};
 assert.deepEqual(venueDirectoryOverlay(legacy,undefined),legacy);
 const updated=venueDirectoryOverlay(legacy,{name:"New Hall",address:"New address",contactDetails:{contact_name:"New manager",contact_phone:"7700000002",email:"manager@example.test"}});
 assert.equal(updated.id,"42");assert.equal(updated.originalName,"Sample Hall");
 assert.equal(updated.address,"New address");assert.equal(updated.contactName,"New manager");assert.equal(updated.contactPhone,"07700000002");
 assert.equal(Object.hasOwn(updated,"contactDetails"),false);
 assert.equal(venueDirectoryOverlay(legacy,{address:""}).address,"");
});
test("Contact overlay limits fields to legacy directory controls",()=>{
 for(const k of ["contact_name","tel","address2","postcode","website","contact_phone"])assert.equal(venueContactField(k),true);
 for(const k of ["id","name","hire","__proto__","constructor","facilities","address"])assert.equal(venueContactField(k),false);
});
