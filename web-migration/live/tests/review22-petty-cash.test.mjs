import test from "node:test";
import assert from "node:assert/strict";
import {cashEntry,cashbookSummary,nextWeek} from "../review22-petty-cash.mjs";
const w1={week_start:"2026-11-23",opening_pence:50000,status:"closed"},w2={week_start:"2026-11-30",opening_pence:20000,status:"open"};
const issue={id:"a",week_start:w1.week_start,entry_date:w1.week_start,kind:"advance_issue",amount_pence:30000,advance_id:"a",payee:"Staff"};
const settle={id:"s",week_start:w2.week_start,entry_date:w2.week_start,kind:"advance_expense",amount_pence:18000,advance_id:"a"};
const ret={id:"r",week_start:w2.week_start,entry_date:w2.week_start,kind:"advance_return",amount_pence:12000,advance_id:"a"};
test("weekly carry-forward and advance settlement do not double deduct cash",()=>{
 const x=cashbookSummary([w1,w2],[issue,settle,ret]);assert.equal(x.weeks[1].closingPence,32000);assert.equal(x.weeks[1].expensePence,18000);assert.equal(x.weeks[1].cashIn,12000);assert.deepEqual(x.advances,[]);
 assert.throws(()=>cashbookSummary([w1,{...w2,opening_pence:0}],[issue]),/CASH_CARRY_FORWARD_MISMATCH/);
 assert.throws(()=>cashbookSummary([w1,w2],[issue,{...settle,amount_pence:30001}]),/ADVANCE_OVERSETTLED/);
});
test("cash input validates week, date, category, event and integer pence",()=>{
 assert.equal(nextWeek("2026-11-30"),"2026-12-07");assert.throws(()=>nextWeek("2026-12-01"));
 const base={kind:"direct_expense",entryDate:"2026-11-30",amountPence:1250,category:"Transport",description:"Parking",eventId:"e"};
 assert.equal(cashEntry(base,w2.week_start,[{id:"e"}],"new").amountPence,1250);
 assert.throws(()=>cashEntry({...base,entryDate:"2026-12-07"},w2.week_start,[{id:"e"}],"new"));
 assert.throws(()=>cashEntry(base,w2.week_start,[],"new"));
 assert.throws(()=>cashEntry({...base,amountPence:12.5},w2.week_start,[{id:"e"}],"new"));
});
