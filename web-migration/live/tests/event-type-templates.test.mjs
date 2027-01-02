import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {EVENT_TYPES,knownEventType,suggestEventSheet} from "../public/event-sheet-templates.mjs";
const read=path=>readFileSync(new URL(path,import.meta.url),"utf8");
const sessions=[{name:"Reception",pax:120,hall:"Terrace",tables:null},{name:"Dinner",pax:120,hall:"Main Hall",tables:12}];

test("All supported event types produce editable draft itinerary and session-matched hall suggestions",()=>{
 for(const type of EVENT_TYPES){
  const d=suggestEventSheet(type,sessions,"14:00","Main Hall");
  assert.equal(d.eventType,type);
  assert.ok(d.itinerary.length>=4);
  assert.ok(d.itinerary.every(x=>x.start===""),"Planning arrival is never copied into the itinerary");
  assert.ok(d.itinerary.slice(1).every(x=>x.start===""),"no invented service times");
  assert.equal(d.hallSetup.length,2);
  assert.deepEqual(d.hallSetup.map(x=>x.session),["Reception","Dinner"]);
  assert.equal(d.hallSetup[0].hall,"Terrace");
  assert.equal(d.hallSetup[1].hall,"Main Hall");
  assert.equal(d.hallSetup[1].tables,12);
  assert.equal(d.hallSetup[0].tables,"");
  assert.ok(d.itinerary.slice(1).every(x=>x.notes===""),"suggested timeline notes are blank");
 }
 assert.equal(knownEventType("Unknown"),"Other");
});

test("Wedding, Sangeet, Gala and Corporate templates suggest different activities and setups",()=>{
 const labels=type=>suggestEventSheet(type,sessions).itinerary.map(x=>x.activity).join(" | ");
 assert.match(labels("Wedding"),/Ceremony/);
 assert.match(labels("Sangeet"),/Family performances/);
 assert.match(labels("Gala Dinner"),/Awards/);
 assert.match(labels("Corporate Event"),/keynote/);
 assert.equal(suggestEventSheet("Wedding",sessions).hallSetup[1].layout,"Round tables");
 assert.equal(suggestEventSheet("Corporate Event",sessions).hallSetup[1].layout,"Theatre");
 assert.equal(suggestEventSheet("House Party",sessions).hallSetup[1].layout,"Mixed");
});

test("Event type persists in Planning and Event Sheet with server-side validation",()=>{
 const plan=read("../public/planning.mjs"),planningServer=read("../weekly-planning.mjs"),
  api=read("../ops-core.mjs"),ui=read("../public/operations-workspaces.mjs");
 assert.match(plan,/select\("eventType","Event type"/);
 assert.match(plan,/eventType:val\(f,"eventType"\)/);
 assert.match(planningServer,/eventType:select\(x.eventType\?\?old\?\.eventType/);
 assert.match(api,/INVALID_EVENT_TYPE/);
 assert.match(ui,/data-ops-action="apply-event-template"/);
 assert.match(ui,/suggestEventSheet\(draft.eventType/);
 assert.match(ui,/readEventForm\(form\)/);
 assert.match(ui,/remove-itinerary/);
 assert.match(ui,/remove-hall/);
 assert.match(ui,/remove-supplier/);
});

test("Template application keeps PO and staffing data outside its update",()=>{
 const ui=read("../public/operations-workspaces.mjs");
 assert.match(ui,/draft\.itinerary=proposed\.itinerary;draft\.hallSetup=proposed\.hallSetup/);
 assert.doesNotMatch(ui,/draft\.bookings=proposed/);
 assert.doesNotMatch(ui,/draft\.staffing=proposed/);
});
