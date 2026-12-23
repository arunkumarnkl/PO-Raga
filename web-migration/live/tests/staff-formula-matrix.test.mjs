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
 const shift=M.configuredStaffShift(event,"Wine waiter",matrix);
 assert.equal(shift.start,"17:30");assert.equal(shift.end,"23:30");
 assert.equal(M.configuredStaffShift({calc:{receptionStart:"18:00"}},"Wine waiter",matrix).end,"");
 for(const settings of [matrix,{}]){
  const exact=staffingShiftSuggestion(M,event,"Wine waiter",4,settings);
  assert.equal(exact.start,"17:45");assert.equal(exact.end,"23:45");
 }
 assert.equal(staffingShiftSuggestion(M,{calc:{receptionStart:"18:00"}},"Wine waiter",4,matrix).end,"23:30");
 assert.throws(()=>M.cleanStaffTimingRules({"Wine waiter":{...rule,startOffset:-15}}));
 assert.equal(JSON.stringify(event),snapshot);
});

test("minimum floor staff defaults to five without changing ratios or adding a team per session",()=>{
 for(const [guests,b,l] of [[20,5,5],[50,5,5],[100,5,5],[150,5,8],[200,7,10],[300,10,15],[500,17,25]]){
  const e={sessions:[{name:"Breakfast",pax:guests},{name:"Lunch",pax:guests}],waiterShifts:[],staffing:{counts:{"Floor waiter":2}}};
  const snapshot=JSON.stringify(e),state={venues:[]},result=M.staffCalc(state,e);
  assert.deepEqual(result.rows.map(r=>r.staff),[l,b]);
  assert.equal(result.total,l*255+b*120);
  assert.equal(M.staffingSuggestions(state,e).floor.count,Math.max(b,l));
  assert.equal(JSON.stringify(e),snapshot);
 }
 assert.equal(M.staffingSuggestions({venues:[]},{sessions:[]}).floor.count,null);
});
test("minimum is configurable, validated, and applies to guest and table overrides",()=>{
 const state={venues:[{id:"v",band:"Regular"}],staffMatrix:{minimumFloorStaff:6}};
 const e={venueId:"v",sessions:[{name:"Dinner",pax:24},{name:"Breakfast",pax:20}],calc:{tableService:true,tables:2,staffRatioBreakfastGuests:"1:40",staffRatioDinnerTables:"1:2"}};
 assert.deepEqual(M.staffCalc(state,e).rows.map(r=>r.staff),[6,6]);
 assert.equal(M.cleanStaffMatrix({}).minimumFloorStaff,5);
 assert.equal(M.cleanStaffMatrix({minimumFloorStaff:"6"}).minimumFloorStaff,6);
 for(const invalid of [0,-1,1.5,1001,"bad"])assert.throws(()=>M.cleanStaffMatrix({minimumFloorStaff:invalid}));
 const plan=M.counterPlan(20,1,2,1,M.cleanStaffMatrix({minimumFloorStaff:6}));
 assert.deepEqual([plan.staff,plan.opening,plan.closing],[6,3,3]);
});
