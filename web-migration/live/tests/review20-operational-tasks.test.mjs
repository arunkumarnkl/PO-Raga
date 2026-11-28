import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {projectOperationalTasks} from "../event-task-overview.mjs";
import {taskDeadline,cleanTaskDeadlineRules,DEFAULT_TASK_DEADLINES} from "../task-deadline-settings.mjs";
const event={id:"e1",date:"2026-12-03",sessions:[{pax:100,pack:"Full"}],cclg:{finalised:true},linen:{finalised:false},bookings:{}};
const source={bookingStatus:{CCG:"Supplier assigned",Linen:"Supplier assigned",Furniture:"Not required",Ice:"Check availability"},drinkStatus:null,hasUnit:true,dispatch:"Needs reprint"};
test("only applicable incomplete operational orders become tasks",()=>{
 const tasks=projectOperationalTasks(event,source);
 assert.deepEqual(tasks.map(t=>t.key),["drinks-po","linen-po","ice-po","unit-list"]);
 assert.equal(tasks.find(t=>t.key==="ice-po").status,"Needs review");
 assert.ok(!projectOperationalTasks(event,{...source,drinkStatus:"Draft"}).some(t=>t.key==="drinks-po"));
 assert.ok(!projectOperationalTasks({...event,sessions:[],linen:undefined},{bookingStatus:{Linen:"Not required"},hasUnit:false}).length);
});
test("stale linked Drinks PO and routing changes remain review tasks",()=>{
 assert.equal(projectOperationalTasks(event,{...source,drinkStatus:"Needs review"})[0].status,"Needs review");
 assert.equal(projectOperationalTasks(event,{...source,drinkStatus:"Deleted"})[0].status,"Needs review");
 assert.ok(projectOperationalTasks({...event,cclg:{routingUpdates:[{}]}},source).some(t=>t.key==="cclg-po"&&t.status==="Needs review"));
});
test("dispatch preparation, printing and reprint are separate source states",()=>{
 const task=status=>projectOperationalTasks(event,{...source,dispatch:status}).find(t=>t.key==="unit-list");
 assert.equal(task("To prepare").label,"Prepare UNIT List");assert.equal(task("Prepared").label,"Print UNIT List");
 assert.equal(task("Needs reprint").status,"Needs review");assert.equal(task("Printed"),undefined);
 assert.equal(projectOperationalTasks(event,{...source,hasUnit:false,dispatch:"Needs reprint"}).find(t=>t.key==="unit-list").status,"Needs review");
});
test("weekly PO and UNIT deadlines align with Monday and Tuesday of the saved week",()=>{
 const get=(key,start)=>taskDeadline({key,eventDate:"2026-12-03"},DEFAULT_TASK_DEADLINES,"2026-12-01",{operationalWeekStart:start});
 assert.equal(get("drinks-po","2026-12-02").dueDate,"2026-11-30");
 assert.equal(get("unit-list","2026-12-02").dueDate,"2026-12-01");
 assert.equal(get("drinks-po","2026-12-02").overdue,true);
 assert.equal(get("unit-list","2026-12-02").dueToday,true);
 assert.equal(get("drinks-po",null).dueDate,null);assert.equal(get("cclg-po","2026-12-02").dueDate,null);
 assert.equal(cleanTaskDeadlineRules({food:null})["drinks-po"].basis,"week-monday");
 assert.equal(cleanTaskDeadlineRules({"drinks-po":{basis:"week-tuesday",days:0}}),null);
 assert.equal(cleanTaskDeadlineRules({"unit-list":{basis:"week-tuesday",days:1}}),null);
});
test("task route queries only its authorised paged events and preserves existing dispatch fingerprint",()=>{
 const api=readFileSync(new URL("../ops-core.mjs",import.meta.url),"utf8"),planning=readFileSync(new URL("../weekly-planning.mjs",import.meta.url),"utf8");
 const scope=api.slice(api.indexOf('if(path==="/api/ops/tasks")'),api.indexOf("const venueMailPath"));
 assert.ok(scope.includes("operationalTaskSources(db,rec,visible)"));assert.ok(scope.includes("taskEventScope(rec.data.events,access.role,session)"));
 const helper=planning.slice(planning.indexOf("export async function operationalTaskSources"),planning.indexOf("async function projected"));
 assert.ok(helper.includes("linked=await links(db,events)"));assert.ok(helper.includes("po?.input_stamp===stamp"));
 assert.ok(helper.includes("e.printFingerprint!==proof"));assert.ok(helper.includes("effectiveBooking(view,e,k)"));
 assert.ok(!helper.includes("UPDATE "));assert.ok(!helper.includes("INSERT "));
});
