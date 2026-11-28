import test from "node:test";import assert from "node:assert/strict";import {cleanAutomaticDepartments} from "../event-handover-email.mjs";import {automaticHandoverAllowed,automaticHandoverEmails} from "../event-handover-mail-dispatch.mjs";
test("automatic departments are opt-in and require configured recipients",()=>{const r={Operations:"ops@ragasaan.com",Kitchen:"kitchen@ragasaan.com"};assert.deepEqual(cleanAutomaticDepartments(undefined,r),[]);assert.deepEqual(cleanAutomaticDepartments(["Kitchen","Operations"],r),["Operations","Kitchen"]);assert.throws(()=>cleanAutomaticDepartments(["Finance"],r));assert.throws(()=>cleanAutomaticDepartments(["Kitchen","Kitchen"],r));});
test("automatic sending requires explicit trusted HTTPS origin",()=>{assert.equal(automaticHandoverAllowed(undefined,"https://example.test"),false);assert.equal(automaticHandoverAllowed("https://example.test","https://example.test"),true);assert.equal(automaticHandoverAllowed("https://example.test","https://staging.example.test"),false);assert.equal(automaticHandoverAllowed("http://localhost","http://localhost"),false);});
test("automatic sending uses reviewed drafts, does not retry pending or sent rows, and reports errors",async()=>{const ctx={settings:{automaticDepartments:["Kitchen","Operations","Bar"]},origin:"https://example.test",sheet:{revision:2}};let sent=0;const review=async()=>[{department:"Kitchen",state:"not-sent",from:"sender@gmail.com",reviewKey:"a".repeat(64)},{department:"Operations",state:"submitted"},{department:"Bar",state:"pending-review"},{department:"Finance",state:"not-sent",from:"sender@gmail.com"}];const submit=async(_env,x)=>{sent++;assert.equal(x.input.department,"Kitchen");return {ok:true};};const result=await automaticHandoverEmails({HANDOVER_AUTOMATIC_MAIL_ORIGIN:ctx.origin},ctx,submit,review);assert.deepEqual(result,{enabled:3,submitted:2,review:1});assert.equal(sent,1);assert.equal((await automaticHandoverEmails({},ctx,submit,review)).reason,"AUTOMATIC_HANDOVER_ORIGIN_NOT_ENABLED");assert.equal(sent,1);});

test("automatic handover counts missing and ambiguous department documents without sending",async()=>{
 const origin="https://example.test",env={HANDOVER_AUTOMATIC_MAIL_ORIGIN:origin},ctx={origin,settings:{automaticDepartments:["Kitchen","Operations","Warehouse"]}};
 const draft={department:"Kitchen",state:"not-sent",from:"sender@example.test",reviewKey:"a".repeat(64)};
 let sent=0;const submit=async()=>{sent++;return {ok:true};};
 assert.deepEqual(await automaticHandoverEmails(env,ctx,submit,async()=>[draft,{department:"Operations",state:"submitted"}]),{enabled:3,submitted:2,review:1});
 assert.deepEqual(await automaticHandoverEmails(env,ctx,submit,async()=>[draft,draft]),{enabled:3,submitted:0,review:3});
 assert.deepEqual(await automaticHandoverEmails(env,ctx,submit,async()=>[]),{enabled:3,submitted:0,review:3});
 assert.equal(sent,1);
});
test("automatic handover draft review failures report all enabled departments",async()=>{
 const origin="https://example.test",ctx={origin,settings:{automaticDepartments:["Kitchen","Bar"]}};
 let sent=0;const submit=async()=>{sent++;return {ok:true};};
 assert.deepEqual(await automaticHandoverEmails({HANDOVER_AUTOMATIC_MAIL_ORIGIN:origin},ctx,submit,async()=>{throw Error("mock failure");}),{enabled:2,submitted:0,review:2,reason:"HANDOVER_EMAIL_REVIEW_REQUIRED"});
 assert.equal(sent,0);
});
