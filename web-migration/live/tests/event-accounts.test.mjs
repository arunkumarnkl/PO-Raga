import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fixture} from './account-fixture.mjs';
import {salesRoute} from '../sales.mjs';
import {eventCode,withReferences} from '../event-identity.mjs';
import {sha256Hex} from '../auth.mjs';
import {accountPage} from '../event-accounts-page.mjs';
import {readFileSync} from 'node:fs';
const sample=process.env.ACCOUNT_SAMPLE?JSON.parse(readFileSync(process.env.ACCOUNT_SAMPLE,'utf8')):undefined;
const make=t=>{const f=fixture(sample);t.after(()=>f.db.close());return f};
const date='2026-01-01',payment={date,amount:25,method:'Bank transfer',ref:'test1'};
const success=x=>assert.equal(x.ok,true,x.error);
test('Event 3 · one linked account, formatted booking reference, exact signed schedule, no invented profit',async t=>{
 const {api,open,DB,event}=make(t);
 const a=await open(),list=await api({action:'list'});
 assert.equal(list.rows.length,1);assert.equal(a.no,'3');assert.equal(a.bookingCode,'300205-ADP-SAMPLECLIENT');
 assert.equal(a.totals.gross,100);assert.equal(a.totals.paid,0);assert.equal(a.totals.balance,100);
 assert.equal(a.totals.profit,null);assert.deepEqual(a.schedule.map(x=>x.amount),[25,38,37]);
 assert.equal((await api({action:'open',key:'e:'+event.id})).account.key,a.key);
 const plan=await withReferences(Response.json({role:'OPM',state:{events:[event]}}),DB);
 assert.equal((await plan.json()).state.events[0].bookingCode,a.bookingCode);
 assert.equal(eventCode('2027-01-02','Hilton Syon Park','Shah'),'270102-HSP-SHAH');
 assert.equal(eventCode('2027-01-02','Syon House Conservatory','De Silva'),'270102-SHC-DESILVA');
 new Function((await accountPage().text()).match(/<script[^>]*>([\s\S]+)<\/script>/)[1])
});
test('Event 3 · VAT, supplier bills and cashflow, partial payments, credits, refunds, stale writes and role restrictions',async t=>{
 const {api,open,post}=make(t);
 const old=await open();
 success(await post('VAT',{keyIgnored:1,rate:20,item:old.lines[0].key}));
 success(await post('Payment',payment));
 assert.ok((await api({...payment,key:old.key,action:'Payment',rev:old.rev,planRev:1,caseRev:7})).error);
 assert.ok((await post('Payment',payment)).error);
 assert.ok((await post('Payment',{...payment,ref:'xx'},'GM')).error);
 success(await post('Refund',{...payment,amount:5,reason:'Returned',ref:'test2'}));
 success(await post('Credit',{date,amount:10,label:'Reduction',vat:0,ref:'note'}));
 success(await post('Cost',{phase:'estimated',label:'Food',amount:45,date,ref:'plan'}));
 const cost=(await open()).costs.at(-1);
 success(await post('Cost',{phase:'actual',link:cost.source,supplier:true,amount:40,date,ref:'bill'}));
 success(await post('Supplier payment',{amount:25,date,ref:'supp',bill:'bill'}));
 const a=await open();assert.equal(a.totals.projected,40);assert.equal(a.totals.net,73);
 assert.equal(a.totals.supplierDue,15);assert.equal(a.totals.paid,20);assert.equal(a.totals.balance,70);
 assert.ok((await post('Reconcile',{reason:'test'})).error);
 const sales=(await api({action:'open',key:a.key},null,{id:'sales'},true)).account;
 assert.equal(sales.costs,undefined);assert.equal(sales.totals.profit,undefined);assert.equal(sales.history,undefined);
 assert.ok((await api({action:'open',key:a.key},'Planner',{id:'else'})).error)
});
test('Event 3 · only reviewed add-ons reach a valid private portal and acceptance is revision checked',async t=>{
 const {api,open,post,db,env,data}=make(t);
 const origin='https://ragasaan-po-live.arunkumarnkl.workers.dev';
 db.prepare("UPDATE sales_cases SET invitation=?,expires='2099-01-01'").run(await sha256Hex('sample:token:code'));
 const guest=async(action,x={})=>(await salesRoute(new Request(origin+'/proposal',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({id:'sample',action,rev:7,token:'token',code:'code',...x})}),env,{accountsEnabled:true})).json();
 success(await post('Extra',{kind:'Chargeable',label:'Additional guest',qty:2,rate:50,vat:20,mode:'Exclusive',due:'2030-01-01'}));
 assert.equal((await guest('open')).account.extras.length,0);
 assert.ok((await post('Decision',{id:1,status:'Accepted',reason:'Skip'})).error);
 success(await post('Decision',{id:1,status:'Offered',reason:'private internal note'}));
 success(await post('Payment',payment));
 const r=await guest('open');assert.equal(r.paid,25);assert.equal(r.account.extras.length,1);
 assert.doesNotMatch(JSON.stringify(r),/private internal note|test1|supplierDue|knownCost|actualCost/);
 const x={accountRev:r.account.rev,extra:1,name:'Test Client',email:data.email,status:'Accepted'};
 assert.ok((await guest('accountDecision',{...x,code:'wrong'})).error);
 success(await guest('accountDecision',x));assert.ok((await guest('accountDecision',x)).error);
 assert.equal((await open()).totals.gross,220);assert.equal((await guest('open')).supplements[0].amount,120);
 assert.equal((await api({action:'list'})).rows.length,1);
});
test('Direct Planning event has a separate manual contract, review and locked closure',async t=>{
 const {api,db}=make(t);
 db.prepare('UPDATE weekly_planning_state SET payload=json_insert(payload,\'$.events[#]\',json(?))').run(JSON.stringify({id:'other',no:'4',date:'2025-04-04',sessions:[]}));
 const key='e:other',go=async(action,x,role='OPM')=>{
  const {rev,planRev}=(await api({action:'open',key})).account;
  return api({action,key,rev,planRev,...x},role)
 };
 success(await go('Contract',{amount:200,vat:0,mode:'Inclusive',due:date,ref:'direct'}));
 success(await go('Payment',{...payment,amount:200}));
 success(await go('Cost',{amount:70,phase:'actual',date,ref:'cost',label:'Kitchen'}));
 success(await go('Reconcile',{reason:'balanced'}));
 assert.ok((await go('Close',{reason:'Not permitted'})).error);
 success(await go('Close',{reason:'Reviewed'},'GM'));
 assert.ok((await go('Refund',{...payment,ref:'bad'})).error);
 assert.equal((await api({action:'open',key})).account.totals.profit,130);
 success(await go('Reopen',{reason:'Correction'},'GM'))
});
import {createPlanningEventFromSheet} from '../weekly-planning.mjs';
test('Three days · one signed contract, one deposit, atomic Planning and shared costs',async t=>{
 const {db,DB,env,api,post,open}=make(t);
 db.exec('DELETE FROM weekly_planning_state; DELETE FROM sales_cases;');
 DB.batch=stmts=>Promise.all(stmts.map(s=>s.run()));
 const venues=[{id:'a',name:'Hilton Syon Park'},{id:'b',name:'Addington Palace'},{id:'c',name:'Syon House Conservatory'}];
 db.prepare("INSERT OR REPLACE INTO po_master_snapshots(dataset,payload,row_count) VALUES('venue',?,3)").run(JSON.stringify([['id','name'],...venues.map(v=>[v.id,v.name])]));
 const session={id:'sales',role:'Admin'},create=input=>createPlanningEventFromSheet(DB,session,{role:'OPM'},input,true);
 const staff={session,options:async()=>({venues,eventTypes:['Wedding']}),profileFor:async()=>({display_name:'Kumar'}),create};
 const call=async(body,client=false)=>(await salesRoute(new Request('https://example.test',{method:'POST',headers:{Origin:'https://example.test','Content-Type':'application/json'},body:JSON.stringify(body)}),env,{accountsEnabled:true,...(client?{}:staff)})).json();
 const data={title:'Test booking',client:'QA Patel',email:'qa@example.invalid',date:'2030-02-05',venueId:'a',type:'Wedding',firstFunction:'Sangeet',terms:'QA',media:[],lines:[{title:'Dinner',price:100,qty:1}],sessions:[{name:'Dinner',pax:100}],functions:['Wedding','Reception'].map((name,i)=>({name,venueId:venues[i+1].id,meal:'Dinner',date:'2030-02-0'+(6+i),pax:125+i,price:200})),schedule:[{name:'Deposit',amount:25,due:'2029-01-01'},{name:'Balance',amount:475,due:'2030-01-01'}]};
 const save=await call({action:'save',data});success(save);
 db.prepare("UPDATE sales_cases SET id='sample' WHERE id=?").run(save.id);
 const id='sample',invite=await call({action:'share',id,rev:1});success(invite);
 const auth={id,token:invite.link.split('/').at(-1),code:invite.code};
 success(await call({...auth,action:'sign',rev:2,name:data.client,email:data.email,accept:true},true));
 const confirm=()=>call({action:'confirm',id,rev:3});
 assert.match((await confirm()).error,/deposit/);
 success(await post('Payment',payment));
 const result=await confirm();success(result);
 const state=JSON.parse(db.prepare('SELECT payload FROM weekly_planning_state').get().payload);
 assert.equal(state.events.length,3);
 assert.equal(db.prepare('SELECT count(*) n FROM ops_event_sheet').get().n,3);
 const refs=await (await withReferences(Response.json({state,role:'OPM'}),DB)).json();
 assert.deepEqual(refs.state.events.map(e=>e.bookingCode),['300205-HSP-PATEL-01','300205-HSP-PATEL-02','300205-HSP-PATEL-03']);
 const copy=await call({...auth,action:'contract'},true);success(copy);assert.equal(copy.snapshot.functions.length,2);assert.ok(!copy.snapshot.planningIds);
 assert.equal((await api({action:'list'})).rows.length,1);
 const a=(await api({action:'open',key:'e:'+state.events[1].id})).account;
 assert.equal(a.key,'s:sample');assert.equal(a.totals.gross,500);assert.equal(a.totals.balance,475);
 for(const [i,functionCode] of ['',a.functions[1].code].entries())success(await post('Cost',{date,phase:'actual',label:'QA cost',ref:'cost'+i,amount:10,functionCode}));
 const final=await open();assert.equal(final.totals.actual,20);assert.equal(final.functions[1].actual,10);
 const conflict=await create([{date:'2030-02-04',title:'Earlier',venueId:'a',sessions:data.sessions},{date:data.date,title:'Clash',venueId:'a',sessions:data.sessions}]);
 assert.equal(conflict.error,'POTENTIAL_DUPLICATE_EVENT');
 assert.equal(JSON.parse(db.prepare('SELECT payload FROM weekly_planning_state').get().payload).events.length,3)
});
import {fixture as salesFixture} from './sales-fixture.mjs';
import {catalogue,eventMenu} from '../sales.mjs';
import {proposalDrinks} from '../drinks-package-api.mjs';
import {proposalCode} from '../event-identity.mjs';
test('Venue code override and combined catalogue map only to the selected function',async t=>{
 const {db,env,staff,api,data}=salesFixture();t.after(()=>db.close());
 const menu=await catalogue(env.DB),pkg=menu.packages.find(x=>x.type==='soft');
 const session='02 · Wedding · Dinner';
 staff.options=async()=>({venues:[{id:'v',name:'Manor',shortCode:'XYZ',address:'Hall Road',contact:'Venue team'}],eventTypes:['Wedding']});
 data.functions=[{name:'Wedding',date:'2030-08-13',venueId:'v',meal:'Dinner',pax:70,price:50}];
 data.menu={food:[{...menu.dishes[0],session,course:'Starter'}],drinks:[{id:pkg.id,session,groups:[],revision:menu.revision}]};
 const result=await api({action:'save',data});success(result);
 const d=JSON.parse(db.prepare('SELECT data FROM sales_cases').get().data);
 assert.equal(proposalCode(d),'300812-XYZ-CLIENT');assert.equal(d.functions[0].address,'Hall Road');
 assert.deepEqual(eventMenu(d,0).menus,[]);assert.deepEqual(eventMenu(d,1).menus[0].dishes,['Pea samosa']);
 assert.equal(eventMenu(d,1).drinks[0].name,pkg.name);
 db.prepare("UPDATE sales_cases SET stage='Confirmed',event_id='a',data=?").run(JSON.stringify({...d,planningIds:['a','b']}));
 const event={id:'b',sessions:[{name:'Dinner'}]};
 assert.equal((await proposalDrinks(env.DB,event,menu.revision)).soft[0].packageId,pkg.id);
 assert.equal(await proposalDrinks(env.DB,event,menu.revision+1),null);
 assert.equal(await proposalDrinks(env.DB,{...event,id:'a'},menu.revision),null)
});
