import test from "node:test";
import assert from "node:assert/strict";
import {finalDepartmentTargets,finalDepartmentStatements} from "../event-final-handover.mjs";
const models=[{"id":"information","hash":"a","contentPresent":true,"departments":["Operations","Kitchen"],"units":[]},{"id":"food","hash":"b","blocked":true,"departments":["Kitchen"],"units":[{"key":"food:meal:Dinner","hash":"c","contentPresent":true}]},{"id":"itinerary","departments":["Operations"],"units":[{"key":"itinerary:general","hash":"d","contentPresent":false},{"key":"itinerary:meal:Dinner","hash":"e","contentPresent":true}]}];
test("final handover releases only present unblocked sections and meal units",()=>{
 const r=finalDepartmentTargets(models);
 assert.deepEqual(r.release.map(x=>x.id),["information","itinerary:meal:Dinner"]);
 assert.deepEqual(r.withheld.map(x=>[x.id,x.reason]),[["food:meal:Dinner","REVIEW_REQUIRED"],["itinerary:general","NO_CONTENT"]]);
});
test("handover statements require both approvals and use an atomic receipt guard",async()=>{
 const db={prepare:sql=>({bind:(...args)=>({sql,args})})};
 const event={id:"e",date:"2026-12-01",no:"EV1",venueId:"v",sessions:[{name:"Dinner",pax:100}]};
 const sheet={event_id:"e",revision:2,status:"Final",planner_approved_at:1,client_approved_at:1,payload:JSON.stringify({specialRequests:"Check dietary"})};
 await assert.rejects(finalDepartmentStatements(db,{event,sheet:{...sheet,client_approved_at:null},planningRevision:4,actor:"u"}),/DUAL_APPROVAL_REQUIRED/);
 const r=await finalDepartmentStatements(db,{event,sheet,planningRevision:4,actor:"u"});
 assert.match(r.statements[0].sql,/WHERE changes\(\)=1/);
 assert.equal(r.statements[0].args[4],"final-department-release");
 assert.ok(r.summary.released>=3);
 assert.ok(r.statements.slice(1).every(s=>s.sql.includes("EXISTS(SELECT 1 FROM ops_operations_audit WHERE id=?)")));
 assert.equal(JSON.parse(r.statements[0].args[5]).documentsReissued,false);
});
