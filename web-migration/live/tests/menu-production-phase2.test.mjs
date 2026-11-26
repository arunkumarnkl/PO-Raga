import test from 'node:test';
import assert from 'node:assert/strict';
import {PRODUCTION_ORIGIN as o,productionPrintEnabled,eventArtworkStorageEnabled,clientCollaborationEnabled} from '../public/menu-staging-origin.mjs';
import {productionPrintAllowed} from '../public/menu-renderer-direct.mjs';
import {productionMenuResponse} from '../../../scripts/menu-production-route.mjs';
import {hydrateApprovedPrint} from '../menu-approved-export.mjs';
const env={MENU_PRODUCTION_ORIGIN:o,MENU_PRODUCTION_ENABLED:'yes',MENU_PRODUCTION_PRINT_ENABLED:'yes',MENU_CLIENT_REVIEW_ENABLED:'yes',MENU_EVENT_ASSETS_ENABLED:'yes'};
const assets={'index.html':'public','lab-bridge.mjs':'export {}'};
const req=(p,host=o,method='GET')=>new Request(host+p,{method});
test('Production capabilities require exact origin and explicit environment switches',()=>{
 assert(productionPrintAllowed(o,true));assert(!productionPrintAllowed(o,false));assert(!productionPrintAllowed(o+'.evil.test',true));
 assert(productionPrintEnabled(o,env));assert(!productionPrintEnabled(o,{...env,MENU_PRODUCTION_PRINT_ENABLED:'no'}));assert(!productionPrintEnabled(o,{}));assert(!productionPrintEnabled('https://example.test',env));
 assert(clientCollaborationEnabled(o,env));assert(!clientCollaborationEnabled(o,{...env,MENU_CLIENT_REVIEW_ENABLED:'no'}));assert(!clientCollaborationEnabled(o,{}));
 const bucket={head(){},get(){},put(){}};assert(!eventArtworkStorageEnabled(o,env));assert(eventArtworkStorageEnabled(o,{...env,EVENT_LOGOS:bucket}));assert(!eventArtworkStorageEnabled(o,{...env,EVENT_LOGOS:bucket,MENU_EVENT_ASSETS_ENABLED:'no'}));
});
test('Only opted-in production print HTML can use modals; all other renderer requests retain sandbox',()=>{
 const url='/__menu-local/?production-print=1';const r=productionMenuResponse(req(url),assets,env);
 assert.match(r.headers.get('Content-Security-Policy'),/sandbox allow-scripts allow-modals$/);assert.doesNotMatch(r.headers.get('Content-Security-Policy'),/allow-same-origin/);assert.match(r.headers.get('Content-Security-Policy'),/connect-src 'none'/);
 for(const [p,e] of [['/__menu-local/',env],['/__menu-local/lab-bridge.mjs?production-print=1',env],[url,{...env,MENU_PRODUCTION_PRINT_ENABLED:'no'}]])assert.match(productionMenuResponse(req(p),assets,e).headers.get('Content-Security-Policy'),/sandbox allow-scripts$/);
 assert.equal(productionMenuResponse(req(url,'https://example.test'),assets,env).status,403);assert.equal(productionMenuResponse(req(url,o,'POST'),assets,env).status,403);
});
test('Approved print fails closed on missing referenced images',async()=>{
 const ref='a'.repeat(64);const review={savedDraft:{designs:{a4:{coupleLogoRef:ref}}}};
 await assert.rejects(hydrateApprovedPrint(review,'e1',null),/APPROVED_IMAGE_UNAVAILABLE/);
 await assert.rejects(hydrateApprovedPrint(review,'e1',{get:async()=>null}),/APPROVED_IMAGE_UNAVAILABLE/);
 assert.deepEqual(await hydrateApprovedPrint({savedDraft:{designs:{}}},'e1',null),{savedDraft:{designs:{}},logoImages:{},artworkImages:{}});
});
