import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {pinRoute,validatePinSession} from '../trusted-device-pin.mjs';
import {hashPassword,sha256Hex} from '../auth.mjs';
import {resolveAccountPolicy} from '../account-policy.mjs';

const migration=readFileSync(new URL('../migrations/20261206_trusted_device_pin.sql',import.meta.url),'utf8');
const schema=
 'CREATE TABLE auth_users(id TEXT PRIMARY KEY,username TEXT,role TEXT,must_reset INTEGER,password_hash TEXT);'+
 'CREATE TABLE auth_sessions(token_hash TEXT PRIMARY KEY,user_id TEXT,csrf_token TEXT,expires_at INTEGER,created_at INTEGER);'+
 'CREATE TABLE auth_user_deletions(user_id TEXT);'+
 'CREATE TABLE auth_role_permissions(role TEXT PRIMARY KEY,permissions_json TEXT);'+
 'CREATE TABLE auth_staff_access(user_id TEXT PRIMARY KEY,finance INTEGER,planner_contact_id TEXT);'+
 'CREATE TABLE weekly_planning_members(user_id TEXT PRIMARY KEY,role TEXT);'+
 'CREATE TABLE ops_team_access(user_id TEXT PRIMARY KEY,team_role TEXT);'+
 'CREATE TABLE r22_user_policy_overrides(user_id TEXT PRIMARY KEY,policy_role TEXT,permissions_json TEXT,revision INTEGER);';
function fixture(){
 const sql=new DatabaseSync(':memory:');sql.exec('PRAGMA foreign_keys=ON;'+schema+migration);
 sql.exec(migration);
 const db={prepare(query){let args=[];const statement=sql.prepare(query);return {bind(...values){args=values;return this;},first:async()=>statement.get(...args)||null,all:async()=>({results:statement.all(...args)}),run:async()=>query.startsWith('SELECT')?{results:statement.all(...args),meta:{changes:0}}:{meta:{changes:Number(statement.run(...args).changes)}}};},
 async batch(statements){sql.exec('BEGIN');try{const out=[];for(const statement of statements)out.push(await statement.run());sql.exec('COMMIT');return out;}catch(e){sql.exec('ROLLBACK');throw e;}}};
 return {sql,db};
}
const helpers={
 json:(data,status=200,headers={})=>new Response(JSON.stringify(data),{status,headers}),
 fault:(status,error)=>new Response(JSON.stringify({error}),{status}),
 body:r=>r.json(),csrfOkay:()=>true,rateKey:async()=>'test',rateStatus:async()=>false,failLogin:async()=>{}
};
const req=(route,method='GET',data,cookie='')=>new Request('https://example.test/api/auth/pin/'+route,{method,headers:{Cookie:cookie,Origin:'https://example.test','Content-Type':'application/json'},...(data?{body:JSON.stringify(data)}:{})});
test('PIN migration and trusted device lifecycle on transactional SQLite fixture',async()=>{
 const {sql,db}=fixture();
 try{
 const password='Synthetic passphrase for testing 123';
 sql.prepare('INSERT INTO auth_users VALUES(?,?,?,?,?)').run('staff','bartender','Bartenders',0,await hashPassword(password));
 const session=await resolveAccountPolicy(db,{id:'staff',username:'bartender',role:'Bartenders',must_reset:0,finance:0});
 const env={DB:db,AUTH_PIN_SECRET:'synthetic pin secret 000000000000000',AUTH_RATE_SECRET:'synthetic rate secret 00000000000000'};
 const call=(route,method,data,cookie='',s=null)=>pinRoute(req(route,method,data,cookie),env,s,helpers);
 assert.equal((await call('login','POST',{id:'staff',pin:'0473'})).status,401);
 assert.equal((await call('enroll','POST',{password:'incorrect',pin:'0473'},'',session)).status,401);
 const enrolled=await call('enroll','POST',{password,pin:'0473'},'',session);
 assert.equal(enrolled.status,200);
 const device=enrolled.headers.get('Set-Cookie').split(';')[0];
 assert.match(device,/^__Host-raga_pin_device=/);
 assert.match(enrolled.headers.get('Set-Cookie'),/Secure; HttpOnly; SameSite=Strict/);
 assert.deepEqual((await (await call('options','GET',null,device)).json()).accounts,[{id:'staff',label:'bartender'}]);
 const signed=await call('login','POST',{id:'staff',pin:'0473'},device);
 assert.equal(signed.status,200);
 const token=signed.headers.get('Set-Cookie').split(';')[0].split('=')[1],token_hash=await sha256Hex(token);
 const active={...session,token_hash};
 assert.equal(await validatePinSession(db,active,env,token,req('options','GET',null,device)),true);
 assert.equal(await validatePinSession(db,active,env,token,req('options')),false);
 for(let i=0;i<5;i++)assert.equal((await call('login','POST',{id:'staff',pin:'9999'},device)).status,401);
 assert.equal(sql.prepare('SELECT failures FROM auth_pin_accounts WHERE user_id=?').get('staff').failures,5);
 assert.equal((await call('login','POST',{id:'staff',pin:'0473'},device)).status,401);
 assert.equal(await validatePinSession(db,active,env,token,req('options','GET',null,device)),false);
 const restored=await call('enroll','POST',{password,pin:'0473'},device,session);
 assert.equal(restored.status,200);
 assert.equal((await call('login','POST',{id:'staff',pin:'0473'},device)).status,200);
 sql.prepare('UPDATE auth_users SET password_hash=? WHERE id=?').run(await hashPassword('Different synthetic password 12345'),'staff');
 assert.equal(sql.prepare('SELECT count(*) AS n FROM auth_pin_devices').get().n,0);
 assert.equal((await call('login','POST',{id:'staff',pin:'0473'},device)).status,401);
 }finally{sql.close();}
});
