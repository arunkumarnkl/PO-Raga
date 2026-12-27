import test from "node:test";
import assert from "node:assert/strict";
import {suggestVenueCode as server,approvedCodes} from "../venue-codes.mjs";
import {suggestVenueCode as browser} from "../public/venue-profile-ui.mjs";

test("venue suggestions agree in the editor and server and avoid reserved codes",()=>{
 const reserved=new Set(Object.values(approvedCodes));
 assert.equal(browser("  ",reserved),"");
 for(const name of ["Élite Hall","12345","Royal","North Mymms","Hôtel de Paris",...Array(1000).fill("Royal Grand Hall")]){
  const code=browser(name,reserved);
  assert.equal(code,server(name,reserved));
  assert.match(code,/^[A-Z]{4}$/);
  assert.ok(!reserved.has(code));
  reserved.add(code);
 }
});
