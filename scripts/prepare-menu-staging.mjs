// Local build preparation only. No Wrangler deployment or database operations.
import {readFileSync,writeFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {validStagingOrigin} from '../web-migration/live/public/menu-staging-origin.mjs';
import {buildLocalMenuAssets} from './menu-local-build.mjs';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const origin=process.argv[2];
if(process.argv.length!==3||!validStagingOrigin(origin))throw Error('Provide exact https://ragasaan-po-menu-staging.<account>.workers.dev origin.');
if(!root.endsWith('PO-Raga-Menu-Staging-Candidate'))throw Error('Use a separate source-only workspace named PO-Raga-Menu-Staging-Candidate. Never prepare the live checkout.');
const f=resolve(root,'web-migration/live/public/menu-staging-origin.mjs'),before=readFileSync(f,'utf8');
if(!before.includes("export const STAGING_ORIGIN='';"))throw Error('Expected clean staging configuration.');
try{
 writeFileSync(f,before.replace("export const STAGING_ORIGIN='';",'export const STAGING_ORIGIN='+JSON.stringify(origin)+';'));
 const r=spawnSync(process.execPath,['web-migration/live/scripts/embed-static.mjs','--internal'],{cwd:root,stdio:'inherit'});if(r.status!==0)throw Error('Public asset build failed');
 buildLocalMenuAssets();
 console.log('STAGING ASSETS BUILT. No remote operations performed.');
 console.log('Release remains blocked until separate D1 identity, credentials, browser testing and outstanding features are verified.');
}catch(e){writeFileSync(f,before);throw e;}
