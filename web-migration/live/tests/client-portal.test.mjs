import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture} from './sales-fixture.mjs';
import {notifyRelease} from '../sales-release-mail.mjs';
import {PRODUCTION_ORIGIN as origin} from '../public/menu-staging-origin.mjs';
import {journey} from './journey-fixture.mjs';
test('Unified invitation uses one five-digit PIN, locks failures and includes instructions in transactional messages',async t=>{
 const {db,api,env,data}=fixture();t.after(()=>db.close());
 env.AUTH_RATE_SECRET='test-key-'.repeat(5);
 const {id}=await api({action:'save',data});
 const v=await api({id,action:'share',rev:1});
 assert.match(v.code,/^\d{5}$/);
 assert.ok(v.message.includes(v.code)&&v.message.includes(v.link));
 const sent=[];
 const live={...env,MENU_PRODUCTION_ORIGIN:origin,MENU_PRODUCTION_ENABLED:'yes'};
 assert.equal(await notifyRelease(live,origin,{kind:'share',rev:2,id},{sender:async()=> 'test@example.invalid',send:async(e,msg)=>sent.push(msg)}),'Submitted');
 assert.ok(sent[0].body.includes(v.code)&&sent[0].body.includes(v.link.replace('https://example.test',origin)));
 const token=v.link.split('/').at(-1),open=code=>api({action:'open',id,token,code},{});
 assert.equal((await open(v.code)).ok,true);
 const wrong=v.code==='12345'?'54321':'12345';
 for(let i=0;i<5;i++)assert.ok((await open(wrong)).error);
 assert.ok((await open(v.code)).error);
 db.exec('UPDATE portal_attempts SET until=0');
 assert.equal((await open(v.code)).ok,true)
});
test('Confirmed event stays private until release and needs no second login',async t=>{
 const {client,db,manage,publish,code}=await journey(true);t.after(()=>db.close());
 assert.match(code,/^\d{5}$/);
 assert.ok(!(await client()).ok);
 assert.ok((await manage(publish)).ok);
 assert.ok((await client()).ok);
 assert.ok(!(await client({code:'invalid'})).ok);
 db.exec("UPDATE sales_cases SET invitation=NULL");
 assert.ok(!(await client()).ok)
});
