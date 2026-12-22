import test from "node:test";
import assert from "node:assert/strict";
import {counterServiceKind,refreshCounterInput,normalizeSessionService,validCounterQuantity} from "../public/session-service.mjs";
import "../public/planning-engine.mjs";
import "../public/planning-method.mjs";
import {floorSessionBasis} from "../public/event-seating.mjs";
import {eventSheetPrintDocument} from "../public/event-seating-ui.mjs";
const M=globalThis.WeeklyMethod;

test("only selected buffet, course-wise buffet, thali and live station services enable counters",()=>{
 for(const style of ["Buffet","Buffet Multi","Thali","Live Station"]){
  const field={value:""};
  refreshCounterInput(field,style);
  assert.equal(field.disabled,false,style);
  assert.equal(field.required,true,style);
  assert.equal(field.value,"1",style);
  field.value="3";refreshCounterInput(field,style);assert.equal(field.value,"3");
  refreshCounterInput(field,style,false);assert.equal(field.disabled,true);assert.equal(field.value,"3");
 }
 for(const style of ["","Plated Service","Bowl Food","Canapé","Mixed","Other"]){
  const field={value:"4"};
  refreshCounterInput(field,style);
  assert.deepEqual(field,{value:"",disabled:true,required:false});
  assert.equal(counterServiceKind(style),"");
  assert.equal(normalizeSessionService({style,counters:4}).counters,undefined);
 }
 for(const n of [0,-1,1.1,1001,"3",NaN]){assert.equal(validCounterQuantity(n),false);assert.equal(normalizeSessionService({style:"Live Station",counters:n}),null);}
 assert.equal(normalizeSessionService({style:"Live Station",counters:5}).counters,5);
 assert.equal(normalizeSessionService({style:"Live Station"},{style:"Buffet",counters:4}).counters,undefined);
});
function live(n=3,extra={}){
 const sessions=[{name:"Dinner",style:"Live Station",pax:200,counters:n}];
 const data={eventInfo:{sessions},itinerary:[{session:"Dinner",activity:"Dinner service",start:"23:00",end:"01:00"}],menus:[{session:"Dinner",course:"Single Menu",servingType:"Buffet",dishes:["A","B","C"]}]};
 return {...extra,sessions,calc:extra.calc||{},floorBasis:floorSessionBasis({sessions},data)};
}
test("Live Station uses a configurable staff-per-counter ratio independent of dish quantities and buffet floor ratios",()=>{
 const e=live();
 assert.equal(e.floorBasis[0].counterKind,"live");
 let row=M.staffCalc({venues:[]},e).rows[0];
 assert.equal(row.staff,3);assert.equal(row.minutes,360);assert.equal(row.counter.opening,0);assert.equal(row.counter.closing,0);
 assert.equal(M.staffingSuggestions({venues:[]},e).floor.count,3);
 assert.equal(M.staffCalc({venues:[],staffMatrix:{liveStationTeam:2}},e).rows[0].staff,6);
 assert.equal(M.staffCalc({venues:[]},live(4)).rows[0].staff,4);
 assert.equal(M.staffCalc({venues:[]},live(4,{calc:{counterInputs:{Dinner:{team:2}}}})).rows[0].staff,8);
 assert.throws(()=>M.cleanStaffMatrix({liveStationTeam:0}),/counter team/);
});
test("stale counter values cannot affect plated service; stale sheet edits are flagged",()=>{
 const sessions=[{name:"Dinner",pax:200,style:"Plated Service",counters:9}];
 const basis=floorSessionBasis({sessions},{eventInfo:{sessions},menus:[{session:"Dinner",course:"Main Course",servingType:"Buffet"}]});
 assert.equal(basis[0].counterKind,"");assert.equal(basis[0].counters,undefined);assert.equal(M.usesCounterStaffing(basis[0]),false);
 const event=live(2),edit={eventInfo:{sessions:[{...event.sessions[0],counters:5}]}};
 assert.equal(floorSessionBasis(event,edit)[0].synced,false);
});
test("print shows saved active counters only in the relevant meal row",()=>{
 const sessions=[{name:"Lunch",pax:100,hall:"Main",style:"Live Station",counters:3},{name:"Dinner",pax:100,hall:"Main",style:"Plated Service",counters:9}];
 const markup=eventSheetPrintDocument("planner",{sessions},{revision:1,data:{eventInfo:{sessions}}});
 assert.match(markup,/<th>Counters<\/th>/);
 assert.match(markup,/<td>Lunch<\/td><td>100<\/td><td>Main<\/td><td><\/td><td><\/td><td>3<\/td>/);
 assert.match(markup,/<td>Dinner<\/td><td>100<\/td><td>Main<\/td><td><\/td><td><\/td><td>—<\/td>/);
});

test("Other with a single buffet menu retains its counters through planning and staffing",()=>{
 const courseSelection=[{course:"Single Menu",style:"Buffet"}];
 const field={value:""};
 refreshCounterInput(field,"Other",true,courseSelection);
 assert.equal(field.value,"1");assert.equal(field.disabled,false);
 const meal={name:"Dinner",pax:200,hall:"East",style:"Other",courseSelection,counters:2};
 assert.equal(normalizeSessionService(meal).counters,2);
 const sessions=[meal],basis=floorSessionBasis({sessions},{eventInfo:{sessions}})[0];
 assert.equal(basis.counterKind,"buffet");assert.equal(basis.style,"Buffet");assert.equal(basis.counters,2);
 const plated=[{course:"Single Menu",style:"Plated Service"}];
 refreshCounterInput(field,"Other",true,plated);
 assert.equal(field.disabled,true);assert.equal(field.value,"");
 assert.equal(normalizeSessionService({...meal,courseSelection:plated},meal).counters,undefined);
 assert.equal(counterServiceKind("Other",[{course:"Starter",style:"Buffet"}]),"");
});
