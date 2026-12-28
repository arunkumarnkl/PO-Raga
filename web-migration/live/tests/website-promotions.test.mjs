import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {promotions,unsubscribe} from '../promotions.mjs';
import {website} from '../website-cards.mjs';
function memory(){
 const mem=new DatabaseSync(':memory:');
 const prepare=query=>{
  const s=mem.prepare(query);
  const bind=(...args)=>({first:()=>s.get(...args),all:()=>({results:s.all(...args)}),run:()=>({meta:s.run(...args)})});
  return {...bind(),bind}
 };
 const db={prepare,batch:arr=>arr.map(s=>s.run())};
 const sql=(q,...a)=>db.prepare(q).bind(...a);
 return {db,sql,all:(q,...a)=>sql(q,...a).all().results,mem}
}
test('Website stays offline, restrict edits, no prices or stale allergens in Sales',async()=>{
 const store=memory();
 store.mem.exec('CREATE TABLE sales_gallery(id,description);CREATE TABLE proposal_media_info(id,archived,kind);CREATE TABLE auth_users(id,username)');
 const dish={id:'1',name:'Dal',declared:['Milk'],dietary:'vegetarian'};
 const api=(action,x={},admin=true)=>website({...store,actor:'a',admin,sales:true,x:{action,...x},now:()=>'',str:v=>v||'',check:(v,msg)=>assert.ok(v,msg),settings:()=>({config:{}}),catalogue:()=>({packages:[{id:'bar',name:'Bar',groups:[{name:'Soft',choices:[{label:'Juice'}]}]}],dishes:[dish]})});
 assert.equal((await api('webSettings')).enabled,false);
 await assert.rejects(api('webConfigure',{enabled:true}));
 await assert.rejects(api('webConfigure',{url:'http://site',platform:'Other',rev:0}));
 await api('webConfigure',{url:'https://ragasaan.com',platform:'Unknown',rev:0});
 const input={rev:0,name:'Lunch',kind:'Food',state:'Approved',price:1000,minimum:10,order:1,food:[{id:'1',course:'Main'}]};
 await assert.rejects(api('webSave',input,false));
 await api('webSave',input);
 await api('webSave',{...input,name:'Bar',kind:'Drinks',source:'bar',food:[],state:'Draft'});
 const {cards}=await api('webCards',{},false);
 assert.equal(cards.length,1);assert.equal(cards[0].price,null);assert.match(cards[0].sections[0].items[0],/Contains Milk/);
 assert.equal((await api('webCards')).cards.length,2);
 await assert.rejects(api('webArchive',{key:cards[0].id,rev:0}));
 dish.declared=['Mustard'];assert.equal((await api('webCards',{choices:true})).choices.length,0)
});
test('Promotional sending is opt-in, revision checked, capped, individual and revocable',async t=>{
 const {db,mem}=memory();
 mem.exec('CREATE TABLE studio_records(kind,id,data,rev,actor,PRIMARY KEY(kind,id));CREATE TABLE studio_consent(contact,status,evidence,at,actor)');
 const env={DB:db,MARKETING_RESEND_KEY:'fake'};
 const call=(op,x={})=>promotions({env,who:'admin',x:{op,...x},json:v=>v,fault:status=>({status}),url:new URL('https://ragasaan-po-live.arunkumarnkl.workers.dev')});
 const msgs=[];
 t.mock.method(globalThis,'fetch',async(url,init)=>{msgs.push(JSON.parse(init.body));return Response.json({id:'fake'})});
 assert.equal((await call('promoStatus')).enabled,false);
 assert.equal((await call('promoSend')).status,403);
 await call('promoConfig',{limit:1,sender:'offers@ragasaan.com',enabled:true});
 const set=mem.prepare("INSERT INTO studio_records VALUES(?,?,?,'v','a')");
 set.run('templates','p',JSON.stringify({promotion:true,subject:'Hello {{client}}',body:'Event preview'}));
 const send=email=>call('promoSend',{email,configRev:rev,template:'p',templateRev:'v',contactRev:'v',confirm:true});
 const {rev}=await call('promoStatus');
 for(const status of ['Unknown','Withdrawn','Declined','Granted','Granted']){
  const email=status.toLowerCase()+msgs.length+'@example.test';
  set.run('crm',email,JSON.stringify({name:'Test',email,status,evidence:'Sample'}));
  const r=await send(email);
  if(status!=='Granted')assert.equal(r.status,403)
 }
 assert.equal(msgs.length,1);
 const msg=msgs[0],link=msg.headers['List-Unsubscribe'].slice(1,-1);
 assert.equal(msg.subject,'Hello Test');assert.ok(msg.text.includes(link));assert.equal(msg.to.length,1);
 const key=new URL(link).pathname.slice(13);
 await unsubscribe(new Request(link),env,key);
 const state=()=>JSON.parse(mem.prepare("SELECT data FROM studio_records WHERE id=?").get(msg.to[0]).data).status;
 assert.equal(state(),'Granted');
 for(let i=0;i<2;i++)assert.equal((await unsubscribe(new Request(link,{method:'POST',body:new URLSearchParams({'List-Unsubscribe':'One-Click'})}),env,key)).status,200);
 assert.equal(state(),'Withdrawn');assert.equal(mem.prepare('SELECT count(*) n FROM studio_consent').get().n,1);
 assert.equal((await send(msg.to[0])).status,403)
});
