import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {DatabaseSync} from "node:sqlite";
import {salesRoute,ready,packageItems} from "../sales.mjs";
const db=new DatabaseSync(':memory:');
db.exec(readFileSync(new URL('../migrations/20261223_sales_proposals.sql',import.meta.url),'utf8'));
 db.exec(readFileSync(new URL('../migrations/20261223c_sales_studio.sql',import.meta.url),'utf8'));
db.exec("INSERT INTO sales_profiles VALUES('s','Sales','sales@example.test','',1)");
db.exec('CREATE TABLE weekly_planning_state (singleton INTEGER PRIMARY KEY, payload TEXT)');
const DB={prepare(q){return {bind(...args){const s=db.prepare(q);return {first:()=>s.get(...args),all:()=>({results:s.all(...args)}),run:()=>({meta:s.run(...args)})}}}},batch:batch=>batch.map(x=>x.run())};
const options=async()=>({venues:[{id:'v',name:'Venue'}],eventTypes:['Wedding']});
let bookings=0;
const staff={session:{id:'s'},options,create:async e=>{assert.equal(e.sessions[0].pax,100);bookings++;return {ok:true,id:'planning-1'}}};
const origin='https://example.test';
const api=async(x,ctx=staff)=>{const r=await salesRoute(new Request(origin+'/',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(x)}),{DB},ctx);return r.json()};
test('Signed revision, add-on requests, independent payment, scoped access and booking confirmation',async()=>{
 const data={title:'Wedding',date:'2030-07-02',client:'Example',venueId:'v',type:'Wedding',email:'client@example.test',media:[],sessions:[{name:'Lunch',pax:100}],notes:'internal',terms:'Sample terms',lines:[{title:'Lunch',qty:100,price:5000},{title:'Juice',qty:100,price:500,extra:true}],schedule:[{name:'Deposit',amount:500000,due:'2030-01-01'}]};
 const {id}=await api({action:'save',data});assert.ok(id);
 assert.ok((await api({action:'confirm',id,rev:1})).error);
 const {link,code}=await api({action:'share',id,rev:1});
 const auth={id,code,token:link.split('/').at(-1)};
 const guest=(action,x={})=>api({...auth,action,...x},{});
 assert.ok((await guest('open',{code:'incorrect'})).error);
 const view=await guest('open');assert.equal(view.stage,'Viewed');assert.equal(view.data.notes,undefined);
 assert.ok((await guest('request',{rev:2,choices:[0]})).error);
 assert.ok((await guest('sign',{rev:2,name:'Client',email:data.email,accept:true})).ok);
 const signed=await guest('open');assert.equal(signed.data.signature.revision,2);
 assert.ok((await api({id,action:'save',rev:3,data})).error);
 assert.ok((await guest('request',{rev:3,choices:[1],text:'Add drinks'})).ok);
 assert.deepEqual((await guest('open')).data.signature,signed.data.signature);
 const {snapshot}=await guest('contract');
 assert.deepEqual(snapshot,signed.data);
 assert.equal(snapshot.inviteToken,undefined);
 assert.equal(snapshot.notes,undefined);
 assert.equal(snapshot.requests,undefined);
 assert.ok((await guest('contract',{code:'wrong'})).error);
 assert.match((await api({id,rev:4,action:'confirm'})).error,/deposit/);
 assert.equal((await guest('open')).paid,0);
 const bank={id,rev:4,action:'bank',amount:25000,reference:'B1'};
 assert.ok((await api(bank)).error);
 const finance={session:{id:'f',finance:true}};
 assert.ok((await api(bank,finance)).ok);assert.ok((await api(bank,finance)).error);
 assert.equal((await guest('open')).paid,25000);
 assert.match((await api({id,rev:4,action:'confirm'})).error,/deposit/);
 assert.ok((await api({id,rev:4,action:'approve',reason:'Early release'})).error);
 assert.ok((await api({id,rev:4,action:'approve',reason:'Early release'},{session:{id:'director',planningRole:'GM'}})).ok);
 assert.equal((await guest('open')).data.approval,undefined);
 assert.ok((await api({id,rev:5,action:'confirm'})).ok);
 assert.ok((await api({id,rev:5,action:'confirm'})).error);assert.equal(bookings,1);
 const reply={action:'reply',id,rev:6,index:0,message:'Consider a juice bar.'};
 assert.equal((await api({action:'list'})).rows[0].unanswered,1);
 assert.ok((await guest('reply',reply)).error);
 assert.ok((await api(reply,finance)).error);
 assert.ok((await api({...reply,message:'   '})).error);
 assert.ok((await api(reply)).ok);
 assert.ok((await api(reply)).error);
 assert.ok((await api({...reply,rev:7})).error);
 const reviewed=await guest('open');
 assert.equal(reviewed.data.requests[0].reply.message,reply.message);
 assert.equal(reviewed.stage,'Confirmed');
 for(const k of ['signature','lines','schedule'])assert.deepEqual(reviewed.data[k],signed.data[k]);
 assert.equal(reviewed.paid,25000);
 assert.equal((await api({action:'list'})).rows[0].unanswered,0);
 assert.ok((await api({action:'revoke',id,rev:7})).ok);assert.ok((await guest('open')).error);
 assert.equal(db.prepare('SELECT count(*) n FROM sales_records').get().n,7);
 assert.throws(()=>ready({...signed.data,schedule:[]}));
});

