import test from "node:test";
import assert from "node:assert/strict";
import "../public/planning-engine.mjs";
import {hallRouteDecision,suggestedRoute,unitRoute,venueRoute} from "../public/cclg-engine.mjs";
const E=globalThis.WeeklyPlanning;
test("hall routing detects mixed sources without silently choosing one",()=>{
 const venue={id:"v",name:"Test venue",hire:"Full Hire",facilities:{CCLG:{status:"Provided"}},hallProfiles:[{name:"Main",hire:"Dry Hire"}]};
 const event={venueId:"v",bookings:{CCG:{supplier:"Supplier A"}}};
 const cells=[{hall:"Main",qty:100},{hall:"Foyer",qty:30},{hall:"Main",qty:25},{hall:"Unused",qty:0}];
 const decision=hallRouteDecision(cells,h=>suggestedRoute("G100",event,E.hallVenue(venue,h))||unitRoute);
 assert.equal(decision.mixed,true);assert.equal(decision.source,"");assert.equal(decision.routes.length,2);
 assert.equal(decision.routes[0].source,"Supplier A");assert.equal(decision.routes[1].source,venueRoute);
 assert.equal(hallRouteDecision(cells,()=>unitRoute).source,unitRoute);
});
test("fixed warehouse exceptions still apply across halls",()=>{
 const venue={id:"v",name:"Sofitel T5",hire:"Full Hire",hallProfiles:[{name:"Main",hire:"Dry Hire"}]};
 const cells=[{hall:"Main",qty:1},{hall:"Foyer",qty:1}];
 const d=hallRouteDecision(cells,h=>suggestedRoute("SG11",{},E.hallVenue(venue,h)));
 assert.equal(d.mixed,false);assert.equal(d.source,unitRoute);
});
