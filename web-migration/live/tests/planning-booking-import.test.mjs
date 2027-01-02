import test from "node:test";
import assert from "node:assert/strict";
import "../public/planning-engine.mjs";
import "../public/planning-method.mjs";
const {WeeklyMethod:M,WeeklyPlanning:E}=globalThis;
const fixture=()=>({plans:[{id:"p",start:"2027-01-04",end:"2027-01-10",mode:"Mon–Sun"}],
 events:[],venues:[{id:"v",name:"North House"}],people:[{id:"s",name:"Sales One"},{id:"c",name:"Coord One"}],suppliers:[]});
const id=(()=>{let n=0;return p=>p+(++n);})();
test("Planning roster headings and Excel dates support pending counts",()=>{
 const s=fixture();
 const rows=M.importRows(s,{rows:[["Event Date ","Venue","sales","Cordinator"],["46394","NORTH HOUSE","Sales One","Coord One"]]});
 const r=M.reconcileImport(s,rows)[0];
 assert.equal(r.venueId,"v");assert.equal(r.plannerId,"s");assert.equal(r.coordinatorText,"Coord One");
 assert.ok(r.date);assert.equal(M.applyImport(s,[{...r,action:"add"}],"auto",id).created,1);
 const out=M.applyImport(s,[{...r,action:"add",incompleteConfirmed:true}],"auto",id);
 assert.equal(out.state.events[0].plannerId,"s");assert.equal(out.state.events[0].dayContactId,"c");
 assert.equal(out.state.events[0].dayName,"Coord One");assert.equal(s.events.length,0);
});
test("Merge review preserves conflicts and blank fields unless explicitly selected",()=>{
 const s=fixture(),e=E.blankEvent("e","p","2027-01-05");Object.assign(e,{venueId:"v",plannerId:"s",dayName:"Coord One",title:"Existing"});s.events.push(e);
 const r={row:2,date:"2027-01-05",venueId:"v",venueText:"North House",plannerId:"s",coordinatorText:"Other",title:"Updated",counts:{Dinner:null},action:"merge",target:"e"};
 assert.deepEqual(M.mergeFields(s,r,e).map(x=>x.key),["coordinatorText","title"]);
 const out=M.applyImport(s,[{...r,mergeChoices:{title:"import"}}],"auto",id).state.events[0];
 assert.equal(out.title,"Updated");assert.equal(out.dayName,"Coord One");assert.equal(out.plannerId,"s");
});
test("Potential matches expose date differences and avoid ambiguous automatic changes",()=>{
 const s=fixture(),e=E.blankEvent("e","p","2027-01-05");Object.assign(e,{venueId:"v",plannerId:"s",dayName:"Coord One"});s.events.push(e);
 const r={row:2,date:"2027-01-06",venueId:"v",venueText:"North House",plannerId:"s",coordinatorText:"Coord One",counts:{Dinner:null},action:"merge",target:"e"};
 assert.equal(M.duplicateCandidates(s,r)[0].e.id,"e");
 assert.equal(M.applyImport(s,[r],"auto",id).state.events[0].date,"2027-01-05");
 assert.equal(M.applyImport(s,[{...r,mergeChoices:{date:"import"}}],"auto",id).state.events[0].date,"2027-01-06");
});
test("Re-uploading an Event ID merges new fields without creating a duplicate",()=>{
 const s=fixture(),e=E.blankEvent("event-123","p","2027-01-05");
 Object.assign(e,{venueId:"v",plannerId:"s",title:"",dayName:""});s.events.push(e);
 const rows=M.reconcileImport(s,M.importRows(s,{rows:[
  ["Event ID","Event Date","Venue","sales","Cordinator","Event Title"],
  ["event-123","05/01/2027","North House","Sales One","Coord One","Wedding"]
 ]}));
 const r=rows[0];assert.equal(M.duplicateCandidates(s,r)[0].reason,"Same event ID");
 const out=M.applyImport(s,[{...r,action:"merge",target:e.id}],"auto",id);
 assert.equal(out.created,0);assert.equal(out.state.events.length,1);
 assert.equal(out.state.events[0].title,"Wedding");assert.equal(out.state.events[0].dayName,"Coord One");
 const legacy=M.headerMatch(["Event Date","Venue","Co-Ordinator"]);
 assert.equal(legacy.planner,2);assert.equal(legacy.coordinator,undefined);
});

