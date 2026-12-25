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
