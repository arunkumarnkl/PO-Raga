import test from "node:test";
import assert from "node:assert/strict";
import {alignHalls} from "../public/session-halls.mjs";
import {mergeSection} from "../event-section-progress.mjs";
import {combinedRunSheet,requiredTimeline} from "../public/run-sheet-model.mjs";
import {eventSheetPrintDocument,eventSectionPrintDocument} from "../public/event-seating-ui.mjs";
const sessions=["Dinner","Lunch"].map(name=>({name,pax:150,hall:"Oak",pack:"Full"}));
const event={id:"e",sessions,hall:"Main"};
const row=(kind,session="Dinner",course="")=>({session,hall:"Oak",activity:kind==="bar"?"Bar service":(course||session)+" service",timingLink:JSON.stringify([kind,session,course]),start:"18:00",end:"21:00",notes:"Keep chilled"});
const previous={eventInfo:{sessions},itinerary:[row("meal"),row("course","Dinner","Dessert"),row("bar"),{...row("bar","Lunch"),hidden:true},{activity:"Photos",session:"Dinner",hall:"Foyer"}],
 hallSetup:[{session:"Dinner",hall:"Oak",setupText:"Long tables"},{session:"Dinner",hall:"Terrace",notes:"Extra space"}],
 seating:[{session:"Dinner",hall:"Oak",id:"a",requirements:[{seat:2}]}],floorFixtures:[{session:"Dinner",hall:"Oak",id:"f"}]};
const updated=[{...sessions[0],hall:"Cedar",pax:250},{...sessions[1],hall:"Pine"}];
test("Scoped meal autosave carries only the selected hall through retained sheet data",()=>{
 const current=mergeSection(previous,{eventInfo:{sessions:updated},itinerary:[]},"sessions","Dinner",event);
 const saved=alignHalls(current,previous,event);
 assert.deepEqual(saved.itinerary.map(r=>r.hall),["Cedar","Cedar","Cedar","Oak","Foyer"]);
 assert.equal(saved.itinerary[3].hidden,false);
 assert.deepEqual(saved.hallSetup.map(r=>r.hall),["Cedar","Terrace"]);
 assert.equal(saved.hallSetup[0].setupText,"Long tables");
 assert.equal(saved.seating[0].hall,"Cedar");assert.equal(saved.floorFixtures[0].hall,"Cedar");
 assert.deepEqual(saved.seating[0].requirements,previous.seating[0].requirements);
 assert.equal(saved.eventInfo.sessions[0].pax,250);assert.equal(saved.eventInfo.sessions[1].pax,150);
 assert.deepEqual(alignHalls(saved,saved,event),saved);
 assert.equal(previous.itinerary[3].hidden,true);assert.equal(previous.hallSetup[0].hall,"Oak");
});
test("Draft prints repair stale inherited halls, archived and signed records retain original rooms",()=>{
 const data={eventInfo:{sessions:[updated[0]]},itinerary:[row("meal")],hallSetup:[previous.hallSetup[0]]};
 const draft={status:"Draft",revision:1,data};
 for(const kind of ["planner","venue","operations","client"]){
  const html=eventSheetPrintDocument(kind,event,draft);
  assert.match(html,/Dinner \/ Cedar/);assert.doesNotMatch(html,/\bOak\b/);
 }
 assert.doesNotMatch(eventSectionPrintDocument("hall-setup",event,draft),/\bOak\b/);
 for(const lock of [{archive:{}},{plannerApproved:true},{clientApproved:true},{status:"Final"}]){
  assert.equal(combinedRunSheet(event,{...draft,...lock}).rows[0].hall,"Oak");
 }
 assert.equal(data.itinerary[0].hall,"Oak");
});
test("Default hall, cleared overrides, course and bar timings follow their own session",()=>{
 const next={eventInfo:{hall:"Ballroom",sessions:[{...sessions[0],hall:""},sessions[1]]},customMealTimings:[row("meal")],barSessionTimings:[row("bar"),row("bar","Lunch")]};
 const saved=alignHalls(next,{},event);
 assert.equal(saved.customMealTimings[0].hall,"Ballroom");
 assert.deepEqual(saved.barSessionTimings.map(r=>r.hall),["Ballroom","Oak"]);
 const timeline=requiredTimeline([row("meal"),row("course","Dinner","Cake"),row("bar")],updated,{barChoices:{Dinner:"yes",Lunch:"no"}});
 assert.ok(timeline.filter(x=>x.session==="Dinner").every(x=>x.hall==="Cedar"));
 assert.equal(timeline.find(x=>x.activity==="Bar last orders").hall,"Cedar");
});
test("A second event, ambiguous meals and custom tasks cannot inherit an unrelated edit",()=>{
 for(const meals of [[updated[1]],[updated[0],{...updated[0],name:" DINNER ",hall:"Suite"}]]){
  const next=alignHalls({...previous,eventInfo:{sessions:meals}},previous,event);
  assert.deepEqual(next.itinerary.slice(0,3),previous.itinerary.slice(0,3));
  assert.deepEqual(next.hallSetup,previous.hallSetup);
 }
});
