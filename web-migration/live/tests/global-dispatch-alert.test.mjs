import test from 'node:test';
import assert from 'node:assert/strict';
import {warehouseAlertCandidates,operationsRoute} from '../ops-core.mjs';
const now=new Date('2026-12-21T12:00:00Z');
test('Blue warnings are bounded, explicit stale statuses first, and invalid IDs ignored',()=>{
 const data=[['a','2026-12-14','Prepared'],['b','2027-01-11','Needs review'],['c','2026-12-13','Needs reprint'],['d','2027-01-12','Needs review'],['e','2026-12-21','Draft'],['__proto__','2026-12-21','Needs review'],['f','2026-12-21','Printed'],['g','2026-12-21','Needs reprint']];
 assert.deepEqual(warehouseAlertCandidates(data.map(([id,date,dispatch])=>({id,date,dispatch})),now).map(e=>e.id),['g','b','a','f']);
});
test('Blue banner rejects a Finance-only account before reading planning state',async()=>{
 const db={prepare(sql){assert.match(sql,/ops_team_access/);return {bind(){return this},async first(){return null}}}};
 const r=await operationsRoute(new Request('https://example.test/api/ops/dispatch-alerts'),{DB:db},{id:'finance',role:'User',policyRole:'Finance'},()=>true,{role:'Finance'});
 assert.equal(r.status,403);
});
test('Planner dispatch alerts contain only assigned events and minimal fields',async()=>{
 const date=new Date().toISOString().slice(0,10),events=[
  {id:'assigned',plannerId:'contact-a',date,dispatch:'Needs reprint',no:'A',privateNote:'hidden'},
  {id:'other',plannerId:'contact-b',date,dispatch:'Needs review',no:'B'},
  {id:'own-draft',ownerAccountId:'planner',date,dispatch:'Needs review',no:'C'},
  {id:'unassigned',date,dispatch:'Needs review',no:'D'}];
 const db={prepare(sql){return {bind(){return this},async all(){assert.match(sql,/ops_(dispatch_review|yellow_dispatch)_receipts/);return {results:[]};},async first(){if(sql.includes('ops_team_access'))return null;if(sql.includes('weekly_planning_state'))return {payload:JSON.stringify({events}),revision:1};throw Error(sql);}}}};
 const r=await operationsRoute(new Request('https://example.test/api/ops/dispatch-alerts'),{DB:db},{id:'planner',planner_contact_id:'contact-a',policyRole:'Planner'},()=>true,{role:'Planner'});
 assert.equal(r.status,200);
 const data=await r.json();
 assert.deepEqual(data.alerts,[{eventId:'assigned',eventNo:'A',date,zone:'BLUE',status:'Needs reprint'},{eventId:'own-draft',eventNo:'C',date,zone:'BLUE',status:'Needs review'}]);
});
