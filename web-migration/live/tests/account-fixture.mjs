import {DatabaseSync} from 'node:sqlite';
import {readdirSync,readFileSync} from 'node:fs';
import {accountRoute} from '../event-accounts.mjs';
export const sampleTitle='QA TEST 2412 · Proposal workflow · DO NOT BOOK';
export function fixture(sample){
 const db=new DatabaseSync(':memory:'),dir=new URL('../migrations/',import.meta.url);
 for(const f of readdirSync(dir).filter(s=>s.endsWith('.sql')).sort())db.exec(readFileSync(new URL(f,dir),'utf8'));
 const DB={prepare(sql){
  const stmt=db.prepare(sql);
  function bind(...args){return {bind,async first(){return stmt.get(...args)},async all(){return {results:stmt.all(...args)}},async run(){return {meta:stmt.run(...args)}}}}
  return bind()
 }};
 const event={title:sampleTitle,id:'event3',no:'3',date:'2030-02-05',venueId:'qa',sessions:[{name:'Dinner',pax:1,hall:'TEST ONLY'}],...sample?.event};
 const data={title:event.title,lead:{last:'Sample Client'},client:'QA Sample Client',email:'qa@example.invalid',date:event.date,venue:'Addington Palace',hall:'TEST ONLY',profile:{display_name:'Kumar'},sessions:event.sessions,signature:{revision:3},lines:[{title:'Demo',qty:1,price:100}],schedule:[{name:'Deposit',amount:25,due:'2026-12-24'},{name:'Second',amount:38,due:'2029-11-07'},{name:'Balance',amount:37,due:'2030-01-22'}],media:[],approval:{actor:'director'},...sample?.proposal};
 db.prepare("INSERT OR REPLACE INTO weekly_planning_state VALUES(1,1,?,'test',0)").run(JSON.stringify({events:[event],teams:[],staffRecords:[]}));
 db.prepare("INSERT INTO sales_cases(id,owner,rev,stage,data,event_id,updated) VALUES('sample','sales',7,'Confirmed',?,?,?)").run(JSON.stringify(data),event.id,new Date().toISOString());
 const env={DB},session={id:'staff'};
 async function api(x,role='OPM',user=session,sales=false){
  return (await accountRoute(new Request('https://example.test/api/event-accounts',{method:'POST',body:JSON.stringify(x)}),env,user,role,sales)).json()
 }
 const open=async()=> (await api({action:'open',key:'s:sample'})).account;
 const post=async (action,x={},role='OPM')=>{const {rev,key,caseRev,planRev}=await open();return api({rev,key,caseRev,planRev,action,...x},role)};
 return {db,DB,api,open,post,env,event,data}
}
