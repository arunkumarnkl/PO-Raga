import test from "node:test";
import assert from "node:assert/strict";
import {deliveryRows,suggestion,items,cleanOrder,glassCrateSize} from "../public/cclg-engine.mjs";
test("Crates round upward per hall, including same-hall reuse and exact multiples",()=>{
 const cells=[{hall:"East",qty:25},{hall:"East",qty:23},{hall:"Grand",qty:1}];
 assert.deepEqual(deliveryRows(cells,24,false).map(d=>d.order),[2,1]);
 assert.deepEqual(deliveryRows(cells,24,true).map(d=>d.qty),[25,1]);
 assert.equal(deliveryRows(cells,0,false)[0].order,null);
});
test("Dinner bins by service and Gurudwara session plates",()=>{
 for(const style of ["Buffet","Table service","Multistation","Bowl food","Gurudwara"]){
  for(const [pax,want] of [[250,2],[251,3]])assert.equal(suggestion("SG16",{pax,name:"Dinner"},{style}),want);
 }
 for(const name of ["Breakfast","Lunch","Dinner"]){
  assert.equal(suggestion("C103",{pax:20,name},{style:"Gurudwara"}),30);
  assert.equal(suggestion("C103",{pax:260,name},{style:"Gurudwara"}),299);
 }
 assert.equal(Object.keys(items).some(id=>id.toUpperCase()==="LN14"),false);
 assert.throws(()=>cleanOrder({sessions:{Lunch:{style:"Buffet",qty:{C103:-1}}}}));
});


test("A legacy single glass needs its crate size before ordering",()=>{
 assert.equal(glassCrateSize({unit:"Each","case size":1}),0);
 assert.equal(glassCrateSize({unit:"Each","case size":24}),24);
 assert.equal(glassCrateSize({unit:"Crate","case size":1}),1);
});
