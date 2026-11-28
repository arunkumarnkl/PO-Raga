import test from "node:test";
import assert from "node:assert/strict";
import {cleanHallRoutes,savedHallRoute,validateHallRouteDeliveries,cleanOrder} from "../public/cclg-engine.mjs";
const routes=[{"hall":"Main","source":"Supplier A"},{"hall":"Foyer","source":"Venue provided"}],line={"autoRoute":true,"source":"","hallRoutes":[{"hall":"Main","source":"Supplier A"},{"hall":"Foyer","source":"Venue provided"}]},order={"lines":{"C103":{"autoRoute":true,"source":"","hallRoutes":[{"hall":"Main","source":"Supplier A"},{"hall":"Foyer","source":"Venue provided"}]}},"extraLines":[],"deliveries":[{"id":"C103","hall":"Main","source":"Supplier A","qty":101,"pack":1,"order":101}]};
const expected=(id,l,h)=>routes.find(r=>r.hall===h)?.source||"";
test("mixed hall route metadata round trips without changing the legacy source format",()=>{
 const cleaned=cleanOrder({sessions:{},lines:{C103:line},deliveries:order.deliveries});
 assert.deepEqual(cleaned.lines.C103.hallRoutes,routes);
 assert.equal(savedHallRoute(cleaned.lines.C103,"Main"),"Supplier A");
 assert.equal(savedHallRoute(cleaned.lines.C103,"Unknown"),"");
 const legacy=cleanOrder({sessions:{},lines:{C103:{source:"Supplier A"}}});
 assert.equal(Object.hasOwn(legacy.lines.C103,"hallRoutes"),false);
 assert.equal(savedHallRoute(legacy.lines.C103,"Main"),"Supplier A");
});
test("reject manual, duplicate, malformed and non-mixed route maps",()=>{
 assert.throws(()=>cleanHallRoutes(routes,false));
 assert.throws(()=>cleanHallRoutes([routes[0],{...routes[1],hall:"main"}],true));
 assert.throws(()=>cleanHallRoutes([routes[0],{...routes[1],source:"Supplier A"}],true));
 assert.throws(()=>cleanHallRoutes([{hall:"Main",source:""}],true));
});
test("split deliveries must match exact hall routes and pack rounding",()=>{
 assert.deepEqual(validateHallRouteDeliveries(order,expected),[]);
 assert.ok(validateHallRouteDeliveries(order,()=>"Other").length);
 assert.ok(validateHallRouteDeliveries({...order,deliveries:[]},expected).length);
 assert.ok(validateHallRouteDeliveries({...order,deliveries:[{...order.deliveries[0],order:100}]},expected).length);
 assert.ok(validateHallRouteDeliveries({...order,deliveries:[...order.deliveries,{...order.deliveries[0],hall:"Foyer",source:"Venue provided"}]},expected).length);
});
