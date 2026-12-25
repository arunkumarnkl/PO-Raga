import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fixture} from './account-fixture.mjs';
import {portfolioRoute} from '../portfolio-allocation.mjs';
import {taskAlertPage,portfolioAlert,deadlineSeverity} from '../public/task-overview-summary.mjs';
const sample=process.env.ACCOUNT_SAMPLE?JSON.parse(readFileSync(process.env.ACCOUNT_SAMPLE,'utf8')):{};
test('Event 3 maps all eligible staff and preserves queue fallback, manual owners and restricted access',async()=>{
 const {env,db,event}=fixture({...sample,event:{...sample.event,plannerId:'p1'}});
 assert.equal(event.no,'3');
 const admin={id:'admin',role:'Admin'},planner={id:'one',role:'Standard user',planner_contact_id:'p1'};
 const api=async(path,user=admin,input)=>portfolioRoute(new Request('https://example.test/api/portfolio/'+path,input?{method:'POST',body:JSON.stringify(input)}:{}),env,user,()=>true);
 const detail=async()=> (await (await api('event/'+event.id)).json()).tasks;
 const jobs=async user=>(await (await api('events?work=1',user)).json()).events;
 const add=(id,role)=>db.prepare("INSERT INTO auth_users(id,username,password_hash,role,created_at) VALUES(?,?,'unused',?,0)").run(id,id,role);
 add('admin','Admin');add('one','Standard user');add('two','Standard user');add('fin','Standard user');add('chef','Bartenders');add('ops','Bartenders');
 db.exec("INSERT INTO auth_staff_access(user_id,planner_contact_id,finance) VALUES('one','p1',0),('two','p2',0),('fin','',1); INSERT INTO ops_team_access(user_id,team_role,granted_by) VALUES('chef','Kitchen','admin')");
 const tasks=await detail();
 assert.equal(tasks.length,16);
 const count=id=>tasks.filter(t=>t.record.assignedUserId===id).length;
 assert.deepEqual([count('one'),count('chef'),count('fin'),count(null)],[8,4,1,3]);
 assert.equal((await jobs(planner))[0].actions.filter(t=>t.lane==='assigned').length,8);
 assert.equal((await jobs({...planner,id:'two',planner_contact_id:'p2'})).length,0);
 assert.equal((await jobs({id:'chef',policyRole:'Kitchen',role:'Bartenders'})).length,0);
 db.exec("INSERT INTO ops_portfolio_members(user_id,role,assigned_by) VALUES('ops','Operations','admin')");
 assert.equal((await detail()).filter(t=>t.automatic).length,16);
 const change={eventId:event.id,taskKey:'staffing',expectedRevision:0,status:'Ready for review',assignedUserId:'ops'};
 assert.equal((await api('task',admin,change)).status,200);
 add('alternate','Bartenders');
 db.exec("INSERT INTO ops_portfolio_members(user_id,role,assigned_by) VALUES('alternate','Operations','admin')");
 const next=await detail();
 assert.equal(next.find(t=>t.taskKey==='staffing').record.assignedUserId,'ops');
 assert.equal(next.find(t=>t.taskKey==='drinks_po').record.assignedUserId,null);
 assert.equal((await jobs({id:'review',policyRole:'GM',role:'Standard user'}))[0].actions.filter(t=>t.approval).length,1);
 assert.equal((await jobs(admin))[0].actions.filter(t=>t.approval).length,0);
 assert.equal(db.prepare('SELECT count(*) n FROM ops_portfolio_event_tasks').get().n,1);
});
test('Alerts exclude distant, completed and undated work',()=>{
 const page=taskAlertPage([{dueDate:'2027-01-02'},{dueDate:'2026-12-24',status:'Completed'},{}],{today:'2026-12-25'});
 assert.equal(page.total,0);
});

