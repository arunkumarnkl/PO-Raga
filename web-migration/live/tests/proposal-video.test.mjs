import assert from 'node:assert/strict';
import test from 'node:test';
import {fixture} from './account-fixture.mjs';
import {salesRoute} from '../sales.mjs';
import {videoId} from '../proposal-video.mjs';
import {sha256Hex} from '../auth.mjs';
const yt='test_A-1234';
test('YouTube links accept video IDs from supported formats and discard query strings',()=>{
 for(const path of ['youtu.be/'+yt+'?si=test','m.youtube.com/watch?v='+yt,'www.youtube.com/shorts/'+yt,'youtube.com/embed/'+yt,'www.youtube-nocookie.com/embed/'+yt])assert.equal(videoId('https://'+path),yt);
 for(const path of ['http://youtu.be/'+yt,'https://youtube.com.invalid/watch?v='+yt,'https://youtu.be/not-valid','https://youtube.com/playlist?list='+yt,'javascript:alert(1)'])assert.equal(videoId(path),'')
});
test('Unlisted links are staff managed and only selected clips appear on the private proposal',async t=>{
 const {db,env,DB,data}=fixture();t.after(()=>db.close());DB.batch=stmts=>Promise.all(stmts.map(s=>s.run()));
 const origin='https://example.test',staff={id:'sales',role:'Admin'};
 const call=async(body,session=staff)=>salesRoute(new Request(origin,{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify(body)}),env,{accountsEnabled:true,session,options:async()=>({venues:[]})});
 const add={action:'youtube',description:'Test intro',course:'Company intro',url:'https://youtu.be/'+yt,confirmed:true};
 assert.equal((await call(add,null)).status,403);assert.equal((await call({...add,confirmed:false})).status,422);
 const {id}=await (await call(add)).json();assert.ok(id);
 assert.equal((await call({action:'defaultFilm',media:id})).status,200);
 const auth={id:'sample',token:'token',code:'code'};
 db.prepare("UPDATE sales_cases SET data=?,invitation=?,expires='2099-01-01'").run(JSON.stringify({...data,welcome:id}),await sha256Hex('sample:token:code'));
 const guest=async extra=>call({...auth,...extra},null);
 const view=await (await guest({action:'open'})).json();
 assert.deepEqual(view.gallery.map(m=>m.source),[yt]);
 for(let i=0;i<2;i++)assert.equal((await guest({action:'activity',kind:'Film:'+id})).status,200);
 const list=await (await call({action:'list'})).json(),m=list.gallery.find(m=>m.id===id);
 assert.equal(m.opens,1);assert.equal(m.preferred,1);
 assert.equal((await guest({action:'activity',kind:'Film:other'})).status,403);
 assert.equal((await guest({action:'open',code:'bad'})).status,403)
});
