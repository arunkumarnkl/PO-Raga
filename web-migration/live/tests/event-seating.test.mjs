import test from "node:test";
import assert from "node:assert/strict";
import {eventMenuSummary,resolveEventMenuSummary} from "../public/menu-event-summary.mjs";
import {validateSeating,seatingReport,dietaryTotals,defaultLayout,withoutGuestNames,generateSessionTables,validateFloorFixtures} from "../public/event-seating.mjs";
import {seatingPrintDocument,seatingPrintControls,eventSheetPrintDocument,eventSectionPrintDocument,renderSeatingEditor} from "../public/event-seating-ui.mjs";
const sessions=[{name:"Dinner",hall:"Hall A"},{name:"Lunch",hall:"Hall B"}];
const row={id:"table-1",session:"Dinner",hall:"Hall A",number:"1",capacity:8,requirements:[{seat:0,diet:"Vegan",allergy:"",notes:""},{seat:2,diet:"",allergy:"Nut",notes:"<script>unsafe</script>"}]};
test("valid seat, whole table, renumber and no double counting",()=>{assert.ok(validateSeating([row],sessions));assert.equal(seatingReport([row])[0].affected,8);assert.ok(validateSeating([{...row,number:"Top"}],sessions));});
test("reject duplicate table or seat, out-of-range seat and unknown meal/hall",()=>{assert.equal(validateSeating([row,{...row,id:"table-2"}],sessions),false);assert.equal(validateSeating([{...row,capacity:1}],sessions),false);assert.equal(validateSeating([{...row,hall:"Other"}],sessions),false);assert.equal(validateSeating([{...row,requirements:[...row.requirements,row.requirements[1]]}],sessions),false);});
test("report is escaped, draft marked, numbers disclose no allergies",()=>{const event={id:"a",date:"2026-11-26",venue:"Venue"},sheet={revision:2,status:"Draft"};const report=seatingPrintDocument("report",[row],event,sheet);assert.match(report,/DRAFT/);assert.ok(!report.includes("<script>"));assert.match(report,/&lt;script&gt;/);const numbers=seatingPrintDocument("numbers",[row],event,sheet);assert.ok(!numbers.includes("Nut"));assert.ok(!numbers.includes("Vegan"));assert.throws(()=>seatingPrintDocument("labels",[row],event,sheet,JSON.stringify(["Lunch","Hall B"])));});

test("layout and optional names are validated and removed from kitchen projection",()=>{const t={...row,layout:{x:120,y:400,rotation:45,shape:"rectangle"},requirements:[row.requirements[0],{...row.requirements[1],guestName:"Guest A"}]};assert.ok(validateSeating([t],sessions));assert.equal(validateSeating([{...t,layout:{...t.layout,x:-1}}],sessions),false);assert.equal(withoutGuestNames([t])[0].requirements[1].guestName,undefined);assert.equal(defaultLayout(0,1).x,500);});
test("category counts deduplicate overlapping instructions; floor print hides names and allergy details",()=>{const t={...row,requirements:[row.requirements[0],{...row.requirements[1],diet:"Vegan; Vegetarian",guestName:"Guest A"}]};assert.deepEqual(dietaryTotals([t]),[{label:"Vegan",count:8},{label:"Vegetarian",count:1}]);const e={id:"x"},s={revision:1,status:"Final"};const floor=seatingPrintDocument("floor",[t],e,s);assert.match(floor,/<svg/);assert.ok(!floor.includes("Guest A")&&!floor.includes("Nut")&&!floor.includes("Vegan"));assert.ok(seatingPrintDocument("report",[t],e,s,"","",true).includes("Guest A"));assert.ok(!seatingPrintDocument("labels",[t],e,s,"","",true).includes("Guest A"));});

