import test from "node:test";
import assert from "node:assert/strict";
import "../public/planning-engine.mjs";
import "../public/planning-method.mjs";
import {staffingShiftSuggestion} from "../public/staffing-summary.mjs";
const M=globalThis.WeeklyMethod;
const preview=(guests,band="Regular",matrix={})=>M.previewStaffMatrix(matrix,{guests,tables:20,band});
test("legacy guest and table ratios remain unchanged",()=>{
 const rows=preview(200).rows;
 assert.equal(rows.find(x=>x.name==="Breakfast").staff,7);
 assert.equal(rows.find(x=>x.name==="Lunch buffet").staff,10);
 assert.equal(rows.find(x=>x.name==="Table service").staff,12);
 assert.equal(preview(200,"Premium").rows.find(x=>x.name==="Table service").staff,14);
});
test("bar staff bands preserve thresholds and add staff per started group above the final band",()=>{
 for(const [guests,expected] of [[250,2],[251,3],[350,3],[351,4],[450,4],[451,5]])assert.equal(preview(guests).bar,expected);
 const barBands=[{max:250,count:2},{max:350,count:3},{max:500,count:4}];
 for(const [guests,expected] of [[351,4],[500,4],[501,5],[600,5],[601,6]])assert.equal(preview(guests,"Regular",{barBands}).bar,expected);
 assert.equal(preview(451,"Regular",{barStepGuests:50}).bar,6);
 assert.throws(()=>M.cleanBarBands([{max:250,count:2},{max:200,count:3}]));
 assert.throws(()=>M.cleanBarBands([{max:250,count:2},{max:350,count:1}]));
});
test("timing suggestions respect half-hours, overnight anchors and caps without mutating allocations",()=>{
 const rule={start:"reception",end:"dessert",startOffset:-30,endOffset:0,maxMinutes:360};
 const matrix=M.cleanStaffMatrix({timingRules:{"Wine waiter":rule}});
 const event={calc:{receptionStart:"18:15",dessertEnd:"01:15"},staffing:{counts:{"Wine waiter":4}},specialShifts:[{role:"Wine waiter",start:"17:00",end:"23:00",count:4}]};
 const snapshot=JSON.stringify(event);
 const shift=staffingShiftSuggestion(M,event,"Wine waiter",4,matrix);
 assert.equal(shift.start,"17:30");assert.equal(shift.end,"23:30");
 assert.equal(staffingShiftSuggestion(M,{calc:{receptionStart:"18:00"}},"Wine waiter",4,matrix).end,"");
 assert.equal(staffingShiftSuggestion(M,event,"Wine waiter",4).end,"00:00");
 assert.throws(()=>M.cleanStaffTimingRules({"Wine waiter":{...rule,startOffset:-15}}));
 assert.equal(JSON.stringify(event),snapshot);
});
