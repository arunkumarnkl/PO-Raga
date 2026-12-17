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

import {completeVenueRegistration} from "../venue-registration.mjs";
import {newVenueRegistrationMarkup} from "../public/venue-profile-ui.mjs";
const fields=["CCLG","Glassware","Parking"],hireTypes=["","Dry Hire","Wet Hire"],facilityStates=["Unknown","Provided","Not provided"];
const profile={hire:"Wet Hire",band:"Regular",halls:["Main Hall"],facilities:Object.fromEntries(fields.map(f=>[f,{status:"Provided",amount:""}]))};
const complete=p=>completeVenueRegistration(p,fields,hireTypes,facilityStates);
test("shared new venues require every availability decision, hire, tier and hall",()=>{
 assert.equal(complete(profile),true);
 for(const invalid of [{...profile,hire:""},{...profile,band:""},{...profile,halls:[]},{...profile,halls:["Main Hall","main  hall"]},{...profile,facilities:{CCLG:{status:"Provided"}}},{...profile,facilities:{...profile.facilities,Parking:{status:"Unknown"}}},{...profile,facilities:{...profile.facilities,Parking:{status:"Provided",amount:-1}}}])assert.equal(complete(invalid),false);
 assert.equal(complete({...profile,facilities:{...profile.facilities,Parking:{status:"Not provided",amount:0}}}),true);
});
test("new venue form defaults to event-only and shared registration is permission gated",()=>{
 const options={fields,hireTypes,facilityStates,canRegister:true};
 const oneTime=newVenueRegistrationMarkup(options);
 assert.match(oneTime,/value="one-time" selected/);
 assert.match(oneTime,/data-new-venue-profile hidden/);
 assert.match(oneTime,/value="register"/);
 assert.doesNotMatch(newVenueRegistrationMarkup({...options,canRegister:false},{mode:"register",profile}),/value="register"/);
 const shared=newVenueRegistrationMarkup(options,{mode:"register",profile});
 assert.match(shared,/value="register" selected/);
 assert.match(shared,/data-new-venue-facility="Parking"/);
 assert.doesNotMatch(shared,/value="Unknown"/);
 assert.match(newVenueRegistrationMarkup({...options,fields:['A"<B']}),/A&quot;&lt;B/);
});
