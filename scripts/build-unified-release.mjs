// Build only: no cloud calls, migration, seeding, or deploy.
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {STAGING_ORIGIN, PRODUCTION_ORIGIN} from '../web-migration/live/public/menu-staging-origin.mjs';
import {buildLocalMenuAssets} from './menu-local-build.mjs';
const mode=process.argv[2];
if(process.argv.length!==3||!['production','staging'].includes(mode)) throw Error('Select production or staging explicitly.');
const expected=mode==='production'?'':'https://ragasaan-po-menu-staging.arunkumarnkl.workers.dev';
if(STAGING_ORIGIN!==expected||PRODUCTION_ORIGIN!=='https://ragasaan-po-live.arunkumarnkl.workers.dev') throw Error('Wrong compiled release origin. Use a separate prepared staging checkout or clean production checkout.');
const root=fileURLToPath(new URL('../',import.meta.url));
const r=spawnSync(process.execPath,['web-migration/live/scripts/embed-static.mjs','--internal'],{cwd:root,stdio:'inherit'});
if(r.error||r.status!==0) throw Error('Public asset build failed.');
buildLocalMenuAssets();
console.log('Unified '+mode+' build complete. No remote operations performed.');