test("Event Sheet versions exclude finance, client/venue do not show internal staffing/supplier notes, preliminary ops limited",()=>{const event={id:"e",no:"E1",date:"2026-12-01",venue:"Hall",sessions:[{name:"Dinner",pax:80,hall:"Hall A"}]},sheet={revision:2,status:"Draft",data:{financeNotes:"SECRET_FINANCE",staffingNotes:"PRIVATE_STAFF",supplierPlan:[{supplier:"PRIVATE_SUPPLIER"}],menus:[{session:"Dinner",dishes:["DISH_X"]}],hallSetup:[{session:"Dinner",equipment:"SETUP_X"}],seating:[row],itinerary:[{activity:"ITIN_X"}]}};for(const k of ["planner","client","venue","operations"]){const h=eventSheetPrintDocument(k,event,sheet);assert.doesNotMatch(h,/SECRET_FINANCE/);assert.match(h,/ITIN_X/);if(k!=="planner")assert.doesNotMatch(h,/PRIVATE_STAFF|PRIVATE_SUPPLIER/);if(k==="operations")assert.doesNotMatch(h,/DISH_X|SETUP_X|<svg/);}assert.throws(()=>eventSheetPrintDocument("staffing",event,sheet),/approval/);const h=eventSheetPrintDocument("staffing",event,{...sheet,status:"Final",plannerApproved:true,clientApproved:true});assert.match(h,/DISH_X/);assert.doesNotMatch(h,/<svg/);assert.match(h,/Floor Plan — separate document/);assert.match(h,/SETUP_X/);assert.doesNotMatch(h,/SECRET_FINANCE|PRIVATE_SUPPLIER|Nut/);assert.match(seatingPrintControls([]),/Print Floor Plan/);assert.match(seatingPrintControls([]),/disabled/);});

test("Separate hall setup and drinks package PDFs use session-wise saved data",()=>{const e={id:"e",sessions:[{name:"Breakfast",hall:"A",pax:100,pack:"Full"},{name:"Lunch",hall:"B",pax:120,pack:"Table Only"},{name:"Dinner",hall:"B",pax:120,pack:"No"}]},s={revision:3,status:"Draft",data:{hallSetup:[{session:"Lunch",hall:"B",equipment:"Buffet tables"}],financeNotes:"PRIVATE_COST"}};assert.match(eventSectionPrintDocument("hall-setup",e,s),/Buffet tables/);const h=eventSectionPrintDocument("drinks-package",e,s);assert.match(h,/data-bar-service-table/);assert.match(h,/Table Only/);assert.doesNotMatch(h,/PRIVATE_COST/);assert.throws(()=>eventSectionPrintDocument("drinks-package",e,{revision:0}),/Save/);});

test("Floor plan keeps table controls visible and dietary instructions collapsed by default",()=>{const html=renderSeatingEditor({sessions},[row]);assert.match(html,/<details data-seat-dietary><summary>Dietary instructions<\/summary>/);assert.doesNotMatch(html,/<details data-seat-dietary[^>]*\bopen\b/);assert.ok(html.indexOf('data-seat-field="capacity"')<html.indexOf('<details data-seat-dietary>'));assert.ok(html.indexOf('data-ops-action="seating-add-requirement"')<html.indexOf('</details>'));assert.ok(html.indexOf('data-ops-action="seating-duplicate-table"')<html.indexOf('<details data-seat-dietary>'));assert.match(html,/Allergy details/);});

test("Compact floor controls keep all table actions together and preserve every dietary input",()=>{const html=renderSeatingEditor({sessions},[row]);assert.match(html,/class="ops-work-fields ops-seat-primary"/);assert.match(html,/class="ops-seat-floor-controls"/);assert.match(html,/class="ops-work-grid ops-seat-diet-grid"/);for(const k of ["scope","number","capacity","shape","seat","guestName","diet","allergy","notes"])assert.ok(html.includes('data-seat-field="'+k+'"'));assert.match(html,/aria-label="Remove dietary requirement"/);assert.doesNotMatch(html,/<details data-seat-dietary[^>]*\bopen\b/);});

test("Two-column floor-plan table list retains row order and independent collapsed dietary details",()=>{const html=renderSeatingEditor({sessions},[row,{...row,id:"table-2",number:"2"}]);assert.match(html,/<div class="ops-seat-table-list"><fieldset/);assert.ok(html.indexOf('data-seat-table="table-1"')<html.indexOf('data-seat-table="table-2"'));assert.equal((html.match(/<details data-seat-dietary>/g)||[]).length,2);assert.doesNotMatch(html,/<details data-seat-dietary[^>]*\bopen\b/);assert.match(html,/<\/fieldset><\/div><div class="ops-work-actions ops-seat-add-actions">/);});

