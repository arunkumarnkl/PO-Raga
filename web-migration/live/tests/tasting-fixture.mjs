import {fixture} from './sales-fixture.mjs';
import {readFileSync} from 'node:fs';
import {tastings} from '../tastings.mjs';
export const admin={manager:true,sales:true,session:{role:'Admin',id:'rep'}};
export const client={client:'s:1'};
export const date='2032-01-10';
export const day={op:'day',enabled:true,date,cuisine:'Punjabi',slots:['Open','Auto','Auto','Closed'].map(mode=>({mode}))};
export const book={op:'book',slot:date+'T13:00',guests:4,notes:'Paneer tikka'};
export function setup(){
 const {db,env,data}=fixture();
 db.exec(readFileSync(new URL('../migrations/20261225_food_tasting.sql',import.meta.url),'utf8'));
 db.exec(`ALTER TABLE po_master_snapshots ADD COLUMN imported_at;
 ALTER TABLE po_master_snapshots ADD COLUMN row_count;
 CREATE TABLE weekly_planning_state(singleton,payload);
 INSERT INTO weekly_planning_state VALUES(1,'{"events":[{"id":"event","title":"Winter reception","date":"2032-01-10","plannerId":"p"}]}');
 CREATE TABLE ms_events(planning_event_id,event_json,revision,status);
 CREATE TABLE ops_event_sheet(event_id,payload,status,revision);
 INSERT INTO ops_event_sheet VALUES('event','{"menus":[{"session":"Lunch","course":"Starter","dishes":["Aloo tikki"]}]}','Draft',1);`);
 for(const [i,title] of ['Asha & Dev','Priya & Kiran','Leena & Sam'].entries()){
  db.prepare('INSERT INTO sales_cases(id,owner,rev,stage,data,updated) VALUES(?,?,1,?,?,?)').run(String(i+1),'rep',i===1?'Confirmed':'Shared',JSON.stringify({...data,title,date:'2032-09-15',venue:'North Mymms Park',profile:{display_name:'Sales team'},menu:{food:[{course:'Starter',name:'Samosa'}]}}),'');
 }
 db.prepare("INSERT INTO tasting_state(id,value,actor) VALUES(?,?,?)").run('invite:s:1',JSON.stringify({enabled:true}),'rep');
 db.exec("DELETE FROM tasting_history WHERE id='invite:s:1'; DELETE FROM sqlite_sequence WHERE name='tasting_history'");
 const call=async(input,access=admin)=>tastings(env,access,{key:'s:1',rev:db.prepare('SELECT coalesce(max(revision),0) n FROM tasting_history').get().n,...input},'https://example.test');
 const api=async(...args)=>(await call(...args)).json();
 return {db,env,call,api};
}
