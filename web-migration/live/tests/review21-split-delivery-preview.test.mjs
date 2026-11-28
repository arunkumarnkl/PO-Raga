import test from "node:test";
import assert from "node:assert/strict";
import {routedHallDeliveries} from "../public/cclg-engine.mjs";
const cells=[{"hall":"Main","qty":101},{"hall":"Foyer","qty":50},{"hall":"Main","qty":24},{"hall":"Bar","qty":25},{"hall":"Unused","qty":0}];
const route=h=>h==="Foyer"?"Venue provided":h==="Bar"?"Warehouse / Unit":"Supplier A";
test("split delivery preview groups by hall and preserves reuse and crate rounding",()=>{
 const reuse=routedHallDeliveries(cells,24,true,route);
 assert.deepEqual(reuse,[{"hall":"Main","qty":101,"order":5,"source":"Supplier A","pack":24},{"hall":"Foyer","qty":50,"order":50,"source":"Venue provided","pack":1},{"hall":"Bar","qty":25,"order":2,"source":"Warehouse / Unit","pack":24}]);
 const sum=routedHallDeliveries(cells,24,false,route);
 assert.equal(sum[0].qty,125);assert.equal(sum[0].order,6);
 assert.equal(reuse.filter(r=>r.source!=="Venue provided").reduce((n,r)=>n+r.order,0),7);
});
test("empty and manual single-route previews retain original semantics",()=>{
 assert.deepEqual(routedHallDeliveries([],1,true,route),[]);
 assert.deepEqual(routedHallDeliveries([{hall:"Main",qty:10},{hall:"Main",qty:15}],1,true,()=>"Supplier A"),[{hall:"Main",qty:15,order:15,source:"Supplier A",pack:1}]);
});
