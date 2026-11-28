import test from "node:test";
import assert from "node:assert/strict";
import {compareSplitDeliveries} from "../public/cclg-engine.mjs";
import {reconcileNewSplitCCLG} from "../cclg-split-reconcile.mjs";
const routes=[{"hall":"Main","source":"Supplier A"},{"hall":"Foyer","source":"Venue provided"}],line={"source":"","autoRoute":true,"hallRoutes":[{"hall":"Main","source":"Supplier A"},{"hall":"Foyer","source":"Venue provided"}]},order={"deliveries":[{"id":"C103","hall":"Main","source":"Supplier A","qty":101,"pack":1,"order":101}]},expected=[{"id":"C103","saved":{"source":"","autoRoute":true,"hallRoutes":[{"hall":"Main","source":"Supplier A"},{"hall":"Foyer","source":"Venue provided"}]},"hallRoutes":[{"hall":"Main","source":"Supplier A"},{"hall":"Foyer","source":"Venue provided"}],"deliveries":[{"hall":"Main","source":"Supplier A","qty":101,"pack":1,"order":101},{"hall":"Foyer","source":"Venue provided","qty":50,"pack":1,"order":50}]}];
test("exact split row reconciliation rejects missing, duplicate, altered quantity and altered source",()=>{
 assert.deepEqual(compareSplitDeliveries(order,expected),[]);
 for(const bad of [{deliveries:[]},{deliveries:[{...order.deliveries[0],qty:100}]},{deliveries:[{...order.deliveries[0],source:"Other"}]},{deliveries:[...order.deliveries,...order.deliveries]}])assert.ok(compareSplitDeliveries(bad,expected).length);
 assert.ok(compareSplitDeliveries(order,[{...expected[0],saved:{}}]).length);
});
test("server derives split quantities from actual Planning sessions and saved manual overrides",()=>{
 const event={id:"e",venueId:"v",sessions:[{name:"Dinner",pax:100,hall:"Main"},{name:"Lunch",pax:50,hall:"Foyer"}],bookings:{CCG:{supplier:"Supplier A"}}};
 const venue={id:"v",name:"Venue",hire:"Full Hire",facilities:{CCLG:{status:"Provided"}},hallProfiles:[{name:"Main",hire:"Dry Hire"}]};
 const saved={...order,finalised:true,lines:{C103:line},extraLines:[],sessions:{Dinner:{style:"Buffet",hall:"",qty:{C103:101}},Lunch:{style:"Buffet",hall:"",qty:{C103:50}}}};
 assert.deepEqual(reconcileNewSplitCCLG(event,saved,venue),[]);
 assert.ok(reconcileNewSplitCCLG(event,{...saved,deliveries:[{...order.deliveries[0],qty:100,order:100}]},venue).length);
 assert.ok(reconcileNewSplitCCLG(event,{...saved,sessions:{Dinner:saved.sessions.Dinner}},venue).length);
});
