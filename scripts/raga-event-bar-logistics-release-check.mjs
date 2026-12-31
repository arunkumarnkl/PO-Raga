import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
const BASE='3390c9282ae3938320070e40edb7aebe47bc1933';
const APPROVED='d1eea9dc70b7f86f4c7b2e139ffbdcbc08f30df1';
const LIVE='ac324e11-2568-40f8-b5e3-afa112f5aa11';
const OLD_STAGE='01ae9e08-17fa-48ab-b23b-d15843b11d4f';
const DB='ba8051c4-259d-4c0c-aacd-cfc596653bef',STAGE_DB='1df63a46-8d9f-4062-a3ba-49b82d43743b';
const source=path.resolve(process.env.SOURCE_DIR||'.');
const mode=process.argv[2],sha=process.env.CANDIDATE_SHA;
const git=(...args)=>execFileSync('git',args,{cwd:source,encoding:'utf8'}).trim();
assert.match(sha||'',/^[0-9a-f]{40}$/,'Full candidate SHA required');
assert.equal(sha,APPROVED,'Candidate has not been pinned in the trusted release controller');
assert.equal(git('rev-parse','HEAD'),sha,'Checkout does not match candidate');
git('merge-base','--is-ancestor',BASE,sha);
const allowed=new Set(["web-migration/live/drinks-commercial-client.mjs","web-migration/live/drinks-commercial-quote.mjs","web-migration/live/drinks-commercial-service.mjs","web-migration/live/drinks-package-api.mjs","web-migration/live/menu-client-review.mjs","web-migration/live/migrations/20261231_bar_logistics_pax_review.sql","web-migration/live/public/alcohol-logistics-ui.mjs","web-migration/live/public/alcohol-staff-logistics.mjs","web-migration/live/public/drinks-package-master.mjs","web-migration/live/public/drinks-package-ui.mjs","web-migration/live/public/planning.mjs","web-migration/live/sales-page.mjs","web-migration/live/sales.mjs","web-migration/live/tests/alcohol-staff-logistics.test.mjs","web-migration/live/tests/bar-logistics-browser.cjs","web-migration/live/tests/bar-logistics-event.test.mjs"]);
const changed=git('diff','--name-only','--no-renames',BASE,sha).split('\n').filter(Boolean);
assert.ok(changed.length>0&&changed.every(p=>allowed.has(p)),'Unexpected candidate changes: '+changed.filter(p=>!allowed.has(p)).join(','));
const migration='20261231_bar_logistics_pax_review.sql';
assert.equal(git('diff','--name-status',BASE,sha,'--','web-migration/live/migrations'),'A\tweb-migration/live/migrations/'+migration,'Exactly one additive review-view migration is allowed');
const files=fs.readdirSync(path.join(source,'web-migration/live/migrations')).filter(n=>n.endsWith('.sql')).sort();
assert.ok(files.length>0);
const baseFiles=files.filter(n=>n!==migration);assert.equal(baseFiles.length,124);assert.equal(files.length,125);
const checkHistory=(rows,expected,allowEither=false)=>{
 const applied=rows.map(r=>r.name);
 assert.equal(new Set(applied).size,applied.length,'Duplicate migration history');
 const actual=[...applied].sort();
 if(allowEither&&JSON.stringify(actual)===JSON.stringify(files))return;
 assert.deepEqual(actual,expected,'Complete migration history differs');
};
if(mode==='local'){console.log('Ancestry, permitted changes and one additive migration verified; migrations:',files.length);process.exit(0);}
const token=process.env.CLOUDFLARE_API_TOKEN,account=process.env.CLOUDFLARE_ACCOUNT_ID;
assert.ok(token&&account,'Cloudflare credentials required');
const root='https://api.cloudflare.com/client/v4/accounts/'+encodeURIComponent(account);
async function cf(endpoint,body){
 const response=await fetch(root+endpoint,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
  ...(body?{body:JSON.stringify(body)}:{}),redirect:'error',signal:AbortSignal.timeout(30000)});
 const json=await response.json().catch(()=>null);
 assert.ok(response.ok&&json?.success,'Cloudflare check failed: '+endpoint.split('?')[0]+' HTTP '+response.status);
 return json.result;
}
async function query(db,sql){const result=await cf('/d1/database/'+db+'/query',{sql,params:[]});
 assert.ok(Array.isArray(result)&&result[0]?.success!==false&&Array.isArray(result[0]?.results),'D1 query failed');return result[0].results;}
