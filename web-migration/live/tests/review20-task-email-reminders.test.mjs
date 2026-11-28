import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {cleanReminderInput,reminderMailEnabled,reminderRecipientAllowed,reminderClock,reminderDigest,reminderMessage,runTaskEmailReminders} from "../task-email-reminders.mjs";
import {PRODUCTION_ORIGIN} from "../public/menu-staging-origin.mjs";
const input={userId:"u1",view:"planner",revision:0,enabled:true,recipient:"staff@example.test",localHour:9,weekdaysOnly:true,includeOverdue:true,includeToday:false,confirm:true};
const env={TASK_REMINDER_MAIL_ENABLED:"yes",TASK_REMINDER_MAIL_ORIGIN:PRODUCTION_ORIGIN,TASK_REMINDER_MAIL_DOMAIN:"example.test"};
const base={ok:true,view:"planner",scope:"assigned",range:{from:"2026-11-01",to:"2026-12-31"},today:"2026-11-28",totalEvents:42,planningRevision:1,deadlineRevision:2,ownerDeadlineRevision:3,alerts:{total:2,overdue:2,dueToday:0,rows:[]}};
test("reminder settings require confirmed single recipient and a selected category",()=>{
 assert.ok(cleanReminderInput(input));
 for(const bad of [{...input,confirm:false},{...input,recipient:"a@example.test;b@example.test"},{...input,localHour:24},{...input,includeOverdue:false}])assert.equal(cleanReminderInput(bad),null);
});
test("production and domain gate fail closed; disabled runner reads nothing",async()=>{
 assert.equal(reminderMailEnabled(env),true);assert.equal(reminderMailEnabled({...env,MENU_STAGING_DB:{}}),false);
 assert.equal(reminderMailEnabled({...env,TASK_REMINDER_MAIL_ORIGIN:"https://other.example.test"}),false);
 assert.equal(reminderRecipientAllowed(env,input.recipient),true);assert.equal(reminderRecipientAllowed(env,"staff@other.example.test"),false);
 assert.deepEqual(await runTaskEmailReminders({},{}),{enabled:false,processed:0});
});
test("UK clock respects summer time and weekends",()=>{
 assert.deepEqual(reminderClock(new Date("2026-07-01T08:00:00Z")),{date:"2026-07-01",hour:9,weekend:false});
 assert.equal(reminderClock(new Date("2026-11-28T09:00:00Z")).weekend,true);
});
test("digest refuses incomplete or changed task range and sends counts only",async()=>{
 const digest=await reminderDigest({},"planner",async(a,v,p)=>({...base,page:p,hasMore:p===0}));
 assert.equal(digest.overdue,4);
 await assert.rejects(reminderDigest({},"planner",async(a,v,p)=>({...base,page:p,hasMore:true})),/REMINDER_RANGE_INCOMPLETE/);
 await assert.rejects(reminderDigest({},"planner",async(a,v,p)=>({...base,page:p,planningRevision:p+1,hasMore:p===0})),/REMINDER_SCOPE_CHANGED/);
 const message=reminderMessage({include_overdue:1,include_today:0,recipient:input.recipient,view_name:"planner"},{...digest,dueToday:5});
 assert.ok(message.body.includes("Overdue: 4"));assert.ok(!message.body.includes("Due today: 5"));
 assert.equal(reminderMessage({include_overdue:0,include_today:1,recipient:input.recipient,view_name:"finance"},digest),null);
});
test("daily claim blocks duplicate processing and requires current account binding",async()=>{
 const row={user_id:"u1",view_name:"planner",revision:1,recipient:input.recipient,scope_binding:"original",include_overdue:1,include_today:1};
 const calls=[];let claimed=false;
 const db={prepare(sql){return {bind(...args){return {all:async()=>({results:[row]}),run:async()=>{calls.push({sql,args});if(sql.includes("INSERT OR IGNORE INTO ops_task_email_reminder_run")){if(claimed)return {meta:{changes:0}};claimed=true;}return {meta:{changes:1}};}}}}}};
 const opts={now:new Date("2026-11-28T09:00:00Z"),resolveAccount:async()=>({binding:"changed"}),getPage:async()=>{throw Error("must not read tasks")},send:async()=>{throw Error("must not send")},senderFor:async()=>{throw Error("must not read mailbox")}};
 assert.equal((await runTaskEmailReminders({...env,DB:db},opts)).processed,1);
 assert.equal((await runTaskEmailReminders({...env,DB:db},opts)).processed,0);
 assert.ok(calls.some(c=>c.args.includes("ACCOUNT_SCOPE_CHANGED")));
 assert.ok(!calls.some(c=>c.sql.includes("INSERT OR IGNORE INTO po_mail_dispatch")));
});
test("reminders use current account permission resolver and server-only task projection",()=>{
 const api=readFileSync(new URL("../ops-core.mjs",import.meta.url),"utf8"),worker=readFileSync(new URL("../worker.mjs",import.meta.url),"utf8"),account=readFileSync(new URL("../account-policy.mjs",import.meta.url),"utf8");
 assert.ok(api.includes("reminderAccount(db,userId,view)"));
 assert.ok(api.includes("account.session,()=>false,account.access"));
 assert.ok(worker.includes("return resolveAccountPolicy(db,session)"));
 assert.ok(account.includes("auth_user_deletions"));assert.ok(account.includes("if(!row||row.must_reset)return null"));
});
