import test from "node:test";
import assert from "node:assert/strict";
import {findVenueRegistration,retainRegisteredVenues,visiblePlanningVenues} from "../venue-registration.mjs";
const previous=[{"id":"temp-old","name":"One-time private"},{"id":"temp-new","name":"New Venue","registered":true}],masters=[{"id":"1","name":"The Hall"}];
test("normalized exact venue names reuse existing records and ambiguity requires explicit ID",()=>{
 assert.equal(findVenueRegistration(masters,"","  THE   HALL ").venue.id,"1");
 const duplicate=[...masters,{id:"2",name:"the hall"}];
 assert.equal(findVenueRegistration(duplicate,"","The Hall").error,"AMBIGUOUS_VENUE_NAME");
 assert.equal(findVenueRegistration(duplicate,"2","The Hall").venue.id,"2");
 assert.equal(findVenueRegistration(masters,"","New venue").venue,null);
});
test("registered venues persist after event removal; legacy private venues retain ownership scoping",()=>{
 assert.deepEqual(retainRegisteredVenues([],previous,[]),[previous[1]]);
 assert.deepEqual(visiblePlanningVenues(previous,[]),[previous[1]]);
 assert.deepEqual(visiblePlanningVenues(previous,[{venueId:"temp-old"}]),previous);
 assert.equal(retainRegisteredVenues([{...previous[1],registered:false}],previous,[])[0].registered,true);
});
