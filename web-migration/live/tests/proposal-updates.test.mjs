import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fixture} from './account-fixture.mjs';
import {fixture as sales} from './sales-fixture.mjs';
import {salesRoute} from '../sales.mjs';
import {salesPage} from '../sales-page.mjs';
import {sha256Hex} from '../auth.mjs';
import {settings,validate} from '../sales-studio.mjs';
import {estimate,mealRows} from '../sales-updates.mjs';
const plan={session:'Meal',style:'Buffet',courses:[{course:'Single Menu',style:'Buffet',limit:4}]};
test('Template and reusable package permissions, selection optional, catalogue survives settings changes',async t=>{
 const {db,api,staff,env}=sales();t.after(()=>db.close());
 const bundle={action:'bundle',name:'Gold',price:4900,menu:{plans:[plan],food:[],drinks:[]}};
 assert.match((await api(bundle)).error,/Admin/);
 const admin={...staff,session:{id:'rep',role:'Admin'}};
 const r=await api(bundle,admin);assert.ok(r.ok,r.error);
 assert.equal((await api({action:'catalogue'})).bundles.length,0);
 assert.ok((await api({action:'bundle',publish:r.bundles[0].id},admin)).ok);
 const {config,version}=await settings(env.DB);
 assert.throws(()=>validate({...config,layout:{}}));
 config.layout={heading:'Together',inclusions:'Tea',palette:'Ink',cover:'Venue',printPhotos:true,order:['Menu','Schedule','Services','Gallery']};
 delete config.bundles;
 const saved=await api({action:'settings',config,version},admin);assert.ok(saved.ok,saved.error);
 assert.equal((await api({action:'catalogue'})).bundles[0].menu.plans[0].courses[0].limit,4);
 for(const client of [true,false])new Function((await salesPage(client,true).text()).split(/<script[^>]*>/)[1].split('</script>')[0]);
});
test('Event 3 · reviewed amendment, Director release, client consent, locked Planning rollback and one charge',async t=>{
 const {db,DB,event,data,env,open}=fixture(process.env.ACCOUNT_SAMPLE?JSON.parse((await import('node:fs')).readFileSync(process.env.ACCOUNT_SAMPLE,'utf8')):undefined);
 t.after(()=>db.close());
 DB.batch=async stmts=>{db.exec('BEGIN');try{const r=[];for(const s of stmts)r.push(await s.run());db.exec('COMMIT');return r}catch(e){db.exec('ROLLBACK');throw e}};
 const id='sample',token='test',code='pass',origin='https://example.test';
 // The sample booking predates structured menu plans. Start its isolated draft without operational edits.
 for(const m of event.sessions){delete m.style;delete m.courseSelection}
 db.prepare('UPDATE weekly_planning_state SET payload=?').run(JSON.stringify({events:[event],teams:[],staffRecords:[]}));
 data.venueId=event.venueId;db.prepare('UPDATE sales_cases SET data=?').run(JSON.stringify(data));
 db.prepare('UPDATE sales_cases SET invitation=?,expires=?').run(await sha256Hex(id+':'+token+':'+code),'2099-01-01');
 db.prepare("INSERT OR REPLACE INTO ops_event_sheet(event_id,revision,status,payload,updated_by) VALUES(?,1,'Draft',?,'test')").run(event.id,JSON.stringify({eventInfo:{sessions:event.sessions}}));
 const post=async(role,action,rev,args={})=>{
  const session=role?{id:role,planningRole:role}:null;
  const request=new Request(origin,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({id,token,code,action,rev,...args})});
  return (await salesRoute(request,env,{session,accountsEnabled:true})).json()
 };
 const rows=mealRows(data);rows[0].pax+=5;
 const review={rows,amount:1200,due:'2030-01-01',description:'Menu upgrade',menu:{plans:[{...plan,session:rows[0].name,packageName:'Gold'}],food:[],drinks:[]}};
 assert.ok((await post('GM','reviewChange',7,review)).error);
 const r=await post('OPM','reviewChange',7,review);assert.ok(r.ok,r.error);
 const queue=await post('GM','list',8);assert.ok(queue.ok,queue.error);
 assert.equal(queue.inbox.length,1);assert.equal(queue.inbox[0].amount,1200);
 assert.equal(queue.inbox[0].agreed,data.lines.reduce((n,l)=>n+(l.extra?0:l.qty*l.price),0));
 assert.deepEqual((await post('OPM','list',8)).inbox,[]);
 const pending=await post(null,'updates',8);assert.deepEqual(pending.bulletins,[]);
 const index=data.requests?.length||0,accept={index,quoteRevision:8,name:'QA Sample',email:data.email,accept:true};
 assert.ok((await post(null,'decide',8,accept)).error);
 assert.ok((await post('OPM','approveChange',8,{index,accept:true})).error);
 const approval=await post('GM','approveChange',8,{index,accept:true});assert.ok(approval.ok,approval.error);
 assert.deepEqual((await post('GM','list',9)).inbox,[]);
 assert.equal((await post(null,'updates',9)).bulletins.at(-1).target,'approveChange');
 const before=await open();
 db.exec('UPDATE ops_event_sheet SET planner_approved_at=123');
 assert.ok((await post(null,'decide',9,accept)).error);
 assert.equal((await open()).totals.gross,before.totals.gross);
 db.exec('UPDATE ops_event_sheet SET planner_approved_at=NULL');
 const ok=await post(null,'decide',9,accept);assert.ok(ok.ok,ok.error);
 assert.ok((await post(null,'decide',9,accept)).error);
 assert.equal((await open()).totals.gross,before.totals.gross+1200);
 const sheet=JSON.parse(db.prepare('SELECT payload FROM ops_event_sheet').get().payload);
 assert.match(sheet.mealInstructions[0].note,/Gold/);
 assert.equal(sheet.eventInfo.sessions[0].pax,rows[0].pax);
 assert.equal(JSON.parse(db.prepare('SELECT payload FROM weekly_planning_state').get().payload).events[0].sessions[0].style,'Buffet');
 assert.deepEqual(JSON.parse(db.prepare('SELECT data FROM sales_cases').get().data).signature,data.signature);
 const d={sessions:[{name:'Tea',pax:50}],lines:[{basis:'Per guest',meal:'Tea',price:100}]};
 assert.equal(estimate(d,[{name:'Tea',pax:40}]),0);assert.equal(estimate(d,[{name:'Tea',pax:55}]),500);
});

