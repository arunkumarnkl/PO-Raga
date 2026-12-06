import {readFileSync,writeFileSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {makePreviewHtml,verifyAssets,allowedScripts} from './menu-renderer-preview.mjs';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const once=(s,a,b)=>{if(s.split(a).length!==2)throw Error('Integrated renderer source mismatch: '+a);return s.replace(a,()=>b);};
// Opaque-origin sandbox cannot use browser storage. Supply private in-memory
// storage only inside the isolated document, before any original code runs.
const shim=`<script>(function(){for(const name of ['localStorage','sessionStorage']){const data=new Map();Object.defineProperty(window,name,{value:Object.freeze({getItem:k=>data.has(String(k))?data.get(String(k)):null,setItem:(k,v)=>data.set(String(k),String(v)),removeItem:k=>data.delete(String(k)),clear:()=>data.clear(),key:i=>[...data.keys()][i]??null,get length(){return data.size}})});}})();</script>`;
export function integratedHtml(original,logo){
 let h=makePreviewHtml(original);
 h=once(h,'<head>','<head>'+shim);
 h=once(h,'src="/lab-bridge.mjs"','src="./lab-bridge.mjs"');
 h=once(h,'Original Menu Studio · Local renderer preview','Menu Studio · Integrated local draft');
 h=once(h,"if(!confirm('Load this event and replace the current event menu and design settings?'))return false;",'// The parent explicitly opens the linked draft; no legacy modal in the sandbox.');
 h=once(h,'async function loadGitHubCompanyLogo() {',`async function loadGitHubCompanyLogo() { state.sharedCompanyLogo='data:image/png;base64,${logo}';applySharedLogos();renderPreview();return true;`);
 // Suppress the unsupported original file picker in linked-only workspace.
 h=once(h,'<label>Open saved-menu preview file','<label hidden>Open saved-menu preview file');
 return h;
}
export function integratedBridge(source){
 let s=source.replace(/from '\/(menu-[^']+)'/g,"from './$1'");
 s=once(s,'const peer=window.opener;','const peer=window.parent;\nconst PARENT_ORIGIN=new URL(location.href).origin;');
 s=s.replaceAll('match(e,MAIN,','match(e,PARENT_ORIGIN,').replaceAll('},MAIN);','},PARENT_ORIGIN);');
 s=once(s,'if(peer&&validNonce(nonce)){','if(peer!==window&&validNonce(nonce)){');
 s=once(s,"  history.replaceState(null,'',location.pathname+location.search);",'  // Keep the nonce inside the isolated frame; opaque origins cannot use history.replaceState.');
 return s;
}
export function buildLocalMenuAssets(){
 const source=resolve(root,'integrations/menu-studio-original');verifyAssets(source);
 const logo=readFileSync(resolve(source,'assets/company-logo.png')).toString('base64');
 const read=p=>readFileSync(resolve(root,p),'utf8');
 const map={'index.html':integratedHtml(read('integrations/menu-studio-original/index.html'),logo),'lab-bridge.mjs':integratedBridge(read('scripts/menu-renderer-lab-bridge.mjs')),'assets/company-logo.png':logo};
 for(const name of [...allowedScripts,'master-batch.css','meal-workspace.css','basic-mode.css','workspace-mode.css','security.css'])map[name]=read('integrations/menu-studio-original/'+name);
 for(const name of ['save-notice.mjs','menu-renderer-preview-package.mjs','menu-renderer-direct.mjs','menu-saved-draft.mjs','menu-staging-origin.mjs','menu-master-defaults.mjs'])map[name]=read('web-migration/live/public/'+name);
 writeFileSync(resolve(root,'scripts/menu-local-assets.generated.mjs'),'// Generated locally; never commit or deploy.\nexport const MENU_LOCAL_ASSETS='+JSON.stringify(map)+';\n');
}
