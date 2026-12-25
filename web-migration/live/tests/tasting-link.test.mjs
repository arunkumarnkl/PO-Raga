import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../worker.mjs';
import {setup} from './tasting-fixture.mjs';

test('staff calendar navigation restores only the event key and keeps API requests private',async()=>{
 const {env}=setup();
 const root='https://ragasaan-po-live.arunkumarnkl.workers.dev';
 Object.assign(env,{MENU_PRODUCTION_ORIGIN:root,MENU_PRODUCTION_ENABLED:'yes',MENU_CLIENT_REVIEW_ENABLED:'yes'});
 const open=(query='',Accept='text/html',method='GET')=>worker.fetch(new Request(root+'/api/tastings'+query,{headers:{Accept,Origin:root,"Content-Type":"application/json"},method}),env,{});
 const page=await open();
 assert.equal(page.status,303);
 assert.equal(page.headers.get('location'),'/?workspace=tastings');
 assert.equal(page.headers.get('cache-control'),'no-store');
 assert.equal((await open('?key=s:42&next=https://example.org')).headers.get('location'),'/?workspace=tastings&key=s%3A42');
 assert.equal((await open('','application/json')).status,401);
 assert.equal((await open('','text/html','POST')).status,401);
});
