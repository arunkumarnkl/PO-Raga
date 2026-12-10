import test from "node:test";import assert from "node:assert/strict";
import {supplierRecordGroups,supplierRecordMatches} from "../public/supplier-record-groups.mjs";
test("supplier categories are nonexclusive and do not change vendor identity or routing",()=>{
 assert.deepEqual(supplierRecordGroups("CCLG|LINEN|DRINKS|FURNITURE"),["CCLG","Beverages","Furniture"]);
 assert.deepEqual(supplierRecordGroups("ICE|DJ|FLORIST"),["ICE","Event Supply"]);
 assert.equal(supplierRecordMatches("LINEN","CCLG","Linen only"),true);
 assert.equal(supplierRecordMatches("CCLG|LINEN","CCLG","Linen only"),false);
 assert.equal(supplierRecordMatches("DJ|FLORIST","Event Supply","FLORIST"),true);
 assert.equal(supplierRecordMatches("Warehouse","review"),true);
 assert.equal(supplierRecordMatches("","review"),true);
});
