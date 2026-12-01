import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {eventSheetConflicts,eventSheetConflictSummary} from "../event-sheet-lifecycle.mjs";
import {reuseEventSheetSections,REUSABLE_SHEET_SECTIONS} from "../public/event-sheet-templates.mjs";
const code=name=>readFileSync(new URL(name,import.meta.url),"utf8");

const existing=[
 {id:"ev-1",date:"2026-12-12",venueId:"venue-a",no:"R001",title:"Wedding",
  sessions:[{name:"Dinner",pax:220,hall:"Grand Ballroom"},{name:"Reception",pax:240,hall:"Terrace"}]},
 {id:"ev-2",date:"2026-12-12",venueId:"venue-b",title:"Other venue",sessions:[{name:"Dinner",pax:120,hall:"Grand Ballroom"}]},
 {id:"ev-3",date:"2026-12-13",venueId:"venue-a",title:"Different date",sessions:[{name:"Dinner",pax:120,hall:"Grand Ballroom"}]}
];

test("Same venue/date and overlapping session/hall generates a high-priority duplicate alert",()=>{
 const input={date:"2026-12-12",venueId:"venue-a",sessions:[{name:" dinner ",pax:200,hall:"Grand Ballroom"}]};
 const conflicts=eventSheetConflicts(existing,input,{canView:()=>true});
 assert.equal(conflicts.length,1);
 assert.equal(conflicts[0].kind,"SESSION_OVERLAP");
 assert.deepEqual(conflicts[0].overlappingSessions,[" dinner "]);
 assert.match(eventSheetConflictSummary(conflicts),/venue, date and one or more meal sessions/);
});

test("Same venue/date but separate confirmed hall receives a lower-severity warning, not invented overlap",()=>{
 const input={date:"2026-12-12",venueId:"venue-a",sessions:[{name:"Dinner",pax:40,hall:"Private Lounge"}]};
 const conflicts=eventSheetConflicts(existing,input,{canView:()=>true});
 assert.equal(conflicts.length,1);
 assert.equal(conflicts[0].kind,"SAME_VENUE_DATE");
 assert.equal(conflicts[0].level,"notice");
});

test("Cross-planner duplicate warning exposes no other planner's identifiers or guest counts",()=>{
 const input={date:"2026-12-12",venueId:"venue-a",sessions:[{name:"Dinner",pax:250,hall:"Grand Ballroom"}]};
 const conflicts=eventSheetConflicts(existing,input,{canView:()=>false});
 assert.equal(conflicts[0].restricted,true);
 assert.equal(conflicts[0].eventId,undefined);
 assert.equal(conflicts[0].eventNo,undefined);
 assert.equal(conflicts[0].overlappingSessions,undefined);
 assert.ok(!JSON.stringify(conflicts).includes("R001"));
});

test("Editing an existing event excludes itself from duplicate analysis",()=>{
 const input={date:"2026-12-12",venueId:"venue-a",sessions:[{name:"Dinner",hall:"Grand Ballroom"}]};
 assert.deepEqual(eventSheetConflicts(existing,input,{excludeId:"ev-1"}),[]);
});