test("a booking without guest counts can be merged later without duplication",()=>{
 const s=fixture(),r=M.reconcileImport(s,M.importRows(s,{rows:[["Event Date","Venue","Booking Reference"],["2027-01-05","North House","REF-123"]]}))[0];
 const first=M.applyImport(s,[{...r,action:"add",incompleteConfirmed:true}],"auto",id).state;
 assert.equal(first.events.length,1);assert.equal(first.events[0].sessions.length,0);
 const updated=M.reconcileImport(first,M.importRows(first,{rows:[["Event Date","Venue","Booking Reference","Dinner Guests"],["2027-01-05","North House","REF-123","180"]]}))[0];
 const match=M.duplicateCandidates(first,updated);
 assert.equal(match.length,1);
 const final=M.applyImport(first,[{...updated,action:"merge",target:match[0].e.id}],"auto",id).state;
 assert.equal(final.events.length,1);assert.equal(final.events[0].id,first.events[0].id);
 assert.equal(final.events[0].sessions.find(x=>x.name==="Dinner").pax,180);
});

import {sheetClocks} from "../sheet-clocks.mjs";
import {suggestionEvent} from "../public/staffing-summary.mjs";
test("arrival is projected from visible itinerary entries only",()=>{
 const clocks=sheetClocks([
  {activity:"Guest arrival / welcome",start:"17:30"},
  {activity:"Crew access",start:"15:00"},
  {activity:"Guest arrival",start:"18:00",hidden:true}
 ]);
 assert.equal(clocks.guestArrival,"17:30");assert.equal(clocks.arrivalTime,"15:00");
 assert.equal(suggestionEvent(M,{arrivalTime:"09:00",sheetClocks:clocks}).arrivalTime,"15:00");
 assert.equal(suggestionEvent(M,{arrivalTime:"09:00"}).arrivalTime,"");
 assert.equal(sheetClocks([{activity:"Guest arrival",start:"17:00"},{activity:"Guest arrival / welcome",start:"18:00"}]).guestArrival,undefined);
});
test("booking import ignores arrival columns and preserves existing legacy values",()=>{
 const s=fixture(),e=E.blankEvent("e","p","2027-01-05");
 Object.assign(e,{venueId:"v",arrivalTime:"12:00"});s.events.push(e);
 const row=M.reconcileImport(s,M.importRows(s,{rows:[["Event ID","Event Date","Venue","Arrival Time"],["e","2027-01-05","North House","19:00"]]}))[0];
 assert.equal(row.arrivalTime,undefined);
 const result=M.applyImport(s,[{...row,action:"merge",target:"e"}],"auto",id);
 assert.equal(result.state.events[0].arrivalTime,"12:00");
});
test("only date and venue are needed, with later guest counts merged into the same booking",()=>{
 const s=fixture();
 const read=rows=>M.reconcileImport(s,M.importRows(s,{rows}))[0];
 const first=M.applyImport(s,[{...read([["Event Date","Venue"],["2027-01-05","North House"]]),action:"add"}],"auto",id).state;
 const row=read([["Event Date","Venue","Dinner Guests"],["2027-01-05","North House","120"]]);
 const match=M.duplicateCandidates(first,row);
 const next=M.applyImport(first,[{...row,action:"merge",target:match[0].e.id}],"auto",id).state;
 assert.equal(next.events.length,1);assert.equal(next.events[0].sessions[0].pax,120);
});
