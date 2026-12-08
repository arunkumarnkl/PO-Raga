import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {integratedHtml,integratedBridge} from '../../../scripts/menu-local-build.mjs';
import {localMenuResponse} from '../../../scripts/menu-local-route.mjs';
import {integratedURL,integratedMatch,PROTOCOL,openIntegratedRenderer} from '../public/menu-renderer-direct.mjs';
const nonce='ab'.repeat(16),peer={};
const req=(path,method='GET',origin='http://127.0.0.1:8787')=>new Request(origin+path,{method});
const assets={'index.html':'draft', 'lab-bridge.mjs':'export {}'};
test('Local-only renderer routes reject writes and remote requests and do not intercept main API',async()=>{
 assert.equal(localMenuResponse(req('/api/auth/me'),assets),null);
 assert.equal(localMenuResponse(req('/__menu-local/','POST'),assets).status,403);
 assert.equal(localMenuResponse(req('/__menu-local/','GET','https://example.invalid'),assets).status,403);
 assert.equal(localMenuResponse(req('/__menu-local/unknown'),assets).status,404);
 const r=localMenuResponse(req('/__menu-local/'),assets);assert.equal(await r.text(),'draft');
 assert.equal(await localMenuResponse(req('/__menu-local/','HEAD'),assets).text(),'');
});
test('Local renderer is opaque-origin, network-disabled, and serves only public module assets to its frame',()=>{
 const r=localMenuResponse(req('/__menu-local/lab-bridge.mjs'),assets),p=r.headers.get('Content-Security-Policy');
 assert.match(p,/sandbox allow-scripts$/);assert.doesNotMatch(p,/allow-same-origin/);assert.match(p,/connect-src 'none'/);assert.match(p,/frame-ancestors http:\/\/127\.0\.0\.1:8787/);assert.equal(r.headers.get('Access-Control-Allow-Origin'),'null');
});
test('Integrated renderer uses isolated in-memory storage and local logo without legacy login',()=>{
 const raw=`<html><head></head><body class="ragasaan-locked app-light"><script src="./security-app.js"></script><script>function resetZoom() {} async function loadGitHubDatabases() {} function saveStyle() {} async function loadGitHubCompanyLogo() {} function restoreEventSnapshot(){if(!confirm('Load this event and replace the current event menu and design settings?'))return false;}</script></body></html>`;
 const h=integratedHtml(raw,'abc');assert.match(h,/Object.defineProperty\(window,name/);assert.match(h,/data:image\/png;base64,abc/);assert.match(h,/src="\.\/lab-bridge.mjs"/);assert.doesNotMatch(h,/src="\.\/security-app\.js"/);assert.match(h,/DRAFT — NOT FOR SERVICE/);assert.doesNotMatch(h,/if\(!confirm\('Load this event/);
});
test('Integrated bridge retains save contract v3 and targets only parent, not popup',()=>{
 const s=integratedBridge(readFileSync(new URL('../../../scripts/menu-renderer-lab-bridge.mjs',import.meta.url),'utf8'));
 assert.match(s,/const peer=window.parent/);assert.match(s,/if\(peer!==window&&validNonce/);assert.match(s,/prepareRendererDraft\(active,eventSnapshot\(\),state.designs\)/);assert.doesNotMatch(s,/history.replaceState\(/);assert.doesNotMatch(s,/from '\/menu-/);
});
test('Frame relay matches exact opaque origin, frame and nonce; remote invocation blocked',async()=>{
 const e={origin:'null',source:peer,data:{protocol:PROTOCOL,nonce,type:'save'}};
 assert.equal(integratedMatch(e,peer,nonce,'save'),true);assert.equal(integratedMatch({...e,source:{}},peer,nonce,'save'),false);assert.equal(integratedMatch({...e,origin:'http://127.0.0.1:8787'},peer,nonce,'save'),false);assert.equal(integratedMatch(e,peer,'cd'.repeat(16),'save'),false);
 assert.equal(integratedURL(nonce),'/__menu-local/#handoff='+nonce);assert.throws(()=>integratedURL('event data'));
 await assert.rejects(openIntegratedRenderer(()=>{throw Error('must not fetch')},{location:{origin:'https://example.invalid'}}),/only on the local/);
});
