import test from "node:test";
import assert from "node:assert/strict";
import {timingAlert,validateTimingReview,pendingTimingAlerts,recordTimingReview} from "../timing-revision-alerts.mjs";
const fixture={"id":"12345678-1234-1234-1234-123456789abc","action":"draft-bar-timing-confirmed","payload":"{\"session\":\"Dinner\",\"start\":\"19:00\",\"end\":\"00:30\",\"endDay\":1,\"sheetRevision\":8,\"operationalReviewRequired\":true}","recorded_at":1234};
test("review notices project only valid flagged timing changes",()=>{
 assert.equal(timingAlert(fixture).kind,"Bar");assert.equal(timingAlert(fixture).endDay,1);
 assert.equal(timingAlert({...fixture,payload:"invalid"}),null);
 assert.equal(timingAlert({...fixture,payload:"{}"}),null);
});
test("review notes reject injection of event ID and oversized notes",()=>{
 assert.ok(validateTimingReview({alertId:fixture.id,note:"Reviewed"}));
 for(const x of [{alertId:"other",note:"Reviewed"},{alertId:fixture.id,note:" "},{alertId:fixture.id,note:"x".repeat(501)},{alertId:fixture.id,note:"Reviewed",eventId:"other"}])assert.equal(validateTimingReview(x),false);
});
test("reads and writes are scoped to the event, outstanding alert and current Planning revision",async()=>{
 let sql="",args=[];
 const db={prepare(s){sql=s;return {bind(...v){args=v;return {all:async()=>({results:[fixture]}),run:async()=>({meta:{changes:1}})}}}}};
 assert.equal((await pendingTimingAlerts(db,"e")).alerts.length,1);
 assert.equal(args[0],"e");assert.match(sql,/NOT EXISTS/);
 assert.equal((await recordTimingReview(db,"e",9,{alertId:fixture.id,note:"Reviewed"},"u")).ok,true);
 assert.deepEqual(args.slice(-3),["e",fixture.id,9]);assert.match(sql,/revision=\?/);
});
