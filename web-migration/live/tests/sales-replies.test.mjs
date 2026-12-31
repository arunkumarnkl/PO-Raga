import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {salesRoute} from '../sales.mjs';
import {salesPage} from '../sales-page.mjs';

test('both proposal pages compile',async()=>{
 for(const client of [true,false]){
  const html=await salesPage(client).text();
  new Function(html.match(/<script[^>]*>([\s\S]*)<\/script>/)[1]);
 }
});

test('Sales replies are revision checked and preserve signed terms',async t=>{
 const db=new DatabaseSync(':memory:');
 t.after(()=>db.close());
 db.exec(readFileSync(new URL('../migrations/20261223_sales_proposals.sql',import.meta.url),'utf8'));
 db.exec(readFileSync(new URL('../migrations/20261223c_sales_studio.sql',import.meta.url),'utf8'));
 const DB={
  prepare:q=>({bind:(...args)=>{
   const stmt=db.prepare(q);
   return {first:()=>stmt.get(...args),all:()=>({results:stmt.all(...args)}),run:()=>({meta:stmt.run(...args)})};
  }}),
  batch:stmts=>stmts.map(s=>s.run())
 };
 db.exec('CREATE TABLE weekly_planning_state (singleton INTEGER PRIMARY KEY, payload TEXT)');
 const data={signature:{name:'A Client',revision:2},lines:[{qty:2,price:500}],notes:'internal',requests:[{text:'Extra course?',afterSignature:true}]};
 const proof=Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode('case:key:code'))).toString('hex');
 db.prepare("INSERT INTO sales_cases VALUES('case','rep',3,'Confirmed',?,'today',?,'2999-01-01','event')").run(JSON.stringify(data),proof);
 db.exec("INSERT INTO sales_profiles VALUES('rep','Rep','rep@example.org','',1)");
 const rep={id:'rep'},origin='https://example.org';
 const call=(action,session=rep,extra={})=>salesRoute(new Request(origin,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({action,id:'case',token:'key',code:'code',index:0,message:'Please confirm numbers',rev:3,...extra})}),{DB},{session,options:()=>({})});
 const count=async()=> (await (await call('list')).json()).rows[0].unanswered;
 assert.equal(await count(),1);
 for(const user of [null,{id:'finance',finance:true}])assert.equal((await call('reply',user)).ok,false);
 assert.equal((await call('reply',rep,{message:' '})).status,422);
 assert.equal((await call('reply')).status,200);
 assert.equal(await count(),0);
 assert.equal((await call('reply')).status,409);
 assert.equal((await call('reply',rep,{rev:4})).status,409);
 const view=await (await call('open',null)).json();
 assert.equal(view.stage,'Confirmed');
 assert.equal(view.event,'event');
 assert.equal(view.data.notes,undefined);
 assert.deepEqual(view.data.signature,data.signature);
 assert.deepEqual(view.data.lines,data.lines);
 assert.equal(view.data.requests[0].reply.message,'Please confirm numbers');
 assert.equal(db.prepare('SELECT actor FROM sales_records').get().actor,'rep');
});
