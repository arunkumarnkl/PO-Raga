import test from "node:test";
import assert from "node:assert/strict";
import "../public/planning-engine.mjs";
import "../public/planning-method.mjs";
const M=globalThis.WeeklyMethod;
const venue={id:"v",band:"Regular",hallProfiles:[{name:"Main",band:"Premium"},{name:"Foyer",band:""}]};
const state={venues:[venue],staffMatrix:{}};
const event={venueId:"v",hall:"Foyer",sessions:[{name:"Dinner",pax:144,hall:"Main"}],calc:{tableService:true,tables:12},staffing:{counts:{"Floor waiter":9},countReview:{floor:{source:"manual"}}},waiterShifts:[{count:9,start:"16:00",end:"22:00",breakMinutes:30}]};
test("legacy table service uses primary occupied hall tier rather than venue default",()=>{
 const before=JSON.stringify(event),r=M.staffCalc(state,event);
 // The existing matrix normalizes 2/3 to 0.67 before rounding staff counts.
 assert.equal(M.cleanStaffMatrix({}).premiumRatio,0.67);
 assert.equal(r.rows[0].staff,9);assert.equal(r.rows[0].minutes,3960);
 assert.equal(r.actual,2970);assert.equal(JSON.stringify(event),before);
 assert.equal(M.staffingReviewState(event.staffing,M.staffingSuggestions(state,event).floor,"floor"),"set");
});
test("session basis applies distinct hall tiers and keeps no-override matrix output",()=>{
 const e={...event,sessions:[...event.sessions,{name:"Lunch",pax:144,hall:"Foyer"}],floorBasis:[{session:"Dinner",hall:"Main",pax:144,style:"Table service",synced:true,complete:true,hasLayout:true,tables:12},{session:"Lunch",hall:"Foyer",pax:144,style:"Table service",synced:true,complete:true,hasLayout:true,tables:12}]};
 const r=M.staffCalc(state,e);
 assert.equal(r.rows[0].staff,9);assert.equal(r.rows[1].staff,8);
 assert.equal(r.rows[1].minutes,3420);assert.equal(r.incomplete,false);
 const prior=M.staffingSuggestions({venues:[{...venue,hallProfiles:[]}]},event).floor;
 assert.equal(M.staffingReviewState({counts:{"Floor waiter":prior.count},countReview:{floor:{source:"formula",basis:prior.basis}}},M.staffingSuggestions(state,event).floor,"floor"),"stale");
});
