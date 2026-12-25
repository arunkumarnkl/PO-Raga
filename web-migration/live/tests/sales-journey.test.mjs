import assert from 'node:assert/strict';
import {test} from 'node:test';
import {fixture} from './sales-fixture.mjs';
import {journey} from './journey-fixture.mjs';
import {salesPage} from '../sales-page.mjs';
import {notifyRelease} from '../sales-release-mail.mjs';
import {PRODUCTION_ORIGIN as origin} from '../public/menu-staging-origin.mjs';
const noCosts=v=>assert.doesNotMatch(JSON.stringify(v),/staffBudget|971353|profitability|privateEstimate/);
const roles=(staff,planningRole,role='User')=>({...staff,session:{id:'rep',role,planningRole}});
const login=(id,invite)=>({id,token:invite.link.split('/').at(-1),code:invite.code});
test('Private costing, staff permissions, date order, signed copy and delivery isolation',async t=>{
 const {db,env,data,staff,api}=fixture();t.after(()=>db.close());
 const admin=roles(staff,'OPM','Admin'),budget={variable:971353,fixed:25000,vat:2000};
 const milestones={tasting:'2030-02-10',menu:'2030-04-01',final:'2030-08-01'};
 assert.ok((await api({action:'save',data:{...data,milestones:{...milestones,final:'2029-01-01'}}},admin)).error);
 const {id}=await api({action:'save',data:{...data,milestones},budget},admin);
 for(const role of [admin,roles(staff,'Finance'),roles(staff,'GM')]){
  assert.equal((await api({action:'list'},role)).costing,true);
  assert.deepEqual((await api({action:'open',id},role)).staffBudget,budget)
 }
 for(const role of [staff,roles(staff,'OPM')]){
  assert.equal((await api({action:'list'},role)).costing,false);
  noCosts(await api({action:'open',id},role))
 }
 const invite=await api({id,action:'share',rev:1});
 const auth=login(id,invite),client=(action,extra={})=>api({...auth,action,...extra},{});
 const view=await client('open');noCosts(view);assert.deepEqual(view.data.milestones,milestones);
 const bulletins=await client('updates');assert.equal(bulletins.bulletins.length,1);noCosts(bulletins);
 assert.ok((await client('updates',{code:'wrong'})).error);
 assert.ok((await client('milestones',{rev:2,milestones})).error);
 const sent=[],transport={sender:async()=> 'test@example.invalid',send:async(e,msg)=>sent.push(msg)};
 const live={...env,MENU_PRODUCTION_ORIGIN:origin,MENU_PRODUCTION_ENABLED:'yes'};
 const send=()=>notifyRelease(live,origin,{kind:'share',rev:2,id},transport);
 assert.equal(await send(),'Submitted');assert.equal(await send(),'Skipped');assert.equal(sent.length,1);
 assert.equal(sent[0].to,data.email);assert.ok(!sent[0].body.includes(invite.code));noCosts(sent);
 assert.ok((await client('sign',{rev:2,name:data.client,email:data.email,accept:true})).ok);
 assert.ok((await api({action:'milestones',id,rev:3,milestones:{...milestones,menu:'2030-05-03'}})).ok);
 const original=await client('contract');noCosts(original);assert.deepEqual(original.snapshot.milestones,milestones);
 assert.equal((await client('open')).data.milestones.menu,'2030-05-03');
 assert.doesNotMatch(await salesPage(true,true).text(),/function privateEstimate|Cost per meal guest|estimated profit/);
});
test('Tasting ratings use approved dishes, respect course limits and are separate from menu selections',async t=>{
 const {db,api,data}=fixture();t.after(()=>db.close());
 const menu={plans:[{session:'Dinner',style:'Mixed',courses:[{course:'Starter',style:'Plated Service',limit:1}]}],food:[],drinks:[]};
 const {id}=await api({action:'save',data:{...data,menu}});
 const auth=login(id,await api({action:'share',id,rev:1}));
 const dish=(await api({...auth,action:'catalogue'},{})).dishes[0];
 const vote={...dish,score:5,name:'Invented name',favourite:true};
 const request=extra=>api({...auth,action:'request',rev:2,choices:[],food:[],drinks:[],ratings:[vote],...extra},{});
 for(const invalid of [{score:6},{score:-1},{score:1.5},{id:'other'},{revision:100}])assert.ok((await request({ratings:[{...vote,...invalid}]})).error);
 assert.ok((await request({ratings:[vote,vote]})).error);
 const chosen={...dish,course:'Starter',session:'Dinner'};
 assert.ok((await request({food:[chosen,chosen]})).error);
 assert.ok((await request({food:[chosen]})).ok);
 const r=await api({id,action:'open'}),entry=r.data.requests[0];
 assert.equal(entry.ratings[0].name,dish.name);assert.equal(entry.ratings[0].score,5);assert.ok(entry.ratings[0].favourite);
 assert.equal(entry.selections[0].name,dish.name);assert.deepEqual(r.data.menu.food,[]);
 assert.equal(r.stage,'Changes requested')
});
test('Publication alerts require a bound live menu, one email per release and no exposure after revocation',async t=>{
 const {client,manage,publish,db,env}=await journey();t.after(()=>db.close());
 const updates=async()=> (await client({action:'updates'})).json();
 const initial=await updates();
 assert.ok((await manage(publish)).ok);
 const current=await updates();assert.equal(current.bulletins.length,initial.bulletins.length+1);
 const link=db.prepare('SELECT id FROM ms_client_links').get().id;
 const event={eventId:'e1',link,binding:publish.binding};
 let sent=0;
 const send=()=>notifyRelease(env,origin,event,{sender:async()=> 'test@example.invalid',send:async()=>{sent++}});
 assert.equal(await send(),'Submitted');assert.equal(await send(),'Skipped');assert.equal(sent,1);
 assert.ok(!JSON.stringify(current).includes(publish.binding));
 db.exec('UPDATE ms_client_links SET revoked_at=CURRENT_TIMESTAMP');
 assert.deepEqual(await updates(),initial);assert.equal(await send(),'Expired')
});
