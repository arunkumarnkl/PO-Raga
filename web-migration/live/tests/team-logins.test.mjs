import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {teamProfile,setTeamLogin} from '../team-logins.mjs';
import {teamDirectory} from '../public/team-login-ui.mjs';
import {applyMasterPatch} from '../admin-studio.mjs';

test('Job labels preserve contact IDs and are independent of access',()=>{
 for(const role of ['Planner','Sales','Ops','Kitchen','Finance']){
  const result=applyMasterPatch('contacts',[['id','name'],[11,'Alex']],'patch',{index:1,changes:{team_role:role}});
  assert.equal(result.rows[1][0],11);
  assert.equal(result.rows[1][result.rows[0].indexOf('team_role')],role);
 }
 const users=[{id:'p',username:'planner',planner_contact_id:'1',role:'Standard user',planning_role:'Planner'},
 {id:'s',username:'sales',role:'Bartenders'}];
 const lookup=teamDirectory(users,[{contact_id:'2',account:'s',sales:1}]);
 assert.equal(lookup(1).access,'Planning only');
 assert.equal(lookup(2).proposal,'Sales');
 assert.equal(lookup(2).login,'sales');
 assert.equal(lookup(3).login,'');
});

test('Only administrators link Sales access, with unique logins and fresh team details',async t=>{
 const raw=new DatabaseSync(':memory:');
 t.after(()=>raw.close());
 for(const name of ['20261223_sales_proposals','20261223b_team_logins'])
  raw.exec(readFileSync(new URL('../migrations/'+name+'.sql',import.meta.url),'utf8'));
 raw.exec(`
 CREATE TABLE auth_users(id);
 CREATE TABLE auth_user_deletions(user_id);
 CREATE TABLE auth_staff_access(user_id,planner_contact_id);
 CREATE TABLE po_master_snapshots(dataset,payload);
 INSERT INTO auth_users VALUES('rep'),('planner'),('deleted');
 INSERT INTO auth_user_deletions VALUES('deleted');
 INSERT INTO auth_staff_access VALUES('planner','3');
 INSERT INTO sales_profiles VALUES('rep','Previous','old@example.test','',1);
 INSERT INTO po_master_snapshots VALUES('contacts','[["id","name","email","team_status"],[1,"Alex","a@example.test","Active"],[2,"Bob","b@example.test","Active"]]');
 `);
 const db={prepare:q=>({bind:(...args)=>{
  const s=raw.prepare(q);return {first:()=>s.get(...args),run:()=>({meta:s.run(...args)})};
 }}),batch:stmts=>stmts.map(s=>s.run())};
 const save=(extra={},role='Admin')=>setTeamLogin(db,{role,id:'admin'},{contact:'1',account:'rep',sales:true,previous:'',...extra});
 assert.equal((await save({},'Standard user')).status,403);
 assert.equal((await save({account:'deleted'})).status,409);
 assert.equal((await save({account:'planner'})).status,409);
 assert.equal((await save()).status,200);
 assert.equal((await save()).status,409);
 assert.equal((await save({contact:'2'})).status,409);
 assert.equal((await teamProfile(db,'rep')).display_name,'Alex');
 raw.exec("UPDATE po_master_snapshots SET payload=replace(payload,'Alex','Taylor')");
 assert.equal((await teamProfile(db,'rep')).display_name,'Taylor');
 raw.exec("UPDATE po_master_snapshots SET payload=replace(payload,'Active','Inactive')");
 assert.equal(await teamProfile(db,'rep'),null);
 const previous=raw.prepare('SELECT changed_at FROM team_login_links').get().changed_at;
 assert.equal((await save({previous,account:'',sales:false})).status,200);
 assert.equal(await teamProfile(db,'rep'),null);
});
