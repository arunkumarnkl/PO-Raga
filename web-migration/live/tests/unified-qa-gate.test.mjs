import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {validateQaTarget,validateRemoteQa,qaTarget} from '../../../scripts/validate-unified-qa.mjs';
const root=new URL('../../../',import.meta.url);
const config=()=>JSON.parse(readFileSync(new URL('wrangler.staging.example.json',root),'utf8'));
const prod=readFileSync(new URL('wrangler.production.example.toml',root),'utf8');
test('Unified QA release refuses a production target, added bindings or identifier drift',()=>{
 assert.equal(validateQaTarget(config(),prod),true);
 for(const change of [
  c=>c.name='ragasaan-po-live',
  c=>c.d1_databases[0].binding='DB',
  c=>c.d1_databases[0].database_id='ba8051c4-259d-4c0c-aacd-cfc596653bef',
  c=>c.r2_buckets[0].bucket_name='ragasaan-po-menu-live-assets',
  c=>c.vars.MENU_PRODUCTION_ENABLED='yes',
  c=>c.env={production:{}},
  c=>c.routes=['live.example.com/*'],
  c=>c.triggers={crons:['* * * * *']},
  c=>c.d1_databases.push({...c.d1_databases[0],binding:'DB'})
 ]){const c=config();change(c);assert.throws(()=>validateQaTarget(c,prod));}
 assert.throws(()=>validateQaTarget(config(),prod+'\ndatabase_id = "'+qaTarget.databaseId+'"\n'));
 assert.throws(()=>validateQaTarget(config(),prod+'\nbucket_name = "'+qaTarget.bucket+'"\n'));
});
test('Remote QA verification must confirm exact D1/R2 identities and separate auth configuration',()=>{
 const db={uuid:qaTarget.databaseId,name:qaTarget.databaseName},bucket={name:qaTarget.bucket},secrets=[{name:'ADMIN_SETUP_KEY'},{name:'AUTH_RATE_SECRET'}];
 assert.equal(validateRemoteQa(db,bucket,secrets),true);
 assert.throws(()=>validateRemoteQa({...db,uuid:'wrong'},bucket,secrets));
 assert.throws(()=>validateRemoteQa(db,{name:'ragasaan-po-menu-live-assets'},secrets));
 assert.throws(()=>validateRemoteQa(db,bucket,[]));
});
test('Manual workflow uses the isolated wrapper, exact reviewed SHA and no production secret or seed writes',()=>{
 const source=readFileSync(new URL('.github/workflows/deploy-po-auth-staging.yml',root),'utf8');
 assert.match(source,/UNIFIED_QA_ONLY:\$REVIEWED_SHA/);
 assert.match(source,/wrangler d1 migrations apply MENU_STAGING_DB --remote --config wrangler\.staging\.example\.json/);
 assert.match(source,/wrangler deploy --config wrangler\.staging\.example\.json/);
 assert.doesNotMatch(source,/wrangler\.live\.toml|wrangler\.production\.toml|secret put|seed-cloud|RAGASAAN_D1_STAGING_ID/);
 assert.match(source,/node scripts\/validate-unified-qa\.mjs --remote-check/);
});
