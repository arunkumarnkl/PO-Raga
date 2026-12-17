import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {eventSheetConflicts,eventSheetConflictSummary,eventNumberInUse} from "../event-sheet-lifecycle.mjs";
import {eventMenuSummary} from "../public/menu-event-summary.mjs";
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
 assert.match(ui,/<button type="submit" class="primary" data-ops-sync="yes"'\+finalSaveAttributes\+'>Sync &amp; Save<\/button>/);
 assert.match(ui,/const syncRequested=true/);assert.match(ui,/async function syncSavedEventInfo/);assert.doesNotMatch(ui,/without syncing|saved without changing Weekly Planning/);
 assert.match(ui,/if\(syncRequested\)\{\s*try\{\s*const result=await call\("\/api\/ops\/event-sheet\/sync","POST",\{\s*eventId:state\.eventId,expectedRevision:state\.createOptions\?\.revision,/);
 assert.match(ui,/result\.ordersNeedReview/);
 assert.match(ui,/Create Event Sheet &amp; Sync to Planning/);
 assert.match(ui,/const \{details,selection\}=newEventPackageInput\(draft,state\.createPackageMaster\);\s*const acknowledgement=await duplicateConfirmation\(details\);\s*const created=await call\("\/api\/ops\/event-sheet\/create","POST",\{\.\.\.details,\.\.\.acknowledgement\}\)/);
 assert.match(ui,/Reuse \/ Duplicate a Past Event Sheet/);
});


test("Final Event Sheet disables both remaining save buttons without disabling Draft saves",()=>{
 const ui=code("../public/operations-workspaces.mjs");
 const declaration=ui.match(/const finalSaveAttributes=([^\n]+);/);
 assert.ok(declaration,"Final save state must be explicit");
 const attrs=new Function("sheet","return "+declaration[1]);
 assert.equal(attrs({status:"Draft"}),"");
 assert.match(attrs({status:"Final"}),/^\sdisabled\b/);
 assert.match(ui,/data-ops-sync="yes"'\+finalSaveAttributes\+'>Sync &amp; Save/);
 assert.doesNotMatch(ui,/Save Event Sheet Draft \(without syncing\)/);
 assert.match(ui,/data-ops-menu-save="yes"'\+finalSaveAttributes\+'>Save menu draft/);
 assert.match(ui,/if\(state\.sheet\?\.sheet\?\.status==="Final"\)throw Error\("Final Event Sheets are locked/);
 assert.match(ui,/submitter\.disabled=kind==="event"&&state\.sheet\?\.sheet\?\.status==="Final"/);
});

function portalHandler(){
 const ui=code("../public/operations-workspaces.mjs");
 const start=ui.indexOf('   if(["client-review-create"');
 const end=ui.indexOf('   if(a==="open-local-renderer")',start);
 assert.ok(start>=0&&end>start);
 const AsyncFunction=Object.getPrototypeOf(async function(){}).constructor;
 return new AsyncFunction("a","b","state","host","window","call","clientPortalFeedback","showError","eventMenuSummary","getProfile",ui.slice(start,end));
}

function portalFixture({status="Draft",saved=true,reviewRevision=3,latestRevision=3,confirm=true,serverError="SAVE_PORTAL_PERMISSIONS_FIRST"}={}){
 const region={isConnected:true},button={disabled:false},messages=[],errors=[],calls=[],profile={id:"planner"};
 const result={ok:true,revision:latestRevision,sourceRevision:2,saved:saved?{sourceRevision:2,printApproval:false,snapshot:{sessions:[{id:"dinner",name:"Dinner"}],items:[{sessionId:"dinner",name:"Sample dish",allergens:[],mayContain:[]}]}}:null};
 const state={eventId:"test-event",sheet:{sheet:{status,revision:2}},menuApprovalReview:{id:"test-event",revision:2,result:{...result,revision:reviewRevision}}};
 const root={querySelector:()=>region,querySelectorAll:()=>[]};
 const run=()=>portalHandler()("client-review-drinks",button,state,()=>root,{confirm:message=>typeof confirm==="function"?confirm(message):confirm},async(...args)=>{calls.push(args);if(args[0].startsWith("/api/ops/menu/saved-draft?"))return result;throw Error(serverError);},(_button,message)=>messages.push(message),e=>errors.push(e.message),eventMenuSummary,()=>profile);
 return {run,button,messages,errors,calls};
}
const reads="/api/ops/menu/saved-draft?eventId=test-event&working=1",writes="/api/ops/client-review/test-event";

test("Share Portal blocks Final sheets without a request, and missing or changed menus after read-only preflight",async()=>{
 const final=portalFixture({status:"Final"});await final.run();
 assert.equal(final.calls.length,0);assert.match(final.messages.at(-1),/editable Draft Event Sheet/);assert.equal(final.button.disabled,false);
 for(const [options,expected] of [[{saved:false},/review and save the menu/],[{latestRevision:4},/saved menu has changed/]]){
  const f=portalFixture(options);await f.run();assert.deepEqual(f.calls,[[reads]]);
  assert.match(f.messages.at(-1),expected);assert.equal(f.button.disabled,false);
 }
});

test("Cancelling a portal invitation shows feedback and makes no write API call",async()=>{
 const f=portalFixture({confirm:false});await f.run();
 assert.deepEqual(f.calls,[[reads]]);
 assert.equal(f.messages.at(-1),"Cancelled. No changes made.");
 assert.equal(f.button.disabled,false);
});

test("Share Portal reports server errors inline and restores the button for retry",async()=>{
 const f=portalFixture();await f.run();
 assert.equal(f.calls.length,2);assert.deepEqual(f.calls[0],[reads]);
 assert.equal(f.calls[1][0],writes);assert.equal(f.calls[1][1],"POST");
 assert.deepEqual(f.calls[1][2],{action:"create",shareCatalogue:true,shareDrinks:true,sharePortal:true,permissions:{},sharePayments:true,sheetRevision:2,menuRevision:3});
 assert.ok(f.messages.includes("Creating client link…"));
 assert.equal(f.messages.at(-1),"Portal action failed: SAVE_PORTAL_PERMISSIONS_FIRST");
 assert.equal(f.button.disabled,false);
});

test("Declining optional payment sharing still creates a portal without payment scope",async()=>{
 const f=portalFixture({confirm:message=>!message.startsWith("Also share recorded payment balances")});await f.run();
 assert.equal(f.calls.length,2);assert.equal(f.calls[1][2].sharePayments,false);assert.equal(f.calls[1][2].sharePortal,true);assert.equal(f.button.disabled,false);
});

test("Portal feedback uses a reusable local status element and ignores detached controls",()=>{
 const ui=code("../public/operations-workspaces.mjs"),start=ui.indexOf("function clientPortalFeedback("),end=ui.indexOf("const buttons=",start);
 assert.ok(start>=0&&end>start);
 const feedback=new Function(ui.slice(start,end)+"return clientPortalFeedback;")();
 const attributes=new Map(),status={setAttribute:(k,v)=>attributes.set(k,v),hasAttribute:k=>attributes.has(k)};
 const anchor={nextElementSibling:null,after(node){this.nextElementSibling=node;}};
 let created=0;
 const button={isConnected:true,closest:()=>anchor,ownerDocument:{createElement(){created++;return status;}}};
 feedback(button,"First error");feedback(button,"Second error");
 assert.equal(created,1);
 assert.equal(anchor.nextElementSibling,status);
 assert.equal(attributes.get("role"),"status");
 assert.equal(attributes.get("aria-live"),"polite");
 assert.equal(status.textContent,"Second error");
 button.isConnected=false;feedback(button,"Detached error");
 assert.equal(status.textContent,"Second error");
});

 test("Existing duplicate event numbers do not block ID-scoped sheet updates; newly introduced duplicates remain blocked",()=>{
 const events=[{id:"a",no:"1",date:"2026-12-03"},{id:"b",no:"1",date:"2026-12-04"},{id:"c",no:"R002"}];
 const before=JSON.stringify(events);
 assert.equal(eventNumberInUse(events,events[0],"1"),false);
 assert.equal(eventNumberInUse(events,events[1]," 1 "),false);
 assert.equal(eventNumberInUse(events,events[0],"r002"),true);
 assert.equal(eventNumberInUse(events,events[2],"1"),true);
 assert.equal(eventNumberInUse(events,events[2],"r002"),false);
 assert.equal(eventNumberInUse(events,events[0],"R003"),false);
 assert.equal(eventNumberInUse(events,events[0],""),false);
 assert.equal(JSON.stringify(events),before);
 const backend=code("../weekly-planning.mjs");
 assert.match(backend,/eventNumberInUse\(rec\.data\.events,old,eventNo\)/);
 assert.match(backend,/eventNumberInUse\(rec\.data\.events,existing,txt/);
 });
