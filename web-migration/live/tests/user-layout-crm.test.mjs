import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture} from './sales-fixture.mjs';
import {reviewContacts} from '../public/crm-import.mjs';
import {studioLibrary} from '../studio-library.mjs';
import {tableLayouts} from '../table-layouts.mjs';
const ctx={body:r=>r.json(),json:v=>v,fault:(status,error)=>({status,error}),csrfOkay:r=>r.headers.has('x-csrf-token')};
const req=(body,path='',token=true)=>new Request('https://test.invalid/'+path,{method:body?'POST':'GET',headers:token?{'x-csrf-token':'dummy'}:{},body:body&&JSON.stringify(body)});
test('Layout ownership, collision protection, limits and reset',async()=>{
 const {env}=fixture(),send=(id,body,token)=>tableLayouts(req(body,'',token),env.DB,{id},ctx);
 const pref={grid:'g123',columns:[{id:'c1',width:95,hide:false},{id:'c2',width:0,hide:true}]};
 assert.equal((await send('a',pref,false)).status,403);
 const {revision}=await send('a',pref);
 assert.ok(revision);
 assert.equal((await send('b')).layouts.length,0);
 assert.deepEqual((await send('a')).layouts[0].columns,pref.columns);
 assert.equal((await send('a',pref)).status,409);
 assert.equal((await send('b',{...pref,revision})).status,409);
 assert.equal((await send('a',{...pref,revision,columns:[{id:'c1',width:10000,hide:false}]})).status,422);
 await send('a',{...pref,revision,columns:[]});assert.equal((await send('a')).layouts.length,0)
});
test('CRM import rejects unsupported grants, protects withdrawals, records operator and counts',async()=>{
 const {env,db}=fixture();
 db.exec("CREATE TABLE auth_users(id,username);INSERT INTO auth_users VALUES('a','Admin One')");
 const crm=(x,role='Admin',op='crm')=>studioLibrary(req(x,'api/studio-library?op='+op),env,{id:'a',role},ctx);
 const row={name:'Test',email:'x@example.test',phone:'',status:'Granted',notes:'',evidence:'2026-10-01 form Send email offers'};
 const cmd=rows=>({op:'crmImport',verified:true,job:crypto.randomUUID(),file:'a.csv',part:0,parts:1,total:rows.length,rows});
 assert.equal((await crm(cmd([row]),'Planner')).status,403);
 assert.equal((await crm(cmd([{...row,evidence:''}]))).status,422);
 assert.equal((await crm({...cmd([row]),verified:false})).status,422);
 assert.equal((await crm(cmd([row]))).added,1);
 const current=(await crm()).rows[0];
 assert.equal((await crm(cmd([{...row,status:'Withdrawn',rev:current.rev,name:'Changed'}]))).suppressed,1);
 assert.equal((await crm(cmd([row]))).added,0);
 const old=(await crm()).rows[0];assert.equal(old.status,'Withdrawn');assert.equal(old.name,'Test');
 const {history}=await crm(null,'Admin','crmHistory');assert.equal(history.length,3);assert.equal(history[0].actor,'Admin One');
 assert.equal(history.reduce((n,h)=>n+h.suppressed,0),1);assert.equal(db.prepare('select count(*) n from studio_consent').get().n,2);
 const result=reviewContacts([['A','a@a.com','','Granted','1 Jan event form'],['A','A@a.com','','Withdrawn'],['B','b@b.com','','Yes']],[0,1,2,3,4,5],[]);
 assert.ok(result[0].issue);assert.equal(result[1].issue,'');assert.equal(result[2].row.status,'Unknown')
});
test('Sales bin preserves references, guards links and permanently invalidates old invitations',async()=>{
 const {db,api,staff}=fixture(),admin={...staff,session:{role:'Admin',id:'rep'},pipeline:true};
 db.exec("INSERT INTO sales_cases(id,owner,rev,stage,data,updated,invitation) VALUES('abc','rep',1,'Shared','{}','now','link');CREATE TABLE tasting_state(value)");
 const act=(action,rev,profile=admin)=>api({action,id:'abc',rev,confirm:true},profile);
 const check=()=>db.prepare('SELECT rowid,* FROM sales_cases').get();
 const id=check().rowid;
 await act('deleteSale',1,{...staff,pipeline:true});assert.equal(check().stage,'Shared');
 db.exec(`INSERT INTO tasting_state VALUES('{"key":"s:abc"}')`);await act('deleteSale',1);assert.equal(check().stage,'Shared');
 db.exec('DELETE FROM tasting_state');
 assert.equal((await act('deleteSale',1)).ok,true);assert.equal(check().stage,'Deleted');assert.equal(check().invitation,null);
 assert.equal((await act('deletedSales',2)).rows.length,1);
 assert.equal((await act('pipeline',2)).rows.length,0);
 await act('restoreSale',1);assert.equal(check().stage,'Deleted');
 assert.equal((await act('restoreSale',2)).ok,true);assert.equal(check().rowid,id);assert.equal(check().stage,'Draft');
 db.exec("INSERT INTO sales_receipts VALUES('x','abc',1,'cash','rep','now')");await act('deleteSale',3);assert.equal(check().stage,'Draft')
});
