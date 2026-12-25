import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture} from './account-fixture.mjs';
import {salesRoute,eventMenu} from '../sales.mjs';
import {mealRows} from '../sales-updates.mjs';
import {mapOffers,prepareSetups,planningSessions} from '../sales-menu-extras.mjs';
import {sha256Hex} from '../auth.mjs';
test('Pending extras affect neither meals nor staffing before planner review, Director approval and client agreement',async t=>{
 const {db,DB,event,data,env}=fixture();t.after(()=>db.close());
 DB.batch=async stmts=>{db.exec('BEGIN');try{const r=[];for(const s of stmts)r.push(await s.run());db.exec('COMMIT');return r}catch(e){db.exec('ROLLBACK');throw e}};
 data.venueId=event.venueId;
 const id='sample',token='test',code='pass',origin='https://example.test';
 for(const kind of ['Live Station','Dessert','Late Night Snack'])data.lines.push({title:kind,qty:1,price:500,extra:true,menuSetup:{kind,session:'Dinner'}});
 mapOffers(data,structuredClone(data.lines));
 const notes=eventMenu(data,0).mealInstructions;
 assert.match(notes[0].note,/Pending add-on · Live Station/);
 assert.match(notes[0].note,/Dessert · Buffet/);
 assert.equal(mealRows(data).length,1);
 db.prepare('UPDATE sales_cases SET data=?,invitation=?,expires=?').run(JSON.stringify(data),await sha256Hex(id+':'+token+':'+code),'2099-01-01');
 db.prepare("INSERT OR REPLACE INTO ops_event_sheet(event_id,revision,status,payload,updated_by) VALUES(?,1,'Draft',?,'test')").run(event.id,JSON.stringify({eventInfo:{sessions:event.sessions},mealInstructions:notes}));
 const post=async(role,action,rev,args={})=>{
  const session=role?{id:role,planningRole:role}:null;
  const request=new Request(origin,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({id,token,code,action,rev,...args})});
  return (await salesRoute(request,env,{session,accountsEnabled:true})).json()
 };
 const menu={plans:[{session:'Dinner',style:'Plated Service',courses:[{course:'Starter',style:'Plated Service',limit:1},{course:'Dessert',style:'Plated Service',limit:1}]}],food:[],drinks:[]};
 const rows=mealRows(data),snack={index:3,limit:4};
 const review={rows,description:'Station setup and snacks',due:'2030-02-01',amount:1500,menu,setups:[{index:1,limit:2},{index:2,limit:3},snack]};
 for(const key of ['pax','style']){
  assert.match((await post('OPM','reviewChange',7,review)).error,/guests and service/);
  snack[key]=key==='pax'?42:'Buffet'
 }
 const r=await post('OPM','reviewChange',7,review);assert.ok(r.ok,r.error);
 const ack={index:0,quoteRevision:8,name:'Test',email:data.email,accept:true};
 assert.ok((await post(null,'decide',8,ack)).error);
 const approval=await post('GM','approveChange',8,ack);assert.ok(approval.ok,approval.error);
 const read=()=>JSON.parse(db.prepare('SELECT payload FROM ops_event_sheet').get().payload);
 assert.equal(read().eventInfo.sessions.length,1);
 const ok=await post(null,'decide',9,ack);assert.ok(ok.ok,ok.error);
 const sheet=read(),events=JSON.parse(db.prepare('SELECT payload FROM weekly_planning_state').get().payload).events;
 for(const [meal,late] of [sheet.eventInfo.sessions,events[0].sessions]){
  assert.equal(meal.style,'Mixed');
  assert.deepEqual(meal.courseSelection,[{course:'Starter',style:'Plated Service'},{course:'Dessert',style:'Buffet'},{course:'Live Station',style:'Live Station'}]);
  assert.equal(late.name,'Late Night Snack');assert.equal(late.pax,42);assert.equal(late.style,'Buffet')
 }
 const next=JSON.parse(db.prepare('SELECT data FROM sales_cases').get().data);
 assert.equal(mealRows(next).length,2);assert.ok(next.lines.slice(1).every(l=>l.menuSetup.confirmed));
 assert.doesNotMatch(JSON.stringify(sheet.mealInstructions),/Pending add-on/);
 assert.ok((await post(null,'decide',9,ack)).error);
 assert.equal(read().eventInfo.sessions.length,2);
});
test('Snack session belongs only to its selected multi-day function',()=>{
 const d={functions:[{name:'Wedding',meal:'Dinner',hall:'B',pax:100}],sessions:[{name:'Dinner',pax:70}],lines:[{extra:true}]};
 mapOffers(d,[{menuSetup:{kind:'Late Night Snack',session:'02 · Wedding · Dinner'}}]);
 const menu={food:[],drinks:[],plans:[]};
 const {additional}=prepareSetups(d,[{index:0,pax:24,limit:2,style:'Bowl Food'}],menu);
 d.menu=menu;d.additional=additional;
 assert.equal(planningSessions(d,0).length,1);assert.equal(planningSessions(d,1)[1].pax,24);
 assert.equal(mealRows(d).at(-1).name,'02 · Wedding · Late Night Snack');
 assert.equal(eventMenu(d,0).mealInstructions,undefined);
 assert.equal(eventMenu(d,1).mealInstructions[0].session,'Late Night Snack');
});
