import test from "node:test";
import assert from "node:assert/strict";
import {guessPriceHeader,matchPriceColumns,planPriceImport,openPriceWorkbook} from "../public/price-import.mjs";

test("Supplier file columns match independently of headings, order and leading notes",async()=>{
 const doc=await openPriceWorkbook(new File(["November supplier list\r\nVendor,Unit,Description,Net Price (£)\r\nMajestic,case,Still Water,12.50\r\nWarehouse,each,Orange Juice,£1.35\r\nSupplier,case,Unknown Product,8\r\n"],"prices.csv"));
 const rows=await doc.read(0),header=guessPriceHeader(rows),map=matchPriceColumns(rows[header]);
 assert.equal(header,1);
 assert.deepEqual(map,{id:-1,name:2,price:3,source:0,basis:1});
 const result=planPriceImport(rows,header,map,{},{"54":"Still Water","72":"Orange Juice"});
 assert.deepEqual(result.slice(0,2).map(x=>[x.line,x.id,x.source,x.basis,x.price,x.issue]),[[3,"54","Majestics","Pack",12.5,""],[4,"72","Unit","Single",1.35,""]]);
 assert.match(result[2].issue,/not matched/);
});

test("Supplier import rejects conflicting identifiers, duplicate rows and missing amounts",()=>{
 const rows=[["ID","Item","Price"],["54","Still Water","12.5"],["54","Still Water","12.5"],["54","Orange Juice","2"],["72","Orange Juice",""]];
 const plan=planPriceImport(rows,0,matchPriceColumns(rows[0]),{source:"Supplier",basis:"Pack"},{"54":"Still Water","72":"Orange Juice"});
 assert.match(plan[0].issue,/Duplicate/);assert.match(plan[1].issue,/Duplicate/);
 assert.match(plan[2].issue,/different items/);assert.match(plan[3].issue,/net GBP/);
});
