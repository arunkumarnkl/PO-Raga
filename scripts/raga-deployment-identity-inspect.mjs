import assert from 'node:assert/strict';
const root='https://api.cloudflare.com/client/v4/accounts/'+encodeURIComponent(process.env.CLOUDFLARE_ACCOUNT_ID);
async function get(path){const r=await fetch(root+path,{headers:{Authorization:'Bearer '+process.env.CLOUDFLARE_API_TOKEN},signal:AbortSignal.timeout(30000)});const j=await r.json();assert.ok(r.ok&&j.success,'Read failed '+r.status);return j.result;}
for(const worker of ['ragasaan-po-live','ragasaan-po-menu-staging']){
 const deployments=await get('/workers/scripts/'+worker+'/deployments');
 const current=deployments.deployments[0],id=current.versions[0].version_id;
 const v=await get('/workers/scripts/'+worker+'/versions/'+id);
 console.log(JSON.stringify({worker,version:id,created:v.metadata?.created_on,annotations:v.annotations,deployAnnotations:current.annotations,source:v.metadata?.source,tag:v.metadata?.tag}));
}
