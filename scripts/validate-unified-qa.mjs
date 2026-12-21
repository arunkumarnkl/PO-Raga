// Fail closed on target drift. Only the dedicated QA binding can be deployed
// by the manual unified QA workflow. Does not read credential secret values.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
export const qaTarget=Object.freeze({
 worker:'ragasaan-po-menu-staging',
 origin:'https://ragasaan-po-menu-staging.arunkumarnkl.workers.dev',
 databaseName:'ragasaan-po-menu-qa-mwxk6db6-89b37287',
 databaseId:'1df63a46-8d9f-4062-a3ba-49b82d43743b',
 bucket:'ragasaan-po-menu-qa-logos-mwxk6db6-89b37287'
});
export function validateQaTarget(c,production){
 assert.deepEqual(Object.keys(c).sort(),['name','main','compatibility_date','workers_dev','preview_urls','build','assets','d1_databases','vars','r2_buckets','ai'].sort());
 assert.equal(c.name,qaTarget.worker);
 assert.equal(c.main,'scripts/menu-staging-worker.mjs');
 assert.equal(c.workers_dev,true);
 assert.equal(c.preview_urls,false);
 assert.equal(c.build.command,'npm run build:unified -- staging');
 assert.equal(c.assets.directory,'web-migration/live/public');
 assert.equal(c.assets.binding,'ASSETS');
 assert.deepEqual(c.ai,{binding:'MENU_DESIGN_AI'});
 assert.equal(c.assets.run_worker_first,true);
 assert.equal(c.vars.MENU_STAGING_ENABLED,'yes');
 assert.equal(c.vars.MENU_STAGING_ORIGIN,qaTarget.origin);
 assert.ok(!c.vars.MENU_PRODUCTION_ENABLED);
 assert.ok(!c.env&&!c.routes&&!c.route&&!c.services&&!c.dispatch_namespaces&&!c.unsafe&&!c.send_email&&!c.hyperdrive&&!c.kv_namespaces&&!c.durable_objects&&!c.queues);
 assert.deepEqual(c.d1_databases,[{binding:'MENU_STAGING_DB',database_name:qaTarget.databaseName,database_id:qaTarget.databaseId,migrations_dir:'web-migration/live/migrations'}]);
 assert.deepEqual(c.r2_buckets,[{binding:'EVENT_LOGOS',bucket_name:qaTarget.bucket}]);
 // An unexpected future production configuration sharing either resource
 // blocks the release, even if the QA config itself has not changed.
 const productionWorker=/^name\s*=\s*"([^"]+)"/m.exec(production)?.[1];
 const productionDbs=[...production.matchAll(/^database_id\s*=\s*"([^"]+)"/gm)].map(m=>m[1]);
 const productionBuckets=[...production.matchAll(/^bucket_name\s*=\s*"([^"]+)"/gm)].map(m=>m[1]);
 assert.ok(productionWorker&&productionDbs.length&&productionBuckets.length,'Production identity must be readable for comparison.');
 assert.notEqual(productionWorker,c.name);
 assert.ok(!productionDbs.includes(c.d1_databases[0].database_id),"QA D1 overlaps production");
 assert.ok(!productionBuckets.includes(c.r2_buckets[0].bucket_name),"QA bucket overlaps production");
 return true;
}
export function validateRemoteQa(d1,r2,secrets){
 assert.equal(d1.uuid,qaTarget.databaseId,'Remote D1 UUID must be the reviewed QA database.');
 assert.equal(d1.name,qaTarget.databaseName);
 assert.equal(r2.name,qaTarget.bucket);
 const names=new Set(secrets.map(s=>s.name));
 assert.ok(names.has('AUTH_RATE_SECRET')&&names.has('ADMIN_SETUP_KEY'),'Configure dedicated QA authentication secrets on the QA Worker first; do not copy production secrets.');
 return true;
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===process.argv[1]){
 const config=JSON.parse(readFileSync(new URL('../wrangler.staging.example.json',import.meta.url),'utf8'));
 const production=readFileSync(new URL('../wrangler.production.example.toml',import.meta.url),'utf8');
 validateQaTarget(config,production);
 if(process.argv[2]==='--remote-check'){
  const readEnv=name=>JSON.parse(readFileSync(process.env[name],'utf8'));
  validateRemoteQa(readEnv('QA_D1_INFO'),readEnv('QA_R2_INFO'),readEnv('QA_SECRETS'));
  console.log('Verified remote QA D1, artwork bucket and required authentication secret names.');
 }else if(process.argv.length!==2)throw Error('Unknown option.');
 console.log('Verified isolated QA configuration. No production bindings.');
}
