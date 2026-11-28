import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {amendmentHandoverPlan,amendmentHandoverProof} from "../event-amendment-handover.mjs";
import {projectHandoverNotice} from "../event-handover-notices.mjs";
import {scopedHandoverDrafts} from "../event-handover-email.mjs";
const old=[
 {id:"itinerary",hash:"a",status:"Complete",contentPresent:true,departments:["Operations","Venue"]},
 {id:"food",hash:"b",status:"Complete",contentPresent:true,departments:["Kitchen"]},
 {id:"staffing",hash:"c",status:"Complete",contentPresent:true,departments:["Staffing"]},
 {id:"suppliers",hash:"d",status:"Pending",contentPresent:true,departments:["Warehouse"]}
];
const next=old.map((v,i)=>i===0?{...v,hash:"z",status:"Needs review"}:v);
test("amendment preserves unaffected releases and holds staffing after structured timing change",()=>{
 const p=amendmentHandoverPlan(next,old,{structured:true});
 assert.deepEqual(p.promote.map(r=>r.id),["itinerary"]);
 assert.deepEqual(p.release.map(r=>r.id),["itinerary","food"]);
 assert.deepEqual(p.withdraw.map(r=>r.id),["staffing"]);
 assert.deepEqual(p.affectedDepartments,["Operations","Staffing","Venue"]);
});
test("unchanged pending and newly empty itinerary units are never promoted",()=>{
 const pending={...old[0],status:"Pending"};
 assert.equal(amendmentHandoverPlan([pending],[pending]).promote.length,0);
 const p=amendmentHandoverPlan([{...old[0],hash:"z",contentPresent:false,status:"Needs review"}],old);
 assert.equal(p.promote.length,0);assert.equal(p.withdraw.length,1);
});
test("revision-specific notice and manual email previews are restricted to affected scope",()=>{
 const p=amendmentHandoverPlan(next,old,{structured:true}),proof=amendmentHandoverProof(p,{revision:4,baseRevision:3,planningRevision:5});
 assert.equal(proof.documentsReissued,false);assert.equal(proof.emailSent,false);
 const progress={id:"event-1",no:"E1",revision:4,final:true,sections:[{...next[0],status:"Complete",value:{notes:"new"}},{...next[1],value:{meals:[]}},{...next[2],status:"Needs review"}]};
 const receipt={event_id:"event-1",recorded_at:100,payload:JSON.stringify(proof)};
 const notice=projectHandoverNotice(progress,receipt);
 assert.equal(notice.kind,"amendment");assert.equal(notice.baseRevision,3);assert.equal(notice.sections,2);assert.equal(notice.review,1);
 const drafts=scopedHandoverDrafts({...progress,handoverNotice:notice},{Operations:"ops@ragasaan.com",Venue:"venue@ragasaan.com",Kitchen:"kitchen@ragasaan.com",Staffing:"staffing@ragasaan.com"},"https://example.test");
 assert.deepEqual(drafts.map(d=>d.department),["Operations","Staffing","Venue"]);
 assert.ok(drafts.every(d=>d.body.includes("replaces revision 3")));
 const staffing=drafts.find(d=>d.department==="Staffing");assert.equal(staffing.reviewOnly,true);assert.equal(staffing.path,null);assert.ok(!staffing.body.includes("/api/"));assert.ok(staffing.subject.includes("Action required"));
 assert.equal(projectHandoverNotice({...progress,revision:5},receipt),null);
 const restricted=projectHandoverNotice({...progress,sections:[progress.sections[0]]},receipt);
 assert.deepEqual(restricted.affectedDepartments,["Operations","Venue"]);
});
test("amendment handover receipt follows guarded release in same batch",()=>{
 const src=readFileSync(new URL("../event-amendment-release.mjs",import.meta.url),"utf8");
 assert.ok(src.includes("amendmentHandoverPlan(models,oldModels,{structured})"));
 assert.ok(src.includes("json_array_length(?)"));
 assert.ok(src.includes("...mark,...alerts,...review,handover,remove"));
 assert.ok(src.includes("emailSent:false"));
});
