import {readFileSync,writeFileSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {makePreviewHtml,verifyAssets,allowedScripts} from './menu-renderer-preview.mjs';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const once=(s,a,b)=>{if(s.split(a).length!==2)throw Error('Integrated renderer source mismatch: '+a);return s.replace(a,()=>b);};
// Opaque-origin sandbox cannot use browser storage. Supply private in-memory
// storage only inside the isolated document, before any original code runs.
const shim=`<script>(function(){for(const name of ['localStorage','sessionStorage']){const data=new Map();Object.defineProperty(window,name,{value:Object.freeze({getItem:k=>data.has(String(k))?data.get(String(k)):null,setItem:(k,v)=>data.set(String(k),String(v)),removeItem:k=>data.delete(String(k)),clear:()=>data.clear(),key:i=>[...data.keys()][i]??null,get length(){return data.size}})});}})();</script>`;
// Integrated print workspace: left editing/format rail and live paper on the right.
// Preserve the original theme gallery as a separate right-hand rail on wide screens.
const integratedWorkspaceStyle=`<style id="raga-integrated-workspace-layout">
@media screen{
#lab-workspace[data-studio-view="style"]:not([data-expanded=yes]){grid-template-columns:minmax(245px,32fr) minmax(0,50fr) minmax(175px,18fr)!important;grid-template-areas:"editor canvas gallery"!important}
#lab-workspace[data-studio-view="print"]:not([data-expanded=yes]){grid-template-columns:minmax(245px,36fr) minmax(0,64fr)!important;grid-template-areas:"editor canvas"!important}
#lab-workspace[data-studio-view="style"] #lab-original-theme-gallery,#lab-workspace[data-studio-view="style"] #lab-editor,#lab-workspace[data-studio-view="print"] #lab-editor{background:#fffdf7!important;border-color:#cdbb91!important}
#lab-workspace[data-studio-view]:not([data-studio-view=""]) #po-raga-lab-output{background:#f5f0e4!important}
#lab-workspace[data-studio-view="style"] #lab-editor-heading,#lab-workspace[data-studio-view="print"] #lab-editor-heading{color:#59431d}
@media(max-width:960px){#lab-workspace[data-studio-view="style"]:not([data-expanded=yes]){grid-template-columns:minmax(205px,38fr) minmax(0,62fr)!important;grid-template-areas:"editor canvas"!important}#lab-workspace[data-studio-view="style"]:not([data-expanded=yes]) #lab-original-theme-gallery{display:none!important}}
@media(max-width:640px){#lab-workspace[data-studio-view="style"]:not([data-expanded=yes]),#lab-workspace[data-studio-view="print"]:not([data-expanded=yes]){grid-template-columns:minmax(0,1fr)!important;grid-template-rows:minmax(160px,43%) minmax(0,57%);grid-template-areas:"editor" "canvas"!important}}
}
#lab-workspace[data-combined=yes] #studio-jobs{border:1px solid #c3a758;background:#fffaf0;border-radius:8px;padding:12px;margin:12px 0}
#studio-jobs>summary{cursor:pointer;font-weight:700;color:#604416}
#lab-workspace[data-combined=yes] #lab-design-formats select{width:100%;margin:0 0 10px;padding:10px}
#lab-workspace[data-combined=yes] #lab-editor{padding:15px!important;line-height:1.5;overflow:auto;min-width:0}
#lab-workspace[data-combined=yes] #lab-original-theme-gallery{display:block!important;max-height:340px;overflow:auto}
#lab-workspace[data-combined=yes] .lab-format-tiles{gap:7px}
#lab-workspace[data-combined=yes] .lab-format-tiles button{min-height:38px}
@media screen and (min-width:761px){#lab-workspace[data-combined=yes][data-studio-view=style]:not([data-expanded=yes]){grid-template-columns:minmax(310px,30fr) minmax(0,70fr)!important;grid-template-areas:"editor canvas"!important;gap:16px!important}}
@media screen{
 #po-raga-lab:has(#lab-workspace[data-combined=yes]){height:100dvh!important;max-height:100dvh!important;box-sizing:border-box;padding:0!important}
 #po-raga-lab:has(#lab-workspace[data-combined=yes])>header{padding:5px 10px!important;background:#fffcf5!important;gap:8px!important}
 #po-raga-lab:has(#lab-workspace[data-combined=yes])>header :is(button,input){min-height:29px!important;padding:4px 9px!important;margin:0!important;box-sizing:border-box;font:12px Arial!important;border-radius:5px!important}
 #po-raga-lab:has(#lab-workspace[data-combined=yes]) #lab-print-selected{background:#d6b566!important;color:#30240f!important;border:1px solid #b49345!important;font-weight:bold!important}
 #po-raga-lab:has(#lab-workspace[data-combined=yes]) #lab-canvas-tools{justify-content:flex-end;flex:1 1 auto!important}
 #po-raga-lab:has(#lab-workspace[data-combined=yes]) #lab-canvas-tools strong,#lab-workspace[data-combined=yes] :is(.lab-draft-note,#lab-editor-heading){display:none!important}
 #lab-workspace[data-combined=yes] #lab-editor{padding:9px!important}
 #lab-workspace[data-combined=yes] #lab-design-formats select{padding:6px!important;margin:0 0 4px!important}
 #lab-workspace[data-combined=yes] .lab-format-tiles button{min-height:30px!important}
 #lab-workspace[data-combined=yes] #po-raga-lab-output{padding:7px!important;box-sizing:border-box;min-height:0!important}
}
@media screen{
 #lab-workspace[data-combined=yes] #lab-original-theme-gallery[hidden],#lab-workspace[data-combined=yes][data-expanded=yes] #lab-original-theme-gallery{display:none!important}
 #lab-workspace[data-combined=yes][data-gallery=right][data-studio-view=style]:not([data-expanded=yes]){grid-template-columns:clamp(310px,26vw,410px) minmax(0,1fr) clamp(236px,19vw,330px)!important;grid-template-areas:"editor canvas gallery"!important;gap:10px!important}
 #lab-workspace[data-combined=yes][data-gallery=right] #lab-original-theme-gallery{max-height:none;min-height:0;align-self:stretch;border-left:1px solid #dfd2b5;padding:12px;background:#fffcf6}
 #lab-workspace[data-combined=yes] .lab-theme-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
 #lab-workspace[data-combined=yes] .lab-theme-choice{display:flex;flex-direction:column;align-items:stretch;gap:3px;border:1px solid #ded6c7;border-radius:6px;background:white;padding:7px;cursor:pointer}
 #lab-workspace[data-combined=yes] .lab-theme-choice:hover,#lab-workspace[data-combined=yes] .lab-theme-choice[aria-pressed=true]{background:#fff3ce;box-shadow:inset 0 0 0 2px #b88c2b}
 #lab-workspace[data-combined=yes] .lab-theme-choice strong{font-size:11px;line-height:1.25}
 #lab-workspace[data-combined=yes] .lab-theme-sample{display:grid;place-items:center;min-height:clamp(34px,5.2vh,54px);letter-spacing:1px;border-width:3px!important;border-style:double!important;border-color:currentColor!important;background:#fffefb;font-size:13px}
 #lab-workspace[data-combined=yes] #lab-original-theme-gallery h2{font:600 16px Georgia;color:#614619}
 #lab-workspace[data-combined=yes] #lab-original-theme-gallery p{line-height:1.45;color:#5e574a;margin:6px 0 12px}
}
#lab-workspace[data-combined=yes] .lab-format-tiles{display:flex!important;gap:5px!important}
#lab-workspace[data-combined=yes] .lab-format-tiles button{flex:1;min-width:0;padding:6px 1px!important;line-height:0;border-radius:6px}
#lab-workspace[data-combined=yes] .lab-format-tiles button[aria-pressed=true]{background:#513b18!important;color:white!important}
#lab-workspace[data-combined=yes] #lab-design-formats{padding:10px;border-color:#ddcfae}
#lab-workspace[data-combined=yes] #lab-design-formats h3{margin:6px 0;font-size:14px}
#lab-workspace[data-combined=yes] #lab-design-formats .tag-quick:not([hidden]){display:flex;align-items:center;justify-content:space-between;margin-top:10px;font-size:13px}
#lab-workspace[data-combined=yes] #lab-design-formats .tag-quick select{margin:0!important;width:auto!important}
#lab-workspace[data-combined=yes] #studio-jobs{padding:9px;margin:6px 0}
#studio-jobs .lab-batch-row{grid-template-columns:18px 1fr 48px 81px;gap:4px;min-height:36px;font-size:12px}
#studio-jobs .lab-batch-row select{width:100%;padding:4px;font-size:11px}
#studio-jobs .lab-batch-row input{margin:0}
#studio-jobs .batch-head{font-weight:bold;color:#695127}
#studio-jobs button{padding:6px 10px;background:#f2dfa6;border-radius:5px}
/* Keep proof warnings clear of the brand mark on small cards. */
#raga-single-print-root :is(.paper-a8-single,.paper-canape-single)>.lab-proof-stamp{writing-mode:vertical-rl;left:1mm!important;right:auto!important;top:1mm!important;bottom:1mm!important;font-size:6pt!important}
</style>`;
export function integratedHtml(original,logo){
 let h=makePreviewHtml(original);
 h=once(h,'<head>','<head>'+shim);
 h=once(h,'src="/lab-bridge.mjs"','src="./lab-bridge.mjs"');
 h=once(h,'Original Menu Studio · Local renderer preview','Menu Studio · Integrated local draft');
 h=once(h,"if(!confirm('Load this event and replace the current event menu and design settings?'))return false;",'// The parent explicitly opens the linked draft; no legacy modal in the sandbox.');
 h=once(h,'async function loadGitHubCompanyLogo() {',`async function loadGitHubCompanyLogo() { state.sharedCompanyLogo='data:image/png;base64,${logo}';applySharedLogos();renderPreview();return true;`);
 // Suppress the unsupported original file picker in linked-only workspace.
 h=once(h,'<label>Open saved-menu preview file','<label hidden>Open saved-menu preview file');
 h=once(h,'for(const record of group.rows){',`for(const record of group.rows.flatMap(row=>{
   if(!target.dataset.tagPreview)return [row];
   const count=Number(target.dataset.tagPreview==='saved'?row.item.tagCopies?.[fmt]??1:target.dataset.tagPreview);
   return Array.from({length:Number.isInteger(count)&&count>=1&&count<=4?count:1},()=>row);
 })){ `);
 h=once(h,'used<=height+2-reserve','used<=height+(fmt==="foldtags-grid"?-1:2)-reserve');
 // Retry a crowded fold panel with a smaller brand mark before refusing to print.
 h=once(h,'if(!fitTagLabel(label)){',`let fits=fitTagLabel(label);
 if(!fits&&fmt==='foldtags-grid'){
   const body=label.querySelector('[data-label-body]');
   const logo=body.previousElementSibling;
   logo.style.marginBottom='1px';
   body.querySelector('[data-label-text]').style.gap='1px';
   for(const height of [32,24,18]){
     for(const img of logo.querySelectorAll('img')){
       img.style.maxHeight=height+'px';img.style.width='auto';img.style.maxWidth='100%';img.style.display='block';
     }
     if(fitTagLabel(label)){fits=true;break;}
   }
 }
 if(!fits){`);
 h=once(h,'</head>',integratedWorkspaceStyle+'</head>');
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
 map['index.html']=markMissingDeclarations(map['index.html']);
 map['meal-workspace.js']=once(map['meal-workspace.js'],"!row.allergens.length&&!row.mayContain.length?'<div>Allergens not declared</div>'","!row.allergens.length?'<small title=\"Missing allergen declaration\">⚠</small>'");
 for(const name of ['save-notice.mjs','menu-renderer-preview-package.mjs','menu-renderer-direct.mjs','menu-saved-draft.mjs','menu-staging-origin.mjs','menu-master-defaults.mjs'])map[name]=read('web-migration/live/public/'+name);
 writeFileSync(resolve(root,'scripts/menu-local-assets.generated.mjs'),'// Generated locally; never commit or deploy.\nexport const MENU_LOCAL_ASSETS='+JSON.stringify(map)+';\n');
}

function markMissingDeclarations(h){
 const warning="<span class=\"raga-missing-declaration\" contenteditable=\"false\" role=\"img\" aria-label=\"Missing allergen declaration\" title=\"Check allergens before service\" style=\"color:#8B1E20;font-size:0.8em\">⚠</span>";
 h=once(h,"if(!a&&!m&&!dietary)return '';","");
 h=once(h,"${escText(a)}</span>`:'';","${escText(a)}</span>`:'"+warning+"';");
 h=once(h,"${a?'· '+esc(a):''}","${a?'· '+esc(a):'"+warning+"'}");
 h=once(h,"return dietary+declared+(a&&m?","return dietary+declared+(m?");

 return h;
}
