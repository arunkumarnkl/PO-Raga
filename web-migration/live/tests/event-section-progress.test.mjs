import test from "node:test";import assert from "node:assert/strict";import {mergeSection,sectionModels,completion,departmentScope,departmentValue} from "../event-section-progress.mjs";
const event={id:"e",date:"2026-12-01",no:"EV1",venueId:"v",sessions:[{name:"Dinner",pax:100}]};
const sheet={event_id:"e",revision:1,status:"Draft",payload:JSON.stringify({eventInfo:{date:event.date,eventNo:event.no,venueId:"v",sessions:event.sessions},itinerary:[{activity:"Dinner"}],specialRequests:"Check dietary"})};
test("Section save preserves unrelated fields and sessions",()=>{const previous=JSON.parse(sheet.payload),next=mergeSection(previous,{specialRequests:"Changed",itinerary:[]},"instructions");assert.deepEqual(next.itinerary,previous.itinerary);assert.equal(next.specialRequests,"Changed");assert.deepEqual(mergeSection(previous,{eventInfo:{...previous.eventInfo,sessions:[]}},"information").eventInfo.sessions,event.sessions);});
test("Nine equal sections, release is explicit and changed data requires review",async()=>{const m=await sectionModels(event,sheet,null,[]);assert.equal(completion(m).percent,0);const releases=m.flatMap(x=>x.units.length?x.units.map(u=>({section_id:u.key,fingerprint:u.hash,state:"released"})):[{section_id:x.id,fingerprint:x.hash,state:"released"}]);assert.equal(completion(await sectionModels(event,sheet,null,releases)).percent,100);const next={...sheet,revision:2,payload:JSON.stringify({...JSON.parse(sheet.payload),specialRequests:"Changed"})};const n=await sectionModels(event,next,null,releases);assert.equal(n.find(x=>x.id==="instructions").status,"Needs review");assert.equal(n.find(x=>x.id==="itinerary").status,"Complete");assert.equal(completion(n).percent,89);});
test("Kitchen contact projection is limited",async()=>{assert.deepEqual(departmentScope({policyRole:"Kitchen"},{role:null},true,()=>true),["Kitchen"]);const m=(await sectionModels(event,sheet,null,[])).find(x=>x.id==="information");assert.equal(departmentValue(m,["Kitchen"]).phone,undefined);});

test("Partial session save preserves other meals; partial releases contribute fractional section progress",async()=>{const e={...event,sessions:[{name:"Breakfast",pax:100},{name:"Dinner",pax:200}]},raw={eventInfo:{date:e.date,eventNo:e.no,venueId:"v",sessions:e.sessions},hallSetup:[{session:"Breakfast",notes:"A"},{session:"Dinner",notes:"B"}]},s={...sheet,payload:JSON.stringify(raw)};const next=mergeSection(raw,{hallSetup:[{session:"Breakfast",notes:"Changed"},{session:"Dinner",notes:"Do not save"}]},"setup","Breakfast",e);assert.equal(next.hallSetup.find(x=>x.session==="Dinner").notes,"B");const models=await sectionModels(e,s,null,[]);const breakfast=models.find(x=>x.id==="sessions").units[0];const p=await sectionModels(e,s,null,[{section_id:breakfast.key,fingerprint:breakfast.hash,state:"released"}]);assert.equal(p.find(x=>x.id==="sessions").status,"Partially complete");assert.equal(completion(p).percent,6);});

test("General setup save cannot replace named meal rows",()=>{const raw={hallSetup:[{session:"Breakfast",notes:"Saved"},{session:"",notes:"Old"}]};const next=mergeSection(raw,{hallSetup:[{session:"Breakfast",notes:"Unsaved"},{session:"",notes:"New"}],venueNotes:"Access"},"setup",null,event);assert.equal(next.hallSetup.find(x=>x.session==="Breakfast").notes,"Saved");assert.equal(next.hallSetup.find(x=>!x.session).notes,"New");assert.equal(next.venueNotes,"Access");});

import {planningReadiness} from "../event-section-progress.mjs";
test("Planning readiness is independent of release records and excludes optional sections",async()=>{
 const e={...event,title:"Test event",sessions:[{name:"Dinner",pax:100,hall:"Hall A",pack:"No drinks"}]};
 const s={...sheet,payload:JSON.stringify({eventType:"Wedding",eventInfo:{date:e.date,eventNo:e.no,title:e.title,venueId:e.venueId,sessions:e.sessions},itinerary:[{activity:"Dinner",session:"Dinner",start:"19:00"}],hallSetup:[{session:"Dinner",notes:"Round tables"}]})};
 const m=await sectionModels(e,s,null,[]),r=planningReadiness(m,e,s);
 assert.equal(completion(m).percent,0);
 assert.equal(r.sections.find(x=>x.id==="information").state,"complete");
 assert.equal(r.sections.find(x=>x.id==="drinks").applicable,false);
 assert.equal(r.sections.find(x=>x.id==="instructions").applicable,false);
 assert.equal(r.sections.find(x=>x.id==="food").state,"empty");
 assert.ok(r.percent>0&&r.percent<100);
});

test("Hall setup readiness requires a real hall and confirmed instructions rather than a suggested placeholder",async()=>{
 const e={...event,hall:"",sessions:[{name:"Lunch",pax:100,hall:""}]};
 const base={...JSON.parse(sheet.payload),eventInfo:{date:e.date,eventNo:e.no,venueId:"v",hall:"",sessions:e.sessions}};
 const check=async(row)=>{const s={...sheet,payload:JSON.stringify({...base,hallSetup:[{session:"Lunch",...row}]})};return planningReadiness(await sectionModels(e,s,null,[]),e,s).sections.find(x=>x.id==="setup");};
 assert.notEqual((await check({notes:"Set tables"})).percent,100);
 assert.notEqual((await check({hall:"Hall A",notes:"Suggested arrangement · verify venue facilities and final client requirements"})).percent,100);
 assert.equal((await check({hall:"Hall A",notes:"Set tables and leave entrance clear"})).percent,100);
});
