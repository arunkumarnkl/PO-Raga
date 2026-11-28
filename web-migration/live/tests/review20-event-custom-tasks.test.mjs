import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {cleanCustomTaskInput,projectCustomTasks,readCustomTasks,saveCustomTask} from "../event-custom-tasks.mjs";
const id="12345678-1234-4234-8234-123456789012";
const input={id,expectedRevision:0,action:"create",title:"Confirm florist",note:"",dueDate:"2026-12-01"};
test("create and edit validate title, date, UUID, exact shape and revision",()=>{
 assert.deepEqual(cleanCustomTaskInput(input),input);
 for(const bad of [{...input,id:"other"},{...input,title:" "},{...input,dueDate:"2026-02-30"},{...input,expectedRevision:1},{...input,extra:true}])assert.equal(cleanCustomTaskInput(bad),null);
 assert.ok(cleanCustomTaskInput({...input,action:"edit",expectedRevision:1}));
 assert.equal(cleanCustomTaskInput({...input,action:"edit"}),null);
});
test("manual completion and reopening require evidence or reason",()=>{
 for(const action of ["complete","reopen"]){
  assert.ok(cleanCustomTaskInput({id,expectedRevision:1,action,evidence:"Confirmed with supplier"}));
  assert.equal(cleanCustomTaskInput({id,expectedRevision:1,action,evidence:""}),null);
  assert.equal(cleanCustomTaskInput({id,expectedRevision:0,action,evidence:"Confirmed"}),null);
 }
});
test("custom task follows event ownership and completed tasks leave open view",()=>{
 const event={id:"e1",date:"2026-12-10",plannerId:"new-planner"},row={event_id:"e1",id,revision:1,title:"Confirm florist",status:"pending",due_date:"2026-12-01",note:"Private note"};
 const tasks=projectCustomTasks(event,[row,{...row,event_id:"e2"},{...row,status:"completed"}],"2026-12-02",true);
 assert.equal(tasks.length,1);assert.equal(tasks[0].plannerId,"new-planner");assert.equal(tasks[0].overdue,true);assert.equal(tasks[0].canEditCustom,true);
 assert.equal(tasks[0].canEditDeadline,false);assert.ok(!JSON.stringify(tasks).includes("Private note"));
 assert.equal(projectCustomTasks({...event,date:"2026-12-20"},[row],"2026-12-02")[0].dueDate,"2026-12-01");
});
test("reads are event scoped and completed history is explicitly requested",async()=>{
 const calls=[];const db={prepare(sql){calls.push(sql);return {bind(...args){calls.push(args);return {all:async()=>({results:[]})}}}}};
 assert.deepEqual(await readCustomTasks(db,[]),[]);assert.equal(calls.length,0);
 await readCustomTasks(db,["e1"]);assert.ok(calls[0].includes("AND status='pending'"));assert.deepEqual(calls[1],["e1"]);
 await readCustomTasks(db,["e1"],{includeCompleted:true});assert.ok(!calls[2].includes("AND status='pending'"));
});
test("all lifecycle changes are revision guarded and audited without touching source records",async()=>{
 const calls=[];const db={prepare(sql){return {bind(...args){return {sql,args}}}},async batch(rows){calls.push(rows);return [{meta:{changes:1}}]}};
 for(const v of [input,{...input,action:"edit",expectedRevision:1},{id,expectedRevision:2,action:"complete",evidence:"Confirmed"},{id,expectedRevision:3,action:"reopen",evidence:"Changed"}]){
  const result=await saveCustomTask(db,{eventId:"e1",input:v,planningRevision:5,actor:"planner"});assert.equal(result.ok,true);
 }
 assert.ok(calls[0][0].sql.includes("INSERT OR IGNORE"));assert.ok(calls[0][0].sql.includes("<100"));
 for(const pair of calls){assert.ok(pair[0].sql.includes("weekly_planning_state WHERE singleton=1 AND revision=?"));assert.ok(pair[1].sql.includes("WHERE changes()=1"));}
 assert.ok(calls[2][0].sql.includes("status='pending'"));assert.ok(calls[3][0].sql.includes("status='completed'"));
});
test("API requires assignment and edit permissions; finance view excludes custom tasks",()=>{
 const src=readFileSync(new URL("../ops-core.mjs",import.meta.url),"utf8"),route=src.slice(src.indexOf("const customTaskPath"),src.indexOf("const deadlineOverridePath"));
 assert.ok(route.includes("taskEventScope([found.event],access.role,session)"));assert.ok(route.includes("canPlannerEdit(session,access,found.event)"));assert.ok(route.includes("if(!canEdit)return fail"));
 assert.ok(src.includes("const custom=plannerView?await readCustomTasks(db,ids):[]"));
});
