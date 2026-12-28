import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {salesRoute} from '../sales.mjs';
test('Capacity edits use profile values, guard stale saves and preserve other fields',async()=>{
 const d=new DatabaseSync(':memory:');
 d.exec(`CREATE TABLE weekly_planning_state(singleton INTEGER PRIMARY KEY,revision INTEGER,payload TEXT,updated_by TEXT,updated_at INTEGER);
 INSERT INTO weekly_planning_state VALUES(1,1,'{"venueProfiles":{"v":{"name":"Hall","sittingCapacity":175}}}',NULL,0)`);
 const read=()=>JSON.parse(d.prepare('SELECT payload FROM weekly_planning_state').get().payload).venueProfiles.v;
 const DB={prepare(q){const stmt=d.prepare(q);let params=[];return {bind(...p){params=p;return this},first:()=>stmt.get(...params),all:()=>({results:stmt.all(...params)}),run:()=>({meta:stmt.run(...params)})}},batch:async statements=>statements.map(s=>s.run())};
 const options=async full=>({venues:[{id:'v',name:'Hall',...(full?read():{})}]});
 const execute=async(action,x)=>salesRoute(new Request('https://qa.test/api/sales',{method:'POST',headers:{Origin:'https://qa.test','Content-Type':'application/json'},body:JSON.stringify({action,...x})}),{DB},{session:{id:'gm',generalManager:true},pipeline:true,options,profileFor:async()=>null});
 const change=(before,after)=>execute('saveVenueRates',{changes:[{venueId:'v',venue:'Hall',rev:0,capacityOnly:true,wasStanding:null,wasSitting:before,capacities:{standingCapacity:null,sittingCapacity:after,name:'Unrelated'}}]});
 assert.equal((await change(175,220)).status,200);
 assert.equal((await change(175,250)).status,409);
 assert.equal((await change(220,260)).status,200);
 assert.deepEqual(read(),{name:'Hall',sittingCapacity:260});
 const save=await execute('saveReviewPolicy',{venueId:'v',mode:'staged',low:300,high:800,rev:0});
 assert.equal(save.status,200);
 assert.equal((await (await execute('reviewPolicy',{venueId:'v'})).json()).high,800);
 d.close()
})
