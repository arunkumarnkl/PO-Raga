import test from "node:test";
import assert from "node:assert/strict";
import {eventGroups,eventGroupFor,renderRagaHub,eventWorkspaceSummary,eventSectionCompletion} from "../public/raga-hub.mjs";

test("Event Sheet has five distinct navigation groups",()=>{
 assert.deepEqual(eventGroups.map(([key])=>key),["overview","details","menu","operations","finance"]);
 assert.equal(new Set(eventGroups.map(([key])=>key)).size,eventGroups.length);
 for(const key of ["menu","drinks","client","tasting","client-portal","personalisation"])assert.equal(eventGroupFor(key),"menu");
 for(const key of ["details","itinerary","setup","floor"])assert.equal(eventGroupFor(key),"details");
 assert.equal(eventGroupFor("finance"),"finance");
 assert.equal(eventGroupFor("hub-overview"),"overview");
 assert.equal(eventGroupFor("staffing"),"operations");
});

test("The daily Hub removes the obsolete shortcut panel",()=>{
 const calls=[],home={toggleAttribute:(...args)=>calls.push(args),querySelector:()=>({remove:()=>calls.push(["removed"])})};
 renderRagaHub(home,{role:"Admin"});renderRagaHub(home,null);renderRagaHub(null,null);
 assert.deepEqual(calls,[["data-raga-hub",true],["removed"],["data-raga-hub",false],["removed"]]);
});

test("Shared event heading uses authorised event details and preserves distinct sessions",()=>{
 const summary=eventWorkspaceSummary({id:"e1",no:"EV-1",title:"Wedding",venue:"Hall",planner:"Planner",sessions:[{name:"Lunch",pax:100},{name:"Dinner",pax:150},{name:"Dinner",pax:150}]},{bookingCode:"B-1"},{status:"Draft"});
 assert.deepEqual(summary,{title:"Wedding",number:"B-1",date:"Not set",venue:"Hall",guests:"150 peak",planner:"Planner",status:"Draft",sessions:["Lunch","Dinner"]});
 assert.equal(eventWorkspaceSummary({id:"e2"}).guests,"Not set");
});

test("Event Sheet sections follow the five-group mapping and count saved completion",()=>{
 const mapping={details:["information","sessions","itinerary","setup","floor"],menu:["food","drinks","summary","tasting","dietary","personalisation","client"],operations:["staffing","orders","kitchen","suppliers"],overview:["hub-overview","approval-department-handover"],finance:["finance"]};
 for(const [group,sections] of Object.entries(mapping))for(const section of sections)assert.equal(eventGroupFor(section),group,section);
 assert.deepEqual(eventSectionCompletion("details",[{id:"information",status:"Complete"},{id:"sessions",status:"Pending"},{id:"food",status:"Complete"}]),{complete:1,total:2,label:"1/2 complete"});
 assert.equal(eventSectionCompletion("finance",[]).label,"Not assessed");
});
