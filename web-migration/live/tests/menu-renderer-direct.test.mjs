import test from 'node:test';
import assert from 'node:assert/strict';
import {MAIN,RENDERER,PROTOCOL,match,previewURL,openLocalRenderer} from '../public/menu-renderer-direct.mjs';
import {validateRendererPreviewPackage} from '../public/menu-renderer-preview-package.mjs';
const nonce='ab'.repeat(16),peer={};
const msg={origin:MAIN,source:peer,data:{protocol:PROTOCOL,nonce,type:'draft'}};
test('Handoff requires exact origin, peer, protocol and nonce',()=>{
 assert.equal(match(msg,MAIN,peer,nonce,'draft'),true);
 for(const x of [{...msg,origin:'https://example.invalid'},{...msg,source:{}},{...msg,data:{...msg.data,nonce:'cd'.repeat(16)}},{...msg,data:{...msg.data,protocol:'other'}}])assert.equal(match(x,MAIN,peer,nonce,'draft'),false);
 assert.equal(match(msg,MAIN,null,nonce,'draft'),false);
});
test('Preview URL carries nonce only',()=>{assert.equal(previewURL(nonce),RENDERER+'/#handoff='+nonce);assert.throws(()=>previewURL('event data'));});
test('Production origin cannot open or fetch a direct draft',async()=>{await assert.rejects(openLocalRenderer(()=>{throw Error('must not fetch')},{location:{origin:'https://example.invalid'}}),/only on the local/);});
test('Transfer waits for the intended renderer to acknowledge',async()=>{
 const listeners=new Set();let opened=false,sent=false;
 const emit=(type,source=popup)=>{for(const f of [...listeners])f({origin:RENDERER,source,data:{protocol:PROTOCOL,nonce:'00'.repeat(16),type}});};
 const popup={postMessage(d,o){assert.equal(o,RENDERER);assert.equal(d.type,'draft');assert.deepEqual(d.draft,{sample:true});sent=true;queueMicrotask(()=>emit('rendered'));}};
 const w={location:{origin:MAIN},crypto:{getRandomValues:a=>a},addEventListener:(t,f)=>listeners.add(f),removeEventListener:(t,f)=>listeners.delete(f),setTimeout,clearTimeout,open(url){opened=true;assert.equal(url,previewURL('00'.repeat(16)));queueMicrotask(()=>{emit('ready',{});emit('ready');});return popup;}};
 await openLocalRenderer(async()=>{assert.equal(opened,true);return {sample:true};},w);assert.equal(sent,true);assert.equal(listeners.size,0);
});
test('Planning event number is preserved separately from Party No',()=>{
 const p=validateRendererPreviewPackage({format:'po-raga-renderer-preview-v1',sourceRevision:1,printApproval:false,snapshot:{format:'ragasaan-event-v2',planningEventNo:'R-123',sessions:[{id:'dinner',name:'Dinner',serviceMode:'Buffet'}],items:[{id:'d1',name:'Test dish',sessionId:'dinner',menuCourse:'Other',dietaryType:'none',allergens:[],mayContain:[]}]}});
 assert.equal(p.snapshot.planningEventNo,'R-123');assert.equal(p.snapshot.partyNo,'');
});
