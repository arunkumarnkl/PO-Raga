import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {renderEventFolder,defaultEventPlanningView} from "../public/event-folder-view.mjs";
const html=s=>String(s??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/"/g,"&quot;");
const E={venueFor:(state,e)=>({name:e.venue}),parseDay:s=>new Date(s+"T00:00:00Z"),orderCompletion:()=>"Saved"};
const button=(text,op,id="",css="")=>'<button data-op="'+html(op)+'" data-id="'+html(id)+'" class="'+html(css)+'">'+html(text)+'</button>';
const event=(id,date,venue)=>({id,date,venue,no:id,title:"Wedding",planId:"p",sessions:[]});
const render=(events,overrides={})=>renderEventFolder({folderSearch:"",folderEventId:"",calendarYear:2026,state:{events,selected:"p",people:[]},E,chooseFolder:()=>{},html,button,dateText:d=>d,cfg:{eventTasks:()=>({event:true})},role:"Planner",editOwn:()=>true,canCCLG:()=>true,canEditEvent:()=>true,nameOf:()=>"Planner",...overrides});
test("empty calendar retains year and all twelve month folders without dummy events",()=>{
 const view=render([]);
 assert.match(view,/id="event-folder-year"/);
 assert.match(view,/id="event-folder-month"/);
 assert.match(view,/event-folder-year" open/);
 assert.equal((view.match(/class="event-folder-month"/g)||[]).length,12);
 assert.match(view,/0 accessible events/);
 assert.match(view,/No events in this view/);
 assert.ok(!view.includes('data-op="event-folder-select"'));
});
test("filters preserve date and venue hierarchy only from supplied accessible records",()=>{
 const records=[event("A","2026-12-10","Palace"),event("B","2026-11-22","Hall"),event("C","2025-12-10","Other")];
 const view=render(records,{folderYear:"2026",folderMonth:"12"});
 assert.match(view,/1 accessible events/);
 assert.match(view,/2026-12-10/);
 assert.match(view,/Palace/);
 assert.ok(!view.includes('data-id="B"'));
 assert.ok(!view.includes('data-id="C"'));
 const noMatch=render(records,{folderYear:"2027",folderMonth:"02"});
 assert.match(noMatch,/0 accessible events/);
 assert.match(noMatch,/February/);
 assert.match(noMatch,/Clear filters/);
});
test("folder controls use nonshrinking search button and hide portfolio only in Folder View",()=>{
 const css=readFileSync(new URL("../public/event-folder.css",import.meta.url),"utf8");
 const theme=readFileSync(new URL("../public/operations-theme.css",import.meta.url),"utf8");
 const planning=readFileSync(new URL("../public/planning.mjs",import.meta.url),"utf8");
 assert.match(css,/grid-template-columns:minmax\(0,1fr\) max-content/);
 assert.match(css,/event-folder-search-row button\{[^}]*white-space:nowrap/);
 assert.ok(theme.includes('#planning-workspace:is([data-event-planning-view="folder"],[data-event-planning-view="register"]) #dashboard-portfolio-root{display:none!important}'));
 assert.ok(planning.includes('cfg.onEventPlanningView?.(tab==="Plan"?eventView:"")'));
});

test("role-specific initial views use the server Planning role",()=>{
 assert.equal(defaultEventPlanningView("Planner"),"folder");
 for(const role of ["OPM","GM","Finance",undefined])assert.equal(defaultEventPlanningView(role),"planning");
 const source=readFileSync(new URL("../public/planning.mjs",import.meta.url),"utf8");
 assert.ok(source.includes("if(role!==j.role){eventView=defaultEventPlanningView(j.role)"));
 assert.ok(!source.includes("raga-event-view:"));
 assert.ok(source.includes('case "event-view":if(["planning","folder"].includes(id)||id==="register"&&rights.eventView){setEventView(id);render();}'));
});
