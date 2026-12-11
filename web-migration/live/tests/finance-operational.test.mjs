import test from "node:test";
import assert from "node:assert/strict";
import {financePeriod,groupedFinanceOrders,appendEventCashEntry} from "../finance-operational.mjs";
import {pettyCashSummary} from "../review22-domain.mjs";
test("Finance honours non-Monday operational periods and calendar months",()=>{
 const plans=[{id:"p1",start:"2026-12-09",end:"2026-12-15"}];
 assert.deepEqual(financePeriod(plans,{planId:"p1"}),{id:"p1",start:"2026-12-09",end:"2026-12-15",mode:"plan"});
 assert.equal(financePeriod(plans,{month:"2026-12"}).end,"2026-12-31");
 assert.throws(()=>financePeriod(plans,{planId:"unknown"}),/INVALID_FINANCE_PERIOD/);
});
test("Saved PO prices stay grouped by supplier and missing prices are not silently zero",()=>{
 const events=[{id:"event",date:"2026-12-12",venue:"Venue",no:"1"}];
 const rows=groupedFinanceOrders({events,drinks:[{eventId:"event",id:"po",reference:"PO-1",revision:3,order:[
  {ingredient:"Juice",source:"Supplier",quantity:2,unit:"Case",net:22.50},
  {ingredient:"Water",source:"Supplier",quantity:1,unit:"Case",net:0,priceMissing:true},
  {ingredient:"Beer",source:"Warehouse",quantity:1,unit:"Case",net:12}
 ]}]});
 assert.equal(rows.length,2);assert.equal(rows[0].knownCostPence,2250);assert.equal(rows[0].estimatedCostPence,null);assert.equal(rows[0].missingPrices,1);
 assert.equal(rows[1].internal,true);
});
test("Hire costs use saved offer revisions, not later supplier prices",()=>{
 const d={id:"G101",name:"Wine glasses",source:"Hire company",hall:"Main",qty:30,pack:15,order:2,supplierOffer:{supplierId:"1",offerId:"offer",revision:1,masterSku:"100"}};
 const events=[{id:"e",date:"2026-12-12",cclg:{finalised:true,deliveries:[d]}}];
 const snapshot={available:true,masterSku:"100",priceBasis:"hire",packSize:15,packPricePence:500};
 const rows=groupedFinanceOrders({events,offerHistory:[{supplier_id:"1",offer_id:"offer",revision:1,snapshot},{supplier_id:"1",offer_id:"offer",revision:2,snapshot:{...snapshot,packPricePence:900}}]});
 assert.equal(rows[0].estimatedCostPence,1000);
});
test("Each event cashbook has its own cash balance and rejects out-of-period expenses",()=>{
 const period={start:"2026-12-09",end:"2026-12-15"},a={status:"open",openingPence:10000,entries:[]},b={status:"open",openingPence:20000,entries:[]};
 const expense={kind:"direct_expense",entryDate:"2026-12-10",description:"Parking",category:"Parking",amountPence:2500};
 const next=appendEventCashEntry(a,expense,period,"x","actor");
 assert.equal(pettyCashSummary(next.openingPence,next.entries).closingPence,7500);
 assert.equal(pettyCashSummary(b.openingPence,b.entries).closingPence,20000);
 assert.equal(a.entries.length,0);
 assert.throws(()=>appendEventCashEntry(a,{...expense,entryDate:"2026-12-16"},period,"y","actor"),/INVALID_CASH_ENTRY/);
});
