import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {salesRoute} from '../sales.mjs';

export function fixture(){
 const db=new DatabaseSync(':memory:');
 db.exec(readFileSync(new URL('../migrations/20261211b_session_service_catalogue.sql',import.meta.url),'utf8'));
 db.exec(readFileSync(new URL('../migrations/20261223_sales_proposals.sql',import.meta.url),'utf8'));
 db.exec(readFileSync(new URL('../migrations/20261223c_sales_studio.sql',import.meta.url),'utf8'));
 db.exec(`
 INSERT INTO sales_profiles VALUES('rep','Sales','sales@example.test','',1);
 CREATE TABLE ms_dishes(id,name,category,subcategory,data_json,revision,archived,master_uid);
 INSERT INTO ms_dishes VALUES('dish','Pea samosa','Starter','','{"allergens":["Wheat"],"mayContain":[],"dietaryType":"vegan"}',1,0,'d');
 CREATE TABLE ms_workbook_cards(title,code,position);
 CREATE TABLE ms_workbook_card_items(code,entry_id,section,subsection,display_name,revision,match_status,master_uid,position);
 INSERT INTO ms_workbook_cards VALUES('Indian','A',1);
 INSERT INTO ms_workbook_card_items VALUES('A',1,'Starter','','Pea samosa',3,'Exact Match','d',1);
 CREATE TABLE ops_drinks_package_master(payload,revision,singleton);
 CREATE TABLE po_master_snapshots(dataset,payload);
 CREATE TABLE po_hybrid_guides(ingredient_id,meal,method,rate,fixed_units,bands_json,active,revision);
 `);
 for(const name of ['ingredients','recipe','po_rules','po_settings','po_alcohol_matrix','po_supplier_prices'])
  db.prepare('INSERT INTO po_master_snapshots VALUES(?,?)').run(name,'[["Item"]]');
 const DB={prepare(q){
  const bind=(...args)=>{
   const s=db.prepare(q);
   return {first:()=>s.get(...args),all:()=>({results:s.all(...args)}),run:()=>({meta:s.run(...args)})};
  };
  return {bind,...bind()};
 },batch:stmts=>stmts.map(s=>s.run())};
 const env={DB},staff={session:{id:'rep'},options:async()=>({venues:[{id:'v',name:'Manor'}],eventTypes:['Wedding']})};
 const origin='https://example.test';
 const api=async(body,ctx=staff)=>(await salesRoute(new Request(origin,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(body)}),env,ctx)).json();
 const data={title:'Summer wedding',date:'2030-08-12',client:'A Client',venueId:'v',email:'client@example.test',media:[],sessions:[{name:'Dinner',pax:80}],terms:'Example terms',lines:[{title:'Dinner',qty:80,price:5000}],schedule:[{name:'Booking',amount:400000,due:'2030-01-01'}]};
 return {db,env,staff,api,data};
}
