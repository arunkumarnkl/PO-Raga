import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {salesRoute,catalogue} from '../sales.mjs';

function fixture(){
 const db=new DatabaseSync(':memory:');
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

test('Catalogue, signed add-ons, declines and Stripe test reconciliation',async t=>{
 const {db,env,api,data}=fixture();
 t.after(()=>db.close());
 const menu=await catalogue(env.DB);
 assert.equal(menu.dishes[0].name,'Pea samosa');
 assert.ok(menu.packages.length);
 assert.ok(menu.packages.every(p=>!('price' in p)));
 const {id}=await api({action:'save',data});
 const {link,code}=await api({id,action:'share',rev:1});
 const guest=(action,rev,x={})=>api({action,id,rev,token:link.split('/').at(-1),code,...x},{});
 const person={name:'A Client',email:data.email};
 assert.ok((await guest('sign',2,{...person,accept:true})).ok);
 const original=(await guest('open')).data;
 const food=[{...menu.dishes[0],session:'Dinner',course:'Starter'}];
 const drinks=[{id:menu.packages[0].id,session:'Dinner',groups:[],revision:menu.revision}];
 const request={choices:[],food,drinks};
 assert.ok((await guest('request',3,{...request,food:[{...food[0],recipeRevision:0}]})).error);
 assert.ok((await guest('request',3,request)).ok);
 const offer={id,action:'quote',index:0,rev:4,description:'Samosas and drinks',amount:5000,due:'2030-02-01'};
 assert.ok((await guest('quote',4,offer)).error);
 assert.ok((await api(offer)).ok);
 const decision={index:0,quoteRevision:5,...person,accept:true};
 assert.ok((await guest('decide',5,{...decision,email:'other@example.test'})).error);
 assert.ok((await guest('decide',5,decision)).ok);
 assert.ok((await guest('decide',6,decision)).error);
 assert.ok((await guest('request',6,{text:'More cake',choices:[]})).ok);
 assert.ok((await api({...offer,rev:7,index:1,description:'Cake'})).ok);
 assert.ok((await guest('decide',8,{...decision,index:1,quoteRevision:8,accept:false})).ok);
 const result=await guest('open');
 assert.equal(result.supplements.length,1);
 for(const key of ['signature','schedule','lines'])assert.deepEqual(result.data[key],original[key]);
 assert.ok((await guest('pay',9)).error);
 env.STRIPE_TEST_SECRET='sk_test_fixture';
 let amount,ref,paid=false;
 t.mock.method(globalThis,'fetch',async(url,opts)=>{
  assert.ok(url.startsWith('https://api.stripe.com/v1/checkout/sessions'));
  if(opts.body){
   amount=Number(opts.body.get('line_items[0][price_data][unit_amount]'));
   ref='cs_test_'+amount;paid=false;
  }
  return Response.json({livemode:false,id:ref,amount_total:amount,currency:'gbp',client_reference_id:id,url:'https://checkout.stripe.com/test',payment_status:paid?'paid':'unpaid'});
 });
 for(const n of [400000,5000]){
  assert.ok((await guest('pay',9)).url);
  assert.equal(amount,n);
  assert.ok((await guest('check',9)).message);
  paid=true;
  assert.ok((await guest('check',9)).ok);
  assert.ok((await guest('check',9)).error);
 }
 assert.equal((await guest('open')).paid,405000);
 assert.ok((await guest('pay',9)).error);
});

test('Only selected gallery items reach clients and failed uploads leave no object',async t=>{
 const {db,env,staff,api,data}=fixture();
 t.after(()=>db.close());
 const objects=new Map();
 env.EVENT_LOGOS={put:(id,body,meta)=>objects.set(id,{body,...meta}),get:id=>objects.get(id),delete:id=>objects.delete(id)};
 const origin='https://example.test';
 async function upload(description,course,body,type){
  const r=await salesRoute(new Request(origin+'/api/sales?upload&'+new URLSearchParams({description,course}),{
   method:'POST',headers:{origin,'content-length':String(body.length),'content-type':type},body
  }),env,staff);
  return r.json();
 }
 const image=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64');
 const video=Buffer.from('000000186674797069736f6d0000020069736f6d69736f32','hex');
 const a=await upload('Manor terrace','Venue',image,'image/png');
 const b=await upload('Meet Ragasaan','Company intro',video,'video/mp4');
 const c=await upload('Other venue','Venue',image,'image/png');
 assert.equal(objects.size,3);
 assert.ok((await upload('Invalid','Venue',image,'video/mp4')).error);
 data.media=[a.id,b.id];
 const {id}=await api({action:'save',data});
 const {link,code}=await api({action:'share',id,rev:1});
 const auth={id,token:link.split('/').at(-1),code};
 const view=await api({...auth,action:'open'},{});
 assert.deepEqual(view.gallery.map(m=>m.description).sort(),['Manor terrace','Meet Ragasaan']);
 const media=key=>salesRoute(new Request(origin+'/proposal',{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify({...auth,action:'media',media:key})}),env);
 assert.equal((await media(c.id)).status,403);
 assert.deepEqual(Buffer.from(await (await media(a.id)).arrayBuffer()),image);
 assert.equal((await media(b.id)).headers.get('content-type'),'video/mp4');
 await api({action:'revoke',id,rev:2});
 assert.equal((await media(a.id)).status,403);
 db.exec("CREATE TRIGGER reject_upload BEFORE INSERT ON sales_gallery BEGIN SELECT RAISE(ABORT,'failure'); END");
 assert.ok((await upload('Failed','Venue',image,'image/png')).error);
 assert.equal(objects.size,3);
});

test('Temporary sandbox credentials, invalid sessions, pending checkout and expiry',async t=>{
 const {db,env,api,data}=fixture();
 t.after(()=>db.close());
 const {id}=await api({action:'save',data});
 const {link,code}=await api({id,action:'share',rev:1});
 const guest=(action,extra={})=>api({action,id,token:link.split('/').at(-1),code,rev:3,...extra},{});
 assert.ok((await guest('sign',{name:'Test client',email:data.email,accept:true,rev:2})).ok);
 let calls=0,override={};
 const valid={id:'cs_test_example',livemode:false,url:'https://checkout.stripe.com/test',currency:'gbp',amount_total:400000,client_reference_id:id,payment_status:'unpaid'};
 t.mock.method(globalThis,'fetch',async(url,options)=>{
  calls++;
  assert.equal(options.headers.Authorization,'Bearer rkcs_test_fixture');
  if(options.body){
   assert.equal(options.body.get('client_reference_id'),id);
   assert.equal(options.body.get('line_items[0][price_data][currency]'),'gbp');
   assert.ok(options.headers['Idempotency-Key']);
  }
  return Response.json({...valid,...override});
 });
 for(const key of ['sk_live_fixture','pk_test_fixture','rkcs_live_fixture']){
  env.STRIPE_TEST_SECRET=key;
  assert.equal((await guest('open')).stripe,false);
  assert.ok((await guest('pay')).error);
 }
 assert.equal(calls,0);
 env.STRIPE_TEST_SECRET='rkcs_test_fixture';
 assert.equal((await guest('open')).stripe,true);
 const invalid=[{livemode:true},{currency:'usd'},{amount_total:1},{client_reference_id:'other'},{id:'cs_live_example'}];
 for(override of [...invalid,{url:'https://example.test'}]){
  assert.ok((await guest('pay')).error);
  assert.equal(db.prepare('select count(*) n from sales_checkout').get().n,0);
 }
 override={};
 assert.equal((await guest('pay')).url,valid.url);
 assert.equal((await guest('pay')).url,valid.url);
 for(const mismatch of [...invalid,{id:'cs_test_different'}]){
  override={...mismatch,payment_status:'paid'};
  assert.ok((await guest('check')).error);
  assert.equal((await guest('open')).paid,0);
 }
 assert.ok((await api({action:'bank',id,rev:3,amount:100,reference:'ref'},{session:{id:'finance',finance:true}})).error);
 override={status:'expired'};
 assert.ok((await guest('check')).ok);
 assert.equal(db.prepare('select count(*) n from sales_checkout').get().n,0);
 assert.equal((await guest('open')).paid,0);
});
