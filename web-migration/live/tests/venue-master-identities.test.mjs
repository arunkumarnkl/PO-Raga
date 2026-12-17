import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {validateVenueIdentities} from "../scripts/validate-venue-identities.mjs";
test("venue source has distinct identifiers including the confirmed Four Seasons record",()=>{
 const {rows}=JSON.parse(fs.readFileSync(new URL("../../../database/venue.json",import.meta.url),"utf8"));
 assert.equal(validateVenueIdentities(rows),rows.length-1);
 const header=rows[0], id=header.indexOf("id"), name=header.indexOf("name");
 assert.equal(String(rows.find(row=>row[name]==="Four Seasons")[id]),"69");
 assert.equal(String(rows.find(row=>row[name]==="Intercontinental London - The O2")[id]),"32");
});
test("duplicate numeric IDs, including Excel-style strings, are rejected",()=>{
 for(const value of [32,"32","32.0","032"])assert.throws(()=>validateVenueIdentities([["id","name"],[32,"A"],[value,"B"]]),/Duplicate venue ID/);
 assert.throws(()=>validateVenueIdentities([["id"],[""]]),/Missing venue ID/);
 assert.throws(()=>validateVenueIdentities([["name"],["X"]]),/Missing or ambiguous/);
 assert.equal(validateVenueIdentities([["id"],[32],["61"]]),2);
});