test("Event Sheet prints the same revision-linked dish and meal allergen summary without embedded floor plan",()=>{
 const e={id:"e",sessions:[{name:"Dinner"}]},snapshot={sessions:[{id:"d",name:"Dinner",serviceMode:"Buffet",time:"18:00"}],items:[{sessionId:"d",name:"Sample dish",allergens:["Milk"],mayContain:["Sesame"],dietaryType:"vegetarian",menuCourse:"Starter"}]};
 const sheet={revision:2,status:"Final",plannerApproved:true,clientApproved:true,data:{seating:[row]},menuReview:{ok:true,locked:true,approvalStatus:"Final",sourceRevision:2,revision:3,saved:{sourceRevision:2,printApproval:false,snapshot}}};
 for(const k of ["planner","client","operations","staffing"]){const h=eventSheetPrintDocument(k,e,sheet);assert.match(h,/Menu &amp; Allergen Summary/);assert.match(h,/Sample dish/);assert.match(h,/Declared: Milk/);assert.match(h,/May contain: Sesame/);assert.match(h,/Meal-wise consolidated declarations/);assert.doesNotMatch(h,/<svg/);}
 const stale=eventSheetPrintDocument("planner",e,{...sheet,menuReview:{...sheet.menuReview,sourceRevision:1}});assert.doesNotMatch(stale,/Sample dish/);assert.match(stale,/summary unavailable/);
 assert.doesNotMatch(eventSheetPrintDocument("operations",e,{...sheet,status:"Draft"}),/Sample dish/);
});

test("Session-wise package lists deduplicate labels and do not show other session choices",()=>{
 const e={id:"e",sessions:[{name:"Lunch",pax:100},{name:"Dinner",pax:200}]},sheet={revision:1,status:"Draft",data:{approvedDrinksPackages:[{name:"Diamond",sessions:["Dinner"],items:[{group:"Beer",label:"Peroni"},{group:"Beer",label:"Peroni"}]}],hallSetup:[{session:"",activity:"Stage rehearsal",notes:"Check microphones"}],supplierPlan:[{kind:"DJ",supplier:"Example DJ",contact:"Contact",phone:"01234 567890",email:"dj@example.invalid"}]}};
 const h=eventSheetPrintDocument("planner",e,sheet);assert.match(h,/Stage rehearsal/);assert.match(h,/Check microphones/);assert.match(h,/Example DJ/);assert.match(h,/01234 567890/);assert.equal((h.match(/Peroni/g)||[]).length,1);
 assert.match(h,/Lunch[^]*No approved item list recorded[^]*Dinner[^]*Peroni/);
 const client=eventSheetPrintDocument("client",e,sheet);assert.doesNotMatch(client,/dj@example.invalid/);
 assert.match(eventSectionPrintDocument("hall-setup",e,sheet),/Stage rehearsal/);
});
test("Reference Event Sheet tables preserve recipient-specific content and print colours",()=>{
 const e={id:"e",no:"EV-101",sessions:[{name:"Dinner",pax:200}]},sheet={revision:1,status:"Draft",data:{staffingBriefing:"Briefing",supplierPlan:[{kind:"DJ",supplier:"Private supplier"}],specialRequests:"Verify ingredients"}};
 const h=eventSheetPrintDocument("planner",e,sheet);
 for(const c of ["event-heading","event-overview","event-itinerary","event-setup","event-food","event-menu-summary","event-drinks","event-staffing","event-supplier","event-notes"])assert.match(h,new RegExp('class="'+c+'(?: |")'));
 assert.match(h,/print-color-adjust:exact/);assert.match(h,/DRAFT \/ UNDER REVIEW/);assert.doesNotMatch(h,/<svg/);
 const client=eventSheetPrintDocument("client",e,sheet);assert.doesNotMatch(client,/Private supplier|Briefing/);
 assert.match(eventSectionPrintDocument("hall-setup",e,sheet),/class="event-setup"/);
});

