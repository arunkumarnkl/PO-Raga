import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture} from './sales-fixture.mjs';

test('Lead metadata stays internal through signature and full deposit release',async t=>{
 const {api,data,db,staff}=fixture(); t.after(()=>db.close());
 data.lead={first:'Private',budget:500000,allergens:'Internal note',originalStatus:'C',secondEmail:'partner@example.test'};
 data.approval={actor:'fake'};
 const {id}=await api({action:'save',data});
 const {link,code}=await api({action:'share',id,rev:1});
 const guest=(action,extra={})=>api({id,token:link.split('/').at(-1),code,action,...extra},{});
 assert.equal((await guest('open')).data.lead,undefined);
 assert.ok((await guest('sign',{rev:2,name:'Example',email:data.email,accept:true})).ok);
 assert.equal((await guest('contract')).snapshot.lead,undefined);
 assert.equal((await api({action:'open',id})).data.lead.budget,500000);
 assert.match((await api({action:'confirm',id,rev:3})).error,/deposit/);
 const director={session:{id:'head',planningRole:'GM'}};
 assert.equal((await api({action:'list'},director)).rows[0].id,id);
 assert.ok((await api({action:'approve',id,rev:3},director)).error);
 const amount=data.schedule[0].amount;
 assert.ok((await api({action:'bank',id,rev:3,amount,reference:'Bank1'},{session:{id:'f',finance:true}})).ok);
 const [row]=(await api({action:'list'})).rows;
 assert.equal(row.paid,row.deposit);
 let calls=0;
 staff.create=async input=>{calls++;assert.equal(input.lead,undefined);return {ok:true,id:'planning'}};
 assert.equal((await api({action:'confirm',id,rev:3})).event,'planning');
 assert.ok((await api({action:'confirm',id,rev:4})).error);
 assert.equal(calls,1);
});
test('Unscheduled leads save privately and imported status cannot authorise a booking',async t=>{
 const {api,data,db}=fixture(); t.after(()=>db.close());
 data.date='';data.lead={status:'Confirmed'};
 assert.ok((await api({action:'save',data})).error);
 data.lead.status='Provisional';
 const {id}=await api({action:'save',data});assert.ok(id);
 assert.ok((await api({action:'share',id,rev:1})).error);
});