async function version(worker){
 const d=(await cf('/workers/scripts/'+worker+'/deployments')).deployments[0];
 assert.equal(d.versions.length,1,'Split deployment not supported');assert.equal(d.versions[0].percentage,100);
 return d.versions[0].version_id;
}
async function identity(worker,db,bucket,binding){
 const {bindings}=await cf('/workers/scripts/'+worker+'/settings');
 assert.deepEqual(bindings.filter(b=>b.type==='d1').map(b=>[b.name,b.id??b.database_id]),[[binding,db]]);
 assert.deepEqual(bindings.filter(b=>b.type==='r2_bucket').map(b=>[b.name,b.bucket_name]),[['EVENT_LOGOS',bucket]]);
 const info=await cf('/d1/database/'+db);assert.equal(info.uuid,db);assert.equal(info.version,'production');
 const production=worker==='ragasaan-po-live';
 const expected=production&&['pre-prod-deploy','post-prod'].includes(mode)||!production&&mode!=='pre-stage'?files:baseFiles;
 checkHistory(await query(db,'SELECT name FROM d1_migrations ORDER BY name'),expected,!production&&mode==='pre-stage');
 if(expected===files){const view=await query(db,"SELECT sql FROM sqlite_master WHERE name='ops_drinks_pax_state' AND type='view'");assert.ok(view.length===1&&view[0].sql.includes('bar-logistics')&&view[0].sql.includes('terms.services.timing'),'Bar service review migration missing');}
 const managed=await cf('/r2/buckets/'+bucket+'/domains/managed'),custom=await cf('/r2/buckets/'+bucket+'/domains/custom');
 assert.equal(managed.enabled,false,'R2 must remain private');
 assert.ok(Array.isArray(custom.domains)&&custom.domains.every(d=>d.enabled===false),'R2 custom access must remain private');
 if(worker==='ragasaan-po-menu-staging'){
  const flags={MENU_STAGING_ENABLED:'yes',MENU_STAGING_ORIGIN:'https://ragasaan-po-menu-staging.arunkumarnkl.workers.dev',MENU_CLIENT_REVIEW_ENABLED:'yes',MENU_DESIGN_AI_ENABLED:'yes'};
  for(const [key,value] of Object.entries(flags))assert.ok(bindings.some(b=>b.type==='plain_text'&&b.name===key&&b.text===value),'Staging flag mismatch: '+key);
 }
 if(worker==='ragasaan-po-live'){
  const flags={MENU_STUDIO_WRITE_ENABLED:'true',MENU_PRODUCTION_ENABLED:'yes',MENU_PRODUCTION_ORIGIN:'https://ragasaan-po-live.arunkumarnkl.workers.dev',
   MENU_CLIENT_REVIEW_ENABLED:'yes',MENU_DESIGN_AI_ENABLED:'yes',MENU_PRODUCTION_PRINT_ENABLED:'yes',MENU_EVENT_ASSETS_ENABLED:'yes'};
  for(const [key,value] of Object.entries(flags))assert.ok(bindings.some(b=>b.type==='plain_text'&&b.name===key&&b.text===value),'Production flag mismatch: '+key);
  const secrets=await cf('/workers/scripts/'+worker+'/secrets');assert.ok(secrets.some(s=>s.name==='AUTH_RATE_SECRET'));
 }
}
async function snapshot(){
 const tables=(await query(DB,"SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '\\_cf\\_%' ESCAPE '\\' ORDER BY name")).map(r=>r.name);
 const counts={};
 for(const t of tables){const quoted='"'+t.replaceAll('"','""')+'"';const rows=await query(DB,'SELECT COUNT(*) AS n FROM '+quoted);counts[t]=Number(rows[0].n);}
 assert.ok(Object.hasOwn(counts,'d1_migrations')&&Object.hasOwn(counts,'takeaway_orders')&&Object.hasOwn(counts,'ops_sheet_history'));
 return counts;
}
const live=await version('ragasaan-po-live'),stage=await version('ragasaan-po-menu-staging');
await identity('ragasaan-po-live',DB,'ragasaan-po-menu-live-assets','DB');
await identity('ragasaan-po-menu-staging',STAGE_DB,'ragasaan-po-menu-qa-logos-mwxk6db6-89b37287','MENU_STAGING_DB');
const n=(await query(DB,"SELECT COUNT(*) n FROM sqlite_master WHERE name IN ('takeaway_orders','takeaway_log','takeaway_receipts','ops_sheet_history','sheet_history_insert','sheet_history_update','sheet_history_delete','takeaway_new','takeaway_change')"))[0].n;
assert.equal(n,9,'Required history or Takeaway schema missing');
assert.equal((await query(DB,'SELECT COUNT(*) n FROM ops_event_sheet s LEFT JOIN ops_sheet_history h ON h.event_id=s.event_id AND h.revision=s.revision WHERE h.event_id IS NULL'))[0].n,0,'Event history coverage incomplete');
if(mode==='pre-stage'){assert.equal(live,LIVE);fs.writeFileSync(process.env.STAGE_BEFORE_PATH,JSON.stringify({stage}),{mode:0o600});}
else if(mode==='pre-stage-deploy'){assert.equal(live,LIVE);}
else if(mode==='post-stage'){
 assert.equal(live,LIVE);assert.notEqual(stage,JSON.parse(fs.readFileSync(process.env.STAGE_BEFORE_PATH,'utf8')).stage);
 fs.writeFileSync(process.env.RECEIPT_PATH,JSON.stringify({candidate:sha,base:BASE,production:live,staging:stage,run_id:process.env.GITHUB_RUN_ID}),{mode:0o600});
}

