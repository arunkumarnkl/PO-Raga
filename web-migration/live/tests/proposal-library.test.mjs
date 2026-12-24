import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fixture} from './account-fixture.mjs';
import {salesRoute} from '../sales.mjs';
import {sha256Hex} from '../auth.mjs';
test('Library replacements retain original signed media, with client access restricted to that proposal',async t=>{
 const {db,env,DB,data}=fixture();t.after(()=>db.close());
 DB.batch=stmts=>Promise.all(stmts.map(s=>s.run()));
 const origin='https://example.test',staff={session:{id:'sales',role:'Admin'},options:async()=>({venues:[],eventTypes:['Wedding']})};
 const call=(params,client=false)=>salesRoute(new Request(origin,{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify(params)}),env,{accountsEnabled:true,...(client?{}:staff)});
 const list=async()=>(await (await call({action:'list'})).json()).gallery;
 env.ASSETS={fetch:req=>new Response(new URL(req.url).pathname,{headers:{'content-type':'image/jpeg'}})};
 env.EVENT_LOGOS={put:async()=>{}};
 const original=(await list()).find(m=>m.venue==='Addington Palace');
 assert.ok(original);assert.equal((await list()).filter(m=>m.course==='Venue').length,61);
 db.prepare("UPDATE sales_cases SET data=?,invitation=?,expires='2099-01-01'").run(JSON.stringify({...data,media:[original.id]}),await sha256Hex('sample:token:code'));
 const file=Buffer.from([255,216,255,0]);
 const req=new Request(origin+'/?upload&course=Venue&description=New&venue=Addington+Palace&replace='+original.id,{method:'POST',headers:{origin,'content-length':String(file.length),'content-type':'image/jpeg'},body:file});
 const {id}=await (await salesRoute(req,env,{...staff,accountsEnabled:true})).json();
 assert.ok(id);assert.equal((await list()).find(m=>m.id===original.id).archived,1);
 const view=media=>call({id:'sample',action:'media',token:'token',code:'code',media},true);
 assert.equal(await (await view(original.id)).text(),'/proposal-library/asset-32.jpg');
 assert.equal((await view(id)).status,403);
 assert.equal((await call({action:'galleryStatus',archived:false,media:original.id},true)).status,403)
});
