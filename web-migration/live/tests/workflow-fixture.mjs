import {fixture} from './account-fixture.mjs';
import assert from 'node:assert/strict';
export async function reconciledEvent(){
 const {api,db,env}=fixture({event:{planId:'plan',plannerId:'p1',date:'2025-04-04'}});
 db.exec(`DELETE FROM sales_cases;
 INSERT INTO auth_users(id,username,password_hash,role,created_at) VALUES('qa','qa','unused','Admin',0),('one','one','unused','Standard user',0);
 INSERT INTO auth_staff_access(user_id,planner_contact_id,finance) VALUES('one','p1',0);
 INSERT INTO ops_event_sheet(event_id,status,planner_approved_at,client_approved_at,updated_by) VALUES('event3','Final',1,1,'qa');
 INSERT INTO ops_portfolio_event_tasks(event_id,task_key,status,updated_by) SELECT 'event3',task_key,'Completed','qa' FROM ops_portfolio_rules WHERE category='Orders' OR task_key='menu_client'`);
 const key='e:event3',date='2026-01-01';
 const go=async(action,x,role='OPM')=>{
  const {rev,planRev}=(await api({action:'open',key})).account;
  const result=await api({action,key,rev,planRev,...x},role);
  assert.ok(result.ok,result.error)
 };
 await go('Contract',{amount:200,vat:0,mode:'Inclusive',due:date,ref:'direct'});
 await go('Payment',{date,amount:200,method:'Bank transfer',ref:'test1'});
 await go('Cost',{amount:70,phase:'actual',date,ref:'cost',link:'labour-operations'});
 await go('Reconcile',{reason:'balanced'});
 return {env,go,db};
}
