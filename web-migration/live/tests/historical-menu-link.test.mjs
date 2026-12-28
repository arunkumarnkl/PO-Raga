import test from "node:test";import assert from "node:assert/strict";import {historicalMenuCandidates,linkHistoricalMenu} from "../historical-menu-link.mjs";
test("Historical candidates require exact date and normalized venue; reference is ranked, not auto linked",()=>{
 const legacy={event_date:"2026-10-16",venue:" Hall A ",name:"Wedding",party_no:"P123"};
 const e={date:"2026-10-16",venue:"hall a",title:"Wedding"};
 const result=historicalMenuCandidates(legacy,[{...e,id:"a"},{...e,id:"b",no:"P123"},{...e,id:"c",date:"2026-10-17"},{...e,id:"d",venue:"Hall B"}]);
 assert.deepEqual(result.map(x=>x.id),["b","a"]);assert.equal(result[0].referenceMatch,true);
 assert.deepEqual(historicalMenuCandidates({...legacy,venue:""},[e]),[]);
});
test("Link uses one batch, revision guard and an audit record; no approval or payload write",async()=>{
 const queries=[];const db={prepare(sql){return {bind(...args){queries.push({sql,args});return this;}}},batch:async()=>[{meta:{changes:1}},{meta:{changes:1}}]};
 const result=await linkHistoricalMenu(db,{id:"old",revision:2},{planningRevision:5,eventId:"event",evidence:"Verified archived record"},"admin");
 assert.equal(result.revision,3);assert.equal(queries.length,2);assert.match(queries[0].sql,/ms_audit_log/);assert.match(queries[1].sql,/planning_event_id IS NULL/);assert.match(queries[1].sql,/weekly_planning_state/);assert.doesNotMatch(queries[1].sql,/SET.*event_json=/);assert.doesNotMatch(queries[1].sql,/SET.*status=/);
});
