import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {salesRoute} from '../sales.mjs';
import {defaults,validate,dueJobs,runSalesReminders,settings,localDay} from '../sales-studio.mjs';
function fixture(){
 const db=new DatabaseSync(':memory:');
 for(const file of ['20261223_sales_proposals','20261223c_sales_studio'])db.exec(readFileSync(new URL('../migrations/'+file+'.sql',import.meta.url),'utf8'));
 const DB={prepare(q){return {bind(...args){const s=db.prepare(q);return {first:()=>s.get(...args),all:()=>({results:s.all(...args)}),run:()=>({meta:s.run(...args)})}}}},batch:batch=>batch.map(x=>x.run())};
 const env={DB,SALES_REMINDERS:'yes',MENU_CLIENT_REVIEW_ENABLED:'yes',MENU_STAGING_ENABLED:'yes',MENU_STAGING_ORIGIN:'https://ragasaan-po-menu-staging.example.workers.dev'};
 const config=structuredClone(defaults);config.enabled=true;
 const api=async(x,role='Admin')=>{
  const origin=env.MENU_STAGING_ORIGIN;
  const r=await salesRoute(new Request(origin,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(x)}),env,{session:{id:'s',role,finance:true}});
  return r.status
 };
 const d={sharedDay:'2027-05-01',inviteToken:'test',title:'Lunch',client:'Alex',email:'client@example.org',date:'2027-08-01',profile:{display_name:'Planner',email:'rep@example.org'},schedule:[{amount:100000,due:'2027-06-11'}]};
 return {db,env,api,d,config}
}
test('Admin settings are versioned, reject stale edits, unsafe links and incorrect allocations',async()=>{
 const {config,api,env}=fixture(),x={action:'settings',config,version:0};
 assert.equal(await api(x,'Other'),403);
 assert.equal(await api(x),200);
 assert.equal(await api(x),409);
 assert.equal((await settings(env.DB)).version,1);
 assert.throws(()=>validate({...config,booking:'javascript:alert(1)'}));
 assert.throws(()=>validate({...config,plan:[]}));
 assert.throws(()=>validate({...config,social:{...config.social,Instagram:'http://example.test'}}))
});
test('London dates, acceptance, payment, outstanding amount and completion rules',()=>{
 const {d,config}=fixture();
 assert.equal(localDay(new Date('2027-06-01T23:30:00Z')),'2027-06-02');
 const jobs=(day,paid=0)=>dueJobs({data:JSON.stringify(d),paid},config,day);
 assert.equal(jobs('2027-05-04')[0].r.name,'Acceptance');
 d.signature={};assert.deepEqual(jobs('2027-05-04'),[]);
 assert.equal(jobs('2027-06-04',25000)[0].amount,75000);
 assert.equal(jobs('2027-06-14')[0].r.name,'Overdue');
 assert.deepEqual(jobs('2027-06-14',100000),[]);
 d.deadlines={3:'2027-06-18',4:'2027-06-18',5:'2027-06-11'};
 assert.equal(jobs('2027-06-04',100000).length,3);
 d.muted=[3];assert.equal(jobs('2027-06-04',100000).length,2);
 d.requests=[{selections:[{items:[]}]}];d.guests=80;
 assert.deepEqual(jobs('2027-06-04',100000),[]);
 d.pause=true;assert.deepEqual(jobs('2027-06-14'),[])
});
test('Scheduler respects opt-in, UK hour, duplicate claims, expiration, revocation and alerts',async()=>{
 const {config,api,db,d,env}=fixture();await api({action:'settings',config,version:0});
 db.prepare("INSERT INTO sales_cases VALUES('c','rep',1,'Viewed',?,'today','proof','2027-05-22',NULL)").run(JSON.stringify(d));
 const sent=[],send=async(_,m)=>{sent.push(m);if(m.to===d.email)throw Error('Simulated')};
 const at=new Date('2027-05-04T09:00:00Z');
 await runSalesReminders({...env,SALES_REMINDERS:'no'},at,send);
 await runSalesReminders(env,new Date('2027-05-04T08:59:00Z'),send);
 assert.equal(sent.length,0);
 await Promise.all([1,2].map(()=>runSalesReminders(env,at,send)));
 assert.equal(sent.length,2);assert.equal(sent[1].to,d.profile.email);
 assert.ok(sent[0].body.includes('/proposal#c/test'));assert.ok(!sent[1].body.includes('/proposal#'));
 assert.equal(db.prepare("SELECT state FROM sales_delivery WHERE campaign='Acceptance'").get().state,'Failed');
 db.exec("UPDATE sales_cases SET expires='2027-05-06'");
 await runSalesReminders(env,new Date('2027-05-08T10:00:00Z'),send);
 db.exec("UPDATE sales_cases SET expires='2027-06-01', invitation=NULL");
 await runSalesReminders(env,new Date('2027-05-08T10:00:00Z'),send);
 assert.equal(sent.length,2)
});
