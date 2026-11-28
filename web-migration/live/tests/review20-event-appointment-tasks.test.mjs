import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {projectAppointmentTasks,cleanVenueVisit,readVenueVisits,saveVenueVisit} from "../event-appointment-tasks.mjs";
const event={id:"e1",venueId:"v1",date:"2026-12-12",plannerId:"p1"},today="2026-11-28",sheet=tasting=>({payload:JSON.stringify({tasting})});
const input={revision:0,status:"booked",date:"2026-12-01",time:"10:30",note:"",evidence:""};
test("tasting tasks derive from explicit saved status and appointment dates",()=>{
 const p=t=>projectAppointmentTasks(event,sheet(t),null,today);
 assert.equal(p({status:"Not booked"}).length,0);
 assert.equal(p({status:"Requested"})[0].key,"tasting-book");
 assert.equal(p({status:"Booked",date:"2026-11-27"})[0].overdue,true);
 assert.equal(p({status:"Booked",date:"2026-02-30"})[0].status,"Needs review");
 assert.equal(p({status:"Completed",followupDate:today})[0].dueToday,true);
 assert.equal(p({status:"Finalised"}).length,0);
});
test("venue changes invalidate previous visit confirmation, without changing appointment date",()=>{
 const p=v=>projectAppointmentTasks(event,null,v,today);
 assert.equal(p({status:"requested"})[0].key,"venue-visit-book");
 assert.equal(p({status:"completed",venue_id:"v1"}).length,0);
 assert.equal(p({status:"completed",venue_id:"v2"})[0].status,"Needs review");
 const task=p({status:"booked",venue_id:"v2",visit_date:today,visit_time:"10:30"})[0];
 assert.equal(task.status,"Needs review");assert.equal(task.dueDate,today);assert.equal(task.appointmentTime,"10:30");
 assert.equal(task.canEditDeadline,false);
});
test("visit validation requires valid dates and completion evidence",()=>{
 assert.deepEqual(cleanVenueVisit(input),input);
 for(const invalid of [{...input,date:null},{...input,status:"completed"},{...input,time:"24:00"},{...input,extra:true},{...input,status:"requested"},{...input,revision:-1}])assert.equal(cleanVenueVisit(invalid),null);
 assert.ok(cleanVenueVisit({...input,status:"completed",evidence:"Visit completed"}));
});
test("visit reads are bounded by event IDs and saves protect planning and record revisions",async()=>{
 const statements=[];const db={prepare(sql){return {bind(...args){statements.push({sql,args});return {all:async()=>({results:[]}),sql,args}}}},async batch(){return [{meta:{changes:0}}]}};
 assert.equal((await readVenueVisits(db,[])).size,0);assert.equal(statements.length,0);
 await readVenueVisits(db,["e1"]);assert.deepEqual(statements[0].args,["e1"]);
 assert.equal((await saveVenueVisit(db,{event,input,planningRevision:5,actor:"planner"})).error,"REVISION_CONFLICT");
 assert.ok(statements[1].sql.includes("weekly_planning_state WHERE singleton=1 AND revision=?"));assert.ok(statements[1].sql.includes("ops_event_venue_visit.revision=?"));assert.ok(statements[2].sql.includes("WHERE changes()=1"));
});
test("venue visit route enforces assignment and edit permission; Finance excludes appointment data",()=>{
 const src=readFileSync(new URL("../ops-core.mjs",import.meta.url),"utf8"),route=src.slice(src.indexOf("const venueVisitPath"),src.indexOf("const customTaskPath"));
 assert.ok(route.includes("taskEventScope([found.event],access.role,session)"));assert.ok(route.includes("if(!canEdit)return fail"));assert.ok(src.includes("const visits=plannerView?await readVenueVisits(db,ids):new Map()"));
});