test("Event Sheet and standalone section prints keep content white and colour limited to headings",()=>{
 const e={id:"e",sessions:[{name:"Dinner",pax:100}]},sheet={revision:1,status:"Draft",data:{staffingBriefing:"Briefing"}};
 for(const h of [eventSheetPrintDocument("planner",e,sheet),eventSectionPrintDocument("drinks-package",e,sheet),eventSectionPrintDocument("hall-setup",e,sheet)]){
  assert.match(h,/body\{[^}]*background:#fff/);assert.match(h,/section\{[^}]*background:#fff/);assert.match(h,/tbody tr,tbody td\{background:#fff;color:#111\}/);assert.match(h,/\.event-heading\{background:#fff/);assert.match(h,/\.event-heading h1\{background:#d5c5a0/);assert.match(h,/\.event-note-box\{background:#fff/);assert.match(h,/\.ops-inline-meal-total\{background:#fff/);assert.match(h,/h2\{[^}]*background:var\(--section-ink\)/);assert.doesNotMatch(h,/tbody tr:nth-child\(even\)\{background:/);
 }
});


test("Current source preview restores draft Event Sheet allergen details without impersonating approval",async()=>{
 const fresh={"readyForDesignerDraft":true,"printApproval":false,"issues":[],"source":{"saved":true,"revision":4},"snapshot":{"format":"ragasaan-event-v2","sessions":[{"id":"l","name":"Lunch","serviceMode":"Buffet","time":"12:00"}],"items":[{"id":"d","sessionId":"l","name":"Sample dish","allergens":["Milk"],"mayContain":["Sesame"],"dietaryType":"vegetarian","menuCourse":"Other"}]}};
 const stale={ok:true,revision:8,sourceRevision:4,stale:true,saved:null};
 const preview=await resolveEventMenuSummary(async()=>fresh,"e",4,stale,{allowSourcePreview:true});
 assert.equal(eventMenuSummary(preview,4).state,"preview");
 const event={id:"e",sessions:[{name:"Lunch"}]},sheet={revision:4,status:"Draft",data:{},menuReview:preview};
 const draft=eventSheetPrintDocument("planner",event,sheet);
 assert.match(draft,/Sample dish/);assert.match(draft,/Declared: Milk/);assert.match(draft,/May contain: Sesame/);assert.match(draft,/DRAFT SOURCE PREVIEW/);
 const final=eventSheetPrintDocument("planner",event,{...sheet,status:"Final",plannerApproved:true,clientApproved:true});
 assert.doesNotMatch(final,/Sample dish/);assert.match(final,/summary unavailable/);
 assert.equal(await resolveEventMenuSummary(()=>{throw Error("Must not fetch");},"e",4,stale),stale);
 await assert.rejects(resolveEventMenuSummary(async()=>({...fresh,source:{saved:true,revision:3}}),"e",4,stale,{allowSourcePreview:true}),/revision changed/);
});


test("Floor Plan Studio generates exact capacity per session without replacing manually arranged tables",()=>{
 const sessions=[{name:"Lunch",pax:23,hall:"A"},{name:"Dinner",pax:100,hall:"A"}];let n=0;const id=()=>"auto-"+(++n);
 let tables=generateSessionTables([],sessions,"Lunch","A",10,"round",id);
 assert.equal(tables.length,3);assert.equal(tables.reduce((sum,t)=>sum+t.capacity,0),23);tables[0].layout.x=555;
 tables=generateSessionTables(tables,sessions,"Dinner","A",10,"rectangle",id);
 assert.equal(tables.length,13);assert.equal(tables[0].layout.x,555);assert.ok(validateSeating(tables,sessions));
 assert.deepEqual(generateSessionTables(tables,sessions,"Lunch","A",10,"round",id),tables);
 assert.throws(()=>generateSessionTables(tables,sessions,"Missing","A",10,"round",id),/guest count/);
});


test("Floor layout objects validate by session and appear in saved floor plan print",()=>{
 const sessions=[{name:"Dinner",hall:"A"}],stage={id:"stage-1",session:"Dinner",hall:"A",type:"Stage",label:"Wedding Stage",x:500,y:100,width:300,height:70,rotation:0};
 assert.ok(validateFloorFixtures([stage],sessions));assert.equal(validateFloorFixtures([{...stage,hall:"B"}],sessions),false);assert.equal(validateFloorFixtures([stage,stage],sessions),false);assert.equal(validateFloorFixtures([{...stage,width:1000}],sessions),false);
 const sheet={revision:2,status:"Draft",data:{floorFixtures:[stage]}};
 const printed=seatingPrintDocument("floor",[],{id:"e",venue:"Sample venue",date:"2026-12-05"},sheet,JSON.stringify(["Dinner","A"]));
 assert.match(printed,/Wedding Stage/);assert.match(printed,/DRAFT — NOT APPROVED FOR SERVICE/);
});

test("Reference planner PDF includes Office to Arrange and compact run sheet without exposing allocations to recipients",()=>{
 const e={id:"e",no:"E1",venue:"Venue",sessions:[{name:"Lunch",pax:100}],officeBookings:[{type:"Drinks PO",supplier:"Assigned supplier",status:"To order"}]};
 const s={revision:1,status:"Draft",data:{itinerary:[{start:"12:00",end:"13:00",activity:"Lunch",team:"Floor",notes:"Prepare tables"}]}};
 const h=eventSheetPrintDocument("planner",e,s);
 assert.match(h,/class="reference-overview"/);assert.match(h,/Office to Arrange/);assert.match(h,/Assigned supplier/);assert.match(h,/Ownership \/ Instructions/);assert.match(h,/Prepare tables/);assert.match(h,/background:#d5c5a0/);
 assert.doesNotMatch(eventSheetPrintDocument("client",e,s),/Assigned supplier|Office to Arrange|Prepare tables/);
});

test("Live Event Sheet preview uses current values but cannot imply approval or print",async()=>{
 const {eventSheetPreviewDocument}=await import("../public/event-seating-ui.mjs");
 const event={id:"e",title:"Old name",sessions:[{name:"Dinner",pax:100}]};
 const saved={revision:4,status:"Final",plannerApproved:true,clientApproved:true,data:{eventInfo:{title:"Old name"}}};
 const live=eventSheetPreviewDocument(event,saved,{eventInfo:{title:"Edited <event>",sessions:[{name:"Dinner",pax:200,style:"Buffet",counters:2}]}});
 assert.match(live,/Edited &lt;event&gt;/);assert.match(live,/LIVE REFERENCE PREVIEW/);assert.match(live,/Saved revision 4/);
 assert.doesNotMatch(live,/FINAL — approved Event Sheet|id="print-event-sheet"/);
 assert.match(live,/default-src 'none'/);
 assert.match(live,/href="\/event-sheet-reference\.css"/);assert.doesNotMatch(live,/<style>|<script|unsafe-inline|\sstyle="/);
 assert.match(eventSheetPreviewDocument(event,{data:{}},{eventInfo:{title:"New event"}}),/Not yet saved/);
 assert.match(eventSheetPrintDocument("planner",event,saved),/FINAL — approved Event Sheet/);
 assert.equal(saved.data.eventInfo.title,"Old name");
});

test("Live package preview reflects draft choices, removals and item names without changing saved documents", async()=>{
 const {eventSheetPreviewDocument}=await import("../public/event-seating-ui.mjs");
 const sessions=[{name:"Dinner",pax:120,hall:"Main",pack:"No drinks"}],event={id:"preview",sessions};
 const saved={revision:3,status:"Draft",data:{eventInfo:{sessions},approvedDrinksPackages:[{name:"Existing package",packageId:"old",sessions:["Dinner"],items:[{group:"Soft drinks",label:"Old cola"}]}]}};
 const live={eventInfo:{sessions}};
 const rows=[{session:"Dinner",name:"New package",status:"Draft — not approved",shared:[],labels:[{name:"Soft drinks",value:"New lemonade"}],tableItems:[]}];
 const preview=eventSheetPreviewDocument(event,saved,live,"",rows);
 assert.match(preview,/New package · Draft — not approved/);
 assert.match(preview,/New lemonade/);
 assert.doesNotMatch(preview,/Existing package|Old cola/);
 const removed=eventSheetPreviewDocument(event,saved,live,"",[{session:"Dinner",name:"No Drinks",status:"Changes — approval required",labels:[],tableItems:[]}]);
 assert.match(removed,/No Drinks · Changes — approval required/);
 assert.doesNotMatch(removed,/Existing package|Old cola|New lemonade/);
 const issued=eventSheetPrintDocument("planner",event,saved,{previewDrinks:rows});
 assert.match(issued,/Existing package/);assert.doesNotMatch(issued,/New package|New lemonade/);
 assert.match(eventSheetPreviewDocument(event,saved,null,"",rows),/Existing package/);
 assert.equal(saved.data.approvedDrinksPackages[0].name,"Existing package");
});
