import test from 'node:test';
import assert from 'node:assert/strict';
import {accountRoute} from '../event-accounts.mjs';

test('General Manager planning scope does not confer finance write permissions',async()=>{
 for(const action of ['Payment','Reopen','Document','Extra','Decision','Cost','Release','Reconcile','Close','unknown']){
  const req=new Request('https://qa.test/api/event-accounts',{method:'POST',body:JSON.stringify({action,key:'test'})});
  const result=await accountRoute(req,{DB:{}},{role:'Standard user',generalManager:true},'OPM',false);
  assert.equal(result.status,403,action);
  assert.match((await result.json()).error,/view only/);
 }
});

import {fixture} from './account-fixture.mjs';
test('General Manager can list and read accounts, while Operations Manager keeps existing rights',async t=>{
 const {db,api}=fixture();
 t.after(()=>db.close());
 const gm={id:'staff',role:'Standard user',generalManager:true};
 const list=await api({action:'list'},'OPM',gm);
 assert.equal(list.readOnly,true);
 assert.ok(list.rows.length);
 const detail=await api({action:'open',key:'s:sample'},'OPM',gm);
 assert.equal(detail.readOnly,true);
 assert.equal(detail.account.key,'s:sample');
 assert.equal((await api({action:'list'})).readOnly,false);
});
