import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {automaticHandoverEmails} from "../event-handover-mail-dispatch.mjs";
const origin="https://example.test";
const context={settings:{automaticDepartments:["Operations","Kitchen","Staffing"]},origin,progress:{handoverNotice:{kind:"amendment",affectedDepartments:["Operations","Staffing"]}}};
test("amendment email needs separate deployment opt-in",async()=>{
 const result=await automaticHandoverEmails({HANDOVER_AUTOMATIC_MAIL_ORIGIN:origin},context,()=>{throw Error("must not send");},()=>{throw Error("must not review");});
 assert.deepEqual(result,{enabled:2,submitted:0,review:2,reason:"AUTOMATIC_AMENDMENT_ORIGIN_NOT_ENABLED"});
});
test("only affected opted-in departments are submitted; prior claims are respected",async()=>{
 const sent=[];
 const result=await automaticHandoverEmails({HANDOVER_AUTOMATIC_MAIL_ORIGIN:origin,HANDOVER_AUTOMATIC_AMENDMENT_ORIGIN:origin},context,async(_env,x)=>{sent.push(x.input.department);return {ok:true};},async()=>[{department:"Operations",state:"submitted"},{department:"Staffing",state:"not-sent",from:"sender@example.test",reviewOnly:true},{department:"Kitchen",state:"not-sent",from:"sender@example.test"}]);
 assert.deepEqual(result,{enabled:2,submitted:2,review:0});assert.deepEqual(sent,["Staffing"]);
});
test("both approved release routes notify only after successful release",()=>{
 const src=readFileSync(new URL("../ops-core.mjs",import.meta.url),"utf8");
 const helper=src.slice(src.indexOf("async function notifyReleasedAmendment"),src.indexOf("const amendmentRetryPath"));
 assert.ok(helper.includes("if(!release?.released)return"));
 assert.ok(helper.includes("latest.planningRevision!==release.planningRevision"));
 assert.ok(helper.includes("sheet?.revision!==release.sheetRevision"));
 assert.ok(helper.includes('current.handoverNotice?.kind!=="amendment"'));
 assert.ok(src.includes("await notifyReleasedAmendment(release,found.event.id)"));
 assert.ok(src.includes("await notifyReleasedAmendment(result.release,found.event.id)"));
});
