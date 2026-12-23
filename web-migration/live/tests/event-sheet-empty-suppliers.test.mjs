import test from "node:test";
import assert from "node:assert/strict";
import {eventSheetPrintDocument} from "../public/event-seating-ui.mjs";

const event={title:"Print test",sessions:[{name:"Lunch",pax:100},{name:"Dinner",pax:150}]};
const render=(kind,supplierPlan)=>eventSheetPrintDocument(kind,event,{
 revision:1,status:"Final",plannerApproved:true,clientApproved:true,data:{supplierPlan}
});

for(const kind of ["planner","operations"]){
 test(kind+" omits an empty supplier table and keeps populated rows",()=>{
  for(const empty of [undefined,[]])assert.doesNotMatch(render(kind,empty),/Supplier coordination/);
  const filled=render(kind,[{kind:"Hire",supplier:"Test & Co"},{kind:"Ice",notes:"Use rear door"}]);
  assert.match(filled,/Supplier coordination/);
  assert.match(filled,/Test &amp; Co/);
  assert.match(filled,/Use rear door/);
 });
}
test("supplier coordination remains internal to Planner and Operations",()=>{
 for(const kind of ["venue","client","staffing"]){
  assert.doesNotMatch(render(kind,[{supplier:"Internal vendor"}]),/Internal vendor|Supplier coordination/);
 }
});