import {eventMenu} from '../sales.mjs';
import {contractPOInputs} from '../drinks-package-api.mjs';
test('Package only signature retains allowances. Named dishes transfer without re-entry and cannot be silently deferred',async t=>{
 for(const named of [true,false]){
  const {db,api,data,env}=sales();t.after(()=>db.close());
  const session='Dinner',course='Single Menu',c=await api({action:'catalogue'});
  data.menu={plans:[{...plan,session,packageName:'Gold'}],food:named?[{...c.dishes[0],session,course}]:[],drinks:[]};
  const {id}=await api({action:'save',data});
  const {code,link}=await api({action:'share',id,rev:1});
  const guest={id,token:link.split('/').at(-1),code};
  const sign={...guest,action:'sign',rev:2,accept:true,name:data.client,email:data.email};
  if(named)assert.ok((await api({...sign,later:[session]},{})).error);
  const signed=await api({...sign,later:named?[]:[session]},{});assert.ok(signed.ok,signed.error);
  const {snapshot}=await api({...guest,action:'contract'},{});
  const handoff=eventMenu(snapshot,0);
  assert.equal(!!snapshot.menu.plans[0].itemsLater,!named);
  assert.match(handoff.mealInstructions[0].note,/Gold.*up to 4/);
  assert.deepEqual(handoff.menus.flatMap(m=>m.dishes),named?['Pea samosa']:[]);
  const event={id:'example'};
  db.exec('CREATE TABLE IF NOT EXISTS ops_event_sheet(event_id TEXT,payload TEXT)');
  db.prepare('INSERT INTO ops_event_sheet(event_id,payload) VALUES(?,?)').run(event.id,JSON.stringify(handoff));
  const po=await contractPOInputs(env.DB,{event});
  assert.deepEqual(po.mealSummary||[],named?['Dinner · Single Menu · Pea samosa']:[]);
  assert.deepEqual(await contractPOInputs(env.DB,{event,order:{id:'locked'}}),{});
 }
});
