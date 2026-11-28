import test from "node:test";
import assert from "node:assert/strict";
import {projectHandoverNotice,attachHandoverNotices} from "../event-handover-notices.mjs";
const p={"id":"e","final":true,"revision":4,"sections":[{"id":"food","units":[{"key":"food:meal:Dinner","status":"Complete"},{"key":"food:meal:Lunch","status":"Needs review"}]}]},receipt={"event_id":"e","recorded_at":100,"payload":"{\"revision\":4,\"sections\":[{\"id\":\"food:meal:Dinner\"},{\"id\":\"food:meal:Lunch\"},{\"id\":\"staffing\"}],\"withheld\":[{\"id\":\"suppliers\",\"reason\":\"REVIEW_REQUIRED\"}]}"};
test("final handover notice exposes only current permitted section counts",()=>{
 assert.deepEqual(projectHandoverNotice(p,receipt),{revision:4,releasedAt:100,sections:1,review:1});
 for(const invalid of [{...p,revision:5},{...p,final:false},{...p,id:"other"},{...p,sections:[]}])assert.equal(projectHandoverNotice(invalid,receipt),null);
 assert.equal(projectHandoverNotice(p,{...receipt,payload:"invalid"}),null);
});
test("notice lookup uses only already scoped final event IDs",async()=>{
 const args=[];const db={prepare:sql=>({bind:(...ids)=>{args.push(...ids);return {all:async()=>({results:[receipt]})}}})};
 const out=await attachHandoverNotices(db,[p,{id:"draft",final:false}]);
 assert.deepEqual(args,["e"]);assert.equal(out[0].handoverNotice.sections,1);assert.equal(out[1].handoverNotice,undefined);
});