test('Seven-day boundary, London deadline time, approval routing and quiet queues',()=>{
 const e={id:'event3',date:'2030-02-05',weekStart:'2030-02-04'},task={lane:'assigned',due:'Monday 09:00'};
 assert.equal(deadlineSeverity('2030-02-05','2030-01-29'),'upcoming');
 assert.equal(deadlineSeverity('2030-02-05','2030-01-28'),null);
 assert.equal(portfolioAlert(e,task,'2030-02-04','09:01').severity,'overdue');
 assert.equal(portfolioAlert(e,task,'2030-02-04','08:59').severity,'today');
 assert.equal(portfolioAlert(e,{...task,due:'Before printing'},'2030-02-04','12:00'),null);
 assert.equal(portfolioAlert(e,{...task,approval:true},'2026-12-25','12:00').severity,'Review');
 assert.equal(portfolioAlert(e,{...task,status:'Ready for review'},'2030-02-04','12:00'),null);
});
if(process.env.ACCOUNT_SAMPLE)test('Live Event 3 mapping replay uses anonymised department counts and planner link',async()=>{
 const {env,db,event}=fixture({...sample,event:{...sample.event,plannerId:'qa-planner'}});
 assert.equal(event.no,'3');
 const counts=sample.routing;
 const add=(id,role)=>db.prepare("INSERT INTO auth_users(id,username,password_hash,role,created_at) VALUES(?,?,'unused',?,0)").run(id,id,role);
 add('admin','Admin');
 for(const key of ['Kitchen','Finance','Planner','Operations']){
  const n=counts[key]||0;
  for(let i=0;i<Math.min(2,n);i++){
   const id=key+i;
   add(id,['Kitchen','Operations'].includes(key)?'Bartenders':'Standard user');
   if(key==='Kitchen')db.prepare("INSERT INTO ops_team_access(user_id,team_role,granted_by) VALUES(?,'Kitchen','admin')").run(id);
   if(key==='Operations')db.prepare("INSERT INTO ops_portfolio_members(user_id,role,assigned_by) VALUES(?,'Operations','admin')").run(id);
   if(key==='Finance')db.prepare("INSERT INTO auth_staff_access(user_id,finance) VALUES(?,1)").run(id);
   if(key==='Planner')db.prepare("INSERT INTO auth_staff_access(user_id,planner_contact_id) VALUES(?,'qa-planner')").run(id);
  }
 }
 const r=await portfolioRoute(new Request('https://qa.test/api/portfolio/event/'+event.id),env,{role:'Admin',id:'admin'},true);
 const {tasks}=await r.json();
 assert.equal(tasks.length,16);
 for(const t of tasks)assert.equal(t.record.assignedUserId,counts[t.ownerRole]===1?t.ownerRole+'0':null);
 console.log('Event 3 automatic owners',tasks.filter(t=>t.automatic).length,'department queue',tasks.filter(t=>!t.automatic).length);
});
test('Event 3 planner follows Event Planning, Operations lead is versioned and does not change login rights',async()=>{
 const {env,db,event}=fixture(sample);
 const admin={id:'manager',role:'Admin'},planner={id:'planner',role:'Standard user',planner_contact_id:'p2'};
 const api=async(path,user=admin,input)=>portfolioRoute(new Request('https://qa.test/api/portfolio/'+path,input?{method:'POST',body:JSON.stringify(input)}:{}),env,user,()=>true);
 const read=async()=> (await (await api('event/'+event.id)).json()).tasks;
 const save=(userId,expectedRevision='',actor=admin)=>api('operations-lead',actor,{userId,expectedRevision});
 db.exec("INSERT INTO auth_users(id,username,password_hash,role,created_at) VALUES('manager','manager','unused','Admin',0),('planner','planner','unused','Standard user',0); INSERT INTO team_login_links VALUES('p1','manager',1,'manager','test'); INSERT INTO auth_staff_access(user_id,planner_contact_id) VALUES('planner','p2')");
 const setPlanner=id=>db.prepare("UPDATE weekly_planning_state SET payload=json_set(payload,'$.events[0].plannerId',?) WHERE singleton=1").run(id);
 setPlanner('');
 assert.equal((await read()).filter(t=>t.routing==='Planner not set in Event Planning').length,8);
 assert.equal((await save('manager','',planner)).status,403);
 assert.equal((await save('planner')).status,409);
 const saved=await (await save('manager')).json();
 assert.equal(saved.lead.id,'manager');
 assert.equal((await save(null)).status,409);
 const config=await (await api('config')).json();
 assert.equal(config.lead.revision,saved.lead.revision);
 setPlanner('p1');
 const all=await read();
 assert.equal(all.filter(t=>t.record.assignedUserId==='manager'&&t.lane==='assigned').length,11);
 setPlanner('p2');
 assert.equal((await read()).filter(t=>t.record.assignedUserId==='planner').length,8);
 assert.equal((await save(null,saved.lead.revision)).status,200);
 assert.equal((await read()).filter(t=>t.ownerRole==='Operations'&&!t.record.assignedUserId).length,3);
 assert.equal(db.prepare('SELECT COUNT(*) n FROM ops_portfolio_members').get().n,0);
});
