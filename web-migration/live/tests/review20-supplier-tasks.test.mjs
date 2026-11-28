import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {projectOperationalTasks} from "../event-task-overview.mjs";
import {cleanTaskDeadlineRules,taskDeadline,DEFAULT_TASK_DEADLINES} from "../task-deadline-settings.mjs";
const e={id:"e1",date:"2026-12-01",drinkOrder:"Order sent",cclg:{finalised:true},linen:{finalised:true},furniture:{finalised:true},ice:{finalised:true}};
const source={drinkStatus:"Draft",bookingStatus:{CCG:"Supplier assigned",Linen:"Confirmed",Furniture:"Not required",Ice:"Check availability"},externalOrders:{Drinks:true,CCLG:true,Linen:true,Furniture:true,Ice:false}};
test("saved external orders have distinct submit and confirmation follow-up tasks",()=>{
 const tasks=projectOperationalTasks(e,source);
 assert.deepEqual(tasks.map(t=>t.key),["supplier-confirmation:drinks","supplier-send:cclg","supplier-send:furniture"]);
 assert.equal(tasks[0].status,"Pending");assert.equal(tasks[1].status,"Pending");assert.equal(tasks[2].status,"Needs review");
});
test("confirmed, venue-only and internal warehouse orders do not create supplier follow-ups",()=>{
 assert.ok(!projectOperationalTasks({...e,drinkOrder:"Confirmed"},source).some(t=>t.key==="supplier-confirmation:drinks"));
 assert.deepEqual(projectOperationalTasks(e,{...source,externalOrders:{}}),[]);
});
test("custom or contradictory status requires review instead of assumed confirmation",()=>{
 assert.ok(projectOperationalTasks({...e,drinkOrder:"Custom status"},source).some(t=>t.key==="supplier-send:drinks"&&t.status==="Needs review"));
});
test("supplier deadline offsets are optional and follow event date",()=>{
 assert.equal(DEFAULT_TASK_DEADLINES["supplier-confirmation"],null);
 const rules=cleanTaskDeadlineRules({"supplier-confirmation":{basis:"event",days:3}});
 assert.equal(taskDeadline({key:"supplier-confirmation:drinks",eventDate:"2026-12-01"},rules,"2026-11-29").overdue,true);
});
test("operational sources exclude stale, unrouted, venue and warehouse delivery lines",()=>{
 const src=readFileSync(new URL("../weekly-planning.mjs",import.meta.url),"utf8");
 const helper=src.slice(src.indexOf("export async function operationalTaskSources"),src.indexOf("async function projected"));
 assert.ok(helper.includes('current&&po?.status==="Draft"'));
 assert.ok(helper.includes("!x.toUnit&&externalSource(x.source)"));
 assert.ok(helper.includes('!["Venue provided","Unassigned"].includes(s)&&!isWarehouseBlueRoute(s)'));
 assert.ok(helper.includes("!!order?.finalised&&!(order.routingUpdates||[]).length"));
});
