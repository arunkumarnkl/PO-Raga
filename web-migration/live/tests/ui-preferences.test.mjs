import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {uiPreferences,validUiPreferences} from '../ui-preferences.mjs';
import {tableLayouts} from '../table-layouts.mjs';

function fixture(){
 const db=new DatabaseSync(':memory:');
 const DB={prepare(sql){const bind=(...args)=>{const s=db.prepare(sql);return {
  first:()=>s.get(...args),all:()=>({results:s.all(...args)}),run:()=>({meta:s.run(...args)})};};return {bind,...bind()};}};
 const helpers={json:x=>Response.json(x),fault:(status,error)=>Response.json({error},{status}),
  body:r=>r.json(),csrfOkay:(r,s)=>r.headers.get('X-CSRF-Token')===s.csrf_token};
 const req=(value,token='a')=>new Request('https://example.test/api/ui-preferences',value?{
  method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':token},body:JSON.stringify(value)}:{});
 const user={id:'one',csrf_token:'a'},other={id:'two',csrf_token:'b'};
 return {db,DB,helpers,req,user,other};
}
test('UI preferences validate bounded display options only',()=>{
 assert.ok(validUiPreferences({group:'Events',favorites:['planning'],landing:'planning',planningMode:'week'}));
 for(const p of [{role:'Admin'},{group:'Other'},{favorites:['<script>']},{planningMode:'day'},null])assert.equal(validUiPreferences(p),false);
});
test('account preferences are isolated, CSRF guarded and revision checked',async()=>{
 const {db,DB,helpers,req,user,other}=fixture();
 const call=(r,s=user)=>uiPreferences(r,DB,s,helpers);
 assert.equal((await call(req(),null)).status,403);
 assert.equal((await call(req({preferences:{group:'Home'},revision:''},'bad'))).status,403);
 const saved=await (await call(req({preferences:{group:'Events',landing:'planning'},revision:''}))).json();
 assert.ok(saved.revision);
 assert.equal((await call(req({preferences:{group:'Home'},revision:''}))).status,409);
 assert.deepEqual((await (await call(req(),other)).json()).preferences,{});
 const layouts=await (await tableLayouts(req(),DB,user,helpers)).json();
 assert.deepEqual(layouts.layouts,[]);
 assert.equal((await call(req({preferences:{group:'Home'},revision:saved.revision}))).status,200);
 db.close();
});