test('Drinks choices stay within the selected group and its limit',()=>{
 const pkg={groups:[{id:'juice',name:'Juice',limit:1,choices:[{label:'Apple'},{label:'Orange'}]},{id:'water',fixed:true,choices:[{label:'Still'}]}]};
 const apple={id:'juice',labels:['Apple']};
 assert.deepEqual(packageItems(pkg,[apple]),['Juice · Apple']);
 for(const invalid of [[apple,apple],[{id:'juice',labels:['Apple','Orange']}],[{id:'water',labels:['Still']}],[{id:'juice',labels:['Still']}],[{id:'missing',labels:[]}]]){
  assert.throws(()=>packageItems(pkg,invalid));
 }
});


test('Meal attendance is revision checked, reaches Sales and preserves the signed snapshot',async()=>{
 const data={title:'Two meals',date:'2030-07-02',client:'Test',venueId:'v',type:'Wedding',email:'client@example.test',media:[],sessions:[{name:'Lunch',pax:100},{name:'Dinner',pax:180}],terms:'Sample terms',lines:[{title:'Day',qty:1,price:500000}],schedule:[{name:'Deposit',amount:500000,due:'2030-01-01'}]};
 const {id}=await api({action:'save',data});
 const {link,code}=await api({action:'share',id,rev:1});
 const guest=(action,x={})=>api({id,code,token:link.split('/').at(-1),action,...x},{});
 const guestCounts=[{name:'Lunch',pax:90},{name:'Dinner',pax:200}];
 for(const counts of [[],guestCounts.slice(1),[...guestCounts].reverse(),...[0,-1,2.5,100001,'80'].map(pax=>[{name:'Lunch',pax},guestCounts[1]])]){
  assert.ok((await guest('guests',{rev:2,guestCounts:counts})).error);
 }
 assert.ok((await guest('guests',{rev:2,guestCounts})).ok);
 assert.ok((await guest('guests',{rev:3,guestCounts})).error);
 const view=await guest('open');
 assert.equal(view.done[5],true);
 assert.match(view.data.requests[0].text,/Dinner · 200 guests \(\+20 vs 180\)/);
 assert.ok((await guest('sign',{rev:3,name:'Client',email:data.email,accept:true})).ok);
 const revised=[guestCounts[0],{name:'Dinner',pax:210}];
 assert.ok((await guest('guests',{rev:3,guestCounts:revised})).error);
 assert.ok((await guest('request',{rev:4,guestCounts:revised,choices:[0]})).error);
 assert.deepEqual((await guest('open')).data.guestCounts,guestCounts);
 assert.ok((await guest('request',{rev:4,guestCounts:revised,choices:[],text:'Add tea'})).ok);
 const after=await guest('open');
 assert.equal(after.stage,'Signed');
 assert.deepEqual(after.data.guestCounts,revised);
 assert.deepEqual(after.data.sessions,view.data.sessions);
 assert.deepEqual(after.data.schedule,view.data.schedule);
 assert.deepEqual((await guest('contract')).snapshot.guestCounts,guestCounts);
 assert.equal((await api({action:'list'})).rows.find(r=>r.id===id).unanswered,3);
});

test('A single meal accepts the previous form and a changed meal requires reconfirmation',async()=>{
 const data={title:'One meal',date:'2030-07-02',client:'Test',venueId:'v',type:'Wedding',email:'client@example.test',media:[],sessions:[{name:'Lunch',pax:100}],terms:'Sample terms',lines:[{title:'Day',qty:1,price:500000}],schedule:[{name:'Deposit',amount:500000,due:'2030-01-01'}]};
 const {id}=await api({action:'save',data});
 const {link,code}=await api({action:'share',id,rev:1});
 assert.ok((await api({action:'guests',id,rev:2,code,token:link.split('/').at(-1),guests:95},{})).ok);
 assert.ok((await api({action:'save',id,rev:3,data:{...data,notes:'Contact venue'}})).ok);
 assert.equal((await api({action:'open',id})).done[5],true);
 data.sessions[0].name='Dinner';
 assert.ok((await api({action:'save',id,rev:4,data})).ok);
 const reopened=await api({action:'open',id});
 assert.equal(reopened.done[5],false);
 assert.equal(reopened.data.guestCounts,undefined);
 assert.match(reopened.data.requests[0].text,/Lunch · 95/);
});
