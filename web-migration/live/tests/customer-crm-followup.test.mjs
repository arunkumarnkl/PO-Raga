import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {customerCRM} from '../customer-crm.mjs';
import {writeFollowup,readFollowups,followupKeys,cleanFollowup} from '../followup-calendar.mjs';
function fixture(){
 const db=new DatabaseSync(':memory:');
 db.exec(readFileSync(new URL('../migrations/20270102_followup_calendar.sql',import.meta.url),'utf8'));
 db.exec(`CREATE TABLE sales_cases(id TEXT,owner TEXT,stage TEXT,data TEXT,updated TEXT);
 CREATE TABLE sales_records(case_id TEXT,stamp TEXT,action TEXT);
 CREATE TABLE sales_receipts(case_id TEXT,amount INTEGER);
 CREATE TABLE event_account_entries(account TEXT,revision INTEGER,detail TEXT,action TEXT,stamp TEXT,actor TEXT);`);
 const adapter={prepare(q){return {bind(...args){return {
  async all(){return {results:db.prepare(q).all(...args)}},
  async first(){return db.prepare(q).get(...args)||null},
  async run(){return {meta:{changes:Number(db.prepare(q).run(...args).changes)}}}
 }}}},async batch(stmts){db.exec('BEGIN');try{const out=[];for(const s of stmts)out.push(await s.run());db.exec('COMMIT');return out}catch(e){db.exec('ROLLBACK');throw e}}};
 return {db,adapter};
}
test('CRM saves, scopes, audits and computes confirmed bookings',async()=>{
 const {db,adapter}=fixture(),run=(action,input={},actor='sales',allAccess=false)=>customerCRM(adapter,{actor,allAccess,action,input,payable:d=>d.lines.reduce((n,l)=>n+l.price*l.qty,0)});
 const v={name:'Example',email:'Example@example.test',type:'Business',status:'Unknown'};
 const saved=await run('crm-save',v);assert.equal(saved.ok,true);
 assert.equal((await run('crm-save',{...v,rev:'stale'})).status,409);
 assert.equal((await run('crm-save',{...v,rev:saved.rev},'other')).status,403);
 assert.equal((await run('crm-save',{...v,rev:saved.rev,status:'Granted'})).status,422);
 const opt=await run('crm-save',{...v,rev:saved.rev,status:'Withdrawn',evidence:'Requested withdrawal'});assert.equal(opt.ok,true);
 assert.equal((await run('crm-save',{...v,rev:opt.rev,status:'Granted',evidence:'New form'})).status,422);
 db.prepare('INSERT INTO sales_cases VALUES(?,?,?,?,?)').run('a','sales','Confirmed',JSON.stringify({client:'Example',email:v.email,lines:[{qty:2,price:10000}],functions:[],requests:[]}), '2027-01-01');
 db.prepare('INSERT INTO sales_records VALUES(?,?,?)').run('a','2027-01-01','confirm');
 db.prepare('INSERT INTO sales_receipts VALUES(?,?)').run('a',5000);
 const list=await run('crm-list');assert.equal(list.rows[0].orders,1);assert.equal(list.rows[0].spend,5000);assert.equal(list.rows[0].balance,15000);assert.equal(list.rows[0].status,'Withdrawn');
 assert.equal((await run('crm-list',{},'other')).rows.length,0);
 db.close();
});
test('follow-ups support scoped edits, completion, revision checks and deletion',async()=>{
 const {db,adapter}=fixture(),keys=followupKeys('event','sale');
 const input={id:crypto.randomUUID(),revision:0,action:'save',title:'Call client',type:'Call',ownerRole:'Sales',start:'2027-01-05T10:00',end:'2027-01-05T10:30',reminder:'2027-01-05T09:30',notes:''};
 assert.equal(cleanFollowup({...input,end:input.start}),null);
 const write=x=>writeFollowup(adapter,{keys,actor:'sales',input:x});
 assert.equal((await write(input)).ok,true);
 assert.equal((await readFollowups(adapter,keys)).length,1);
 assert.equal((await readFollowups(adapter,['planning:other'])).length,0);
 assert.equal((await write({...input,revision:1,action:'complete'})).ok,true);
 assert.equal((await write({...input,revision:1,action:'delete'})).status,409);
 assert.equal((await write({...input,revision:2,action:'reopen'})).ok,true);
 assert.equal((await write({...input,revision:3,action:'delete'})).ok,true);
 assert.equal((await readFollowups(adapter,keys)).length,0);db.close();
});
test('due reminders project only to the linked event and assigned sales owner',async()=>{
 const {plannerFollowupTasks,salesFollowupReminders}=await import('../followup-calendar.mjs');
 const {db,adapter}=fixture();
 db.prepare('INSERT INTO sales_cases VALUES(?,?,?,?,?)').run('sale','sales','Confirmed',JSON.stringify({planningIds:['event']}),'2027-01-01');
 db.exec('ALTER TABLE sales_cases ADD COLUMN event_id TEXT');db.prepare("UPDATE sales_cases SET event_id='event'").run();
 const input={id:crypto.randomUUID(),revision:0,action:'save',title:'Call',type:'Call',ownerRole:'Sales',start:'2027-01-05T10:00',end:'2027-01-05T10:30',reminder:'2027-01-05T09:30',notes:''};
 await writeFollowup(adapter,{keys:followupKeys('event','sale'),actor:'sales',input});
 assert.equal((await salesFollowupReminders(adapter,{actor:'sales',now:'2027-01-05T09:30'})).length,1);
 assert.equal((await salesFollowupReminders(adapter,{actor:'other',now:'2027-01-05T09:30'})).length,0);
 await writeFollowup(adapter,{keys:followupKeys('event','sale'),actor:'sales',input:{...input,id:crypto.randomUUID(),ownerRole:'Planner'}});
 assert.equal((await plannerFollowupTasks(adapter,[{id:'event',date:'2027-02-01'}],'2027-01-05')).length,1);
 db.close();
});