else if(mode==='pre-backup'||mode==='backup-snapshot'){
 assert.equal(live,LIVE);
 if(mode==='backup-snapshot'){
  const checkpoint=new Date(Date.now()-60000).toISOString();
  const bookmark=await cf('/d1/database/'+DB+'/time_travel/bookmark?timestamp='+encodeURIComponent(checkpoint));
  assert.ok(typeof bookmark.bookmark==='string'&&bookmark.bookmark.length>6,'Recovery bookmark unavailable');
  const secretNames=(await cf('/workers/scripts/ragasaan-po-live/secrets')).map(s=>s.name).sort();
  fs.writeFileSync(process.env.SNAPSHOT_PATH,JSON.stringify({counts:await snapshot(),checkpoint,bookmark:bookmark.bookmark,candidate:sha,production:live,secretNames}),{mode:0o600});
 }
}
else if(mode==='pre-prod'||mode==='snapshot'||mode==='pre-prod-deploy'){
 assert.equal(live,LIVE);
 const receipt=JSON.parse(fs.readFileSync(process.env.RECEIPT_PATH,'utf8'));
 assert.equal(receipt.candidate,sha);assert.equal(receipt.base,BASE);assert.equal(receipt.production,LIVE);
 assert.equal(receipt.run_id,process.env.STAGING_RUN_ID);assert.equal(receipt.staging,stage);
 if(mode==='snapshot'){
  const checkpoint=new Date(Date.now()-60000).toISOString();
  const bookmark=await cf('/d1/database/'+DB+'/time_travel/bookmark?timestamp='+encodeURIComponent(checkpoint));
  assert.ok(typeof bookmark.bookmark==='string'&&bookmark.bookmark.length>6,'Recovery bookmark unavailable');
  const secretNames=(await cf('/workers/scripts/ragasaan-po-live/secrets')).map(s=>s.name).sort();
  fs.writeFileSync(process.env.SNAPSHOT_PATH,JSON.stringify({counts:await snapshot(),checkpoint,bookmark:bookmark.bookmark,candidate:sha,production:live,secretNames}),{mode:0o600});
 }
}
else if(mode==='snapshot-after'){
 const before=JSON.parse(fs.readFileSync(process.env.SNAPSHOT_PATH,'utf8'));
 assert.equal(live,LIVE);assert.deepEqual(await snapshot(),before.counts,'Database changed during export; retry backup');
}
else if(mode==='post-prod'){
 assert.notEqual(live,LIVE);
 const before=JSON.parse(fs.readFileSync(process.env.SNAPSHOT_PATH,'utf8'));
 assert.deepEqual((await cf('/workers/scripts/ragasaan-po-live/secrets')).map(s=>s.name).sort(),before.secretNames,'Production secret names changed');
 console.log('Production version:',live);
}
else throw Error('Unknown check mode');
console.log(mode+' passed; complete migration count: '+files.length);

