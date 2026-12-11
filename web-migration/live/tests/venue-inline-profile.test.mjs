import test from "node:test";
import assert from "node:assert/strict";
import {venueExceptionItems,venueCellState} from "../public/venue-profile-ui.mjs";
import {venueMatchesName,findVenueRegistration} from "../venue-registration.mjs";
const items=[{id:"FR14",category:"Furniture",name:"Chivari chairs"},{id:"FR12",category:"Furniture",name:"Tables"},{id:"G101",category:"Glass Ware",name:"Wine glasses"},{id:"IC10",category:"Ice",name:"Ice bags"},{id:"C100b",category:"Crockery",name:"Ramekins"}];
test("Exception lists use the relevant catalogue items",()=>{
 assert.deepEqual(venueExceptionItems("Glassware",items).map(i=>i.id),["G101"]);
 assert.deepEqual(venueExceptionItems("Chairs",items).map(i=>i.id),["FR14"]);
 assert.deepEqual(venueExceptionItems("CCLG",items).map(i=>i.id),["FR14","FR12","G101","C100b"]);
 assert.deepEqual(venueExceptionItems("Cloakroom",items),[]);
});
test("Ex is a presentation state and does not replace availability defaults",()=>{
 const v={facilities:{Furniture:{status:"Provided"},Glassware:{status:"Provided"}},itemExceptions:{FR14:"Not provided"}};
 assert.equal(venueCellState(v,"Furniture",items),"Ex");
 assert.equal(venueCellState(v,"Chairs",items),"Ex");
 assert.equal(venueCellState(v,"Glassware",items),"Provided");
 assert.equal(v.facilities.Furniture.status,"Provided");
 delete v.itemExceptions.FR14;
 assert.equal(venueCellState(v,"Furniture",items),"Provided");
});
test("Renaming preserves stable venue ID and recognises historical names",()=>{
 const venue={id:"10",name:"New Venue",originalName:"Old Venue",previousNames:["Interim Name"]};
 assert.equal(venueMatchesName(venue," old  venue "),true);
 assert.equal(findVenueRegistration([venue],"","Interim Name").venue.id,"10");
 assert.equal(findVenueRegistration([venue],"10","New Venue").venue.id,"10");
 assert.equal(findVenueRegistration([venue],"","Different").venue,null);
});