test("Past Event Sheet reuse only copies chosen structures without client identity, bookings or guest counts",()=>{
 const source={
  brideName:"Previous Bride",groomName:"Previous Groom",clientApprovalEvidence:"Old approval",
  clientMenu:{status:"Finalised",reference:"old-client-link"},
  eventInfo:{date:"2024-04-01",eventNo:"OLD",sessions:[{name:"Dinner",pax:450}]},
  itinerary:[{start:"15:00",end:"16:00",activity:"Guest arrival",session:"Reception",hall:"Old Hall",team:"Operations",notes:"Old client details"}],
  hallSetup:[{session:"Dinner",hall:"Old Hall",tables:36,layout:"Round tables",stage:"DJ",equipment:"Stage",seating:"VIP"}],
  supplierPlan:[{kind:"CCLG",supplier:"Old Vendor",status:"Confirmed",arrival:"10:00",collection:"23:30",contact:"Private Number"}],
  menus:[{session:"Dinner",course:"Main Course",time:"19:00",servingType:"Buffet",dishes:["Paneer"]}],
  tasting:{status:"Finalised",clientNotes:"Private feedback"}
 };
 const current={brideName:"Current Bride",eventInfo:{date:"2026-12-12",sessions:[{name:"Dinner",pax:120}]},
  clientMenu:{status:"Planner verified",notes:"Current client"},tasting:{status:"Booked"}};
 const copy=reuseEventSheetSections(source,current,REUSABLE_SHEET_SECTIONS.map(x=>x.key));
 assert.equal(copy.brideName,"Current Bride");
 assert.equal(copy.eventInfo.sessions[0].pax,120);
 assert.equal(copy.clientMenu.status,"Planner verified");
 assert.equal(copy.tasting.status,"Booked");
 assert.equal(copy.clientApprovalEvidence,undefined);
 assert.equal(copy.itinerary[0].start,"");
 assert.equal(copy.itinerary[0].end,"");
 assert.equal(copy.itinerary[0].hall,"");
 assert.equal(copy.hallSetup[0].tables,"");
 assert.equal(copy.supplierPlan[0].supplier,"");
 assert.equal(copy.supplierPlan[0].contact,"");
 assert.equal(copy.supplierPlan[0].status,"To confirm");
 assert.equal(copy.menus[0].time,"");
 assert.equal(copy.menus[0].dishes[0],"Paneer");
 assert.equal(source.supplierPlan[0].supplier,"Old Vendor");
});

test("Selecting only one reusable section preserves the current other sections",()=>{
 const old={itinerary:[{activity:"Welcome"}],menus:[{session:"Lunch",course:"Starter",dishes:["Soup"]}]};
 const current={menus:[{session:"Dinner",course:"Dessert",dishes:["Cake"]}],itinerary:[]};
 const out=reuseEventSheetSections(old,current,["itinerary"]);
 assert.equal(out.menus[0].dishes[0],"Cake");
 assert.equal(out.itinerary[0].activity,"Welcome");
 assert.throws(()=>reuseEventSheetSections(old,current,["clientApprovalEvidence"]),/INVALID_REUSE_SECTION/);
});

test("New Event Sheets write canonical weekly planning state and enforce acknowledgement",()=>{
 const backend=code("../weekly-planning.mjs"),ops=code("../ops-core.mjs");
 assert.match(backend,/export async function createPlanningEventFromSheet/);
 assert.match(backend,/data\.events=\[\.\.\.data\.events,next\]/);
 assert.match(backend,/POTENTIAL_DUPLICATE_EVENT/);
 assert.match(backend,/stateWrite\(db,rec,JSON\.stringify\(data\),session\.id\)/);
 assert.match(ops,/path==="\/api\/ops\/event-sheet\/create"/);
 assert.match(ops,/path==="\/api\/ops\/event-sheet\/duplicate-check"/);
 assert.match(ops,/path==="\/api\/ops\/event-sheet\/copy-sources"/);
});

test("Editable event guest counts and sessions are revision-safe and trigger PO review",()=>{
 const backend=code("../weekly-planning.mjs"),ui=code("../public/operations-workspaces.mjs");
 assert.match(backend,/export async function syncPlanningEventFromSheet/);
 assert.match(backend,/PLANNING_REVISION_CONFLICT/);
 assert.match(backend,/E\.markChange\(next,true\)/);
 assert.match(backend,/next\.readyRevision=0/);
 assert.match(ui,/name="eventSessionPax"/);
 assert.match(ui,/name="eventSessionName"/);
 assert.match(ui,/\["add-event-session","\+ Add meal \/ session"/);
 assert.match(ui,/<button type="submit" class="primary" data-ops-sync="yes">Save Event Sheet<\/button>/);
 assert.match(ui,/const syncRequested=ev\.submitter\?\.dataset\?\.opsSync==="yes"/);
 assert.match(ui,/if\(syncRequested\)\{\s*try\{\s*const result=await call\("\/api\/ops\/event-sheet\/sync","POST",\{\s*eventId:state\.eventId,expectedRevision:state\.createOptions\?\.revision,/);
 assert.match(ui,/result\.ordersNeedReview/);
 assert.match(ui,/Create Event Sheet &amp; Sync to Planning/);
 assert.match(ui,/duplicateConfirmation\(draft\)/);
 assert.match(ui,/Reuse \/ Duplicate a Past Event Sheet/);
});
