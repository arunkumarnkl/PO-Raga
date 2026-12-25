// Deliberately separate local QA server; never deployed as a Worker.
import http from 'node:http';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
export const PORT=8791;
export const allowedScripts=['dietary-status.js','allergen-labels.js','meal-workspace.js','workspace-mode.js','basic-mode.js','event-sections.js','batch-print.js'];
const styles=['master-batch.css','meal-workspace.css','basic-mode.css','workspace-mode.css','security.css'];
const assetNames=[...allowedScripts,...styles,'assets/company-logo.png'];
const source=resolve(root,'integrations/menu-studio-original');
const csp="default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; form-action 'none'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'; worker-src 'none'";
export function localPreviewRequest(req){return ['GET','HEAD'].includes(req.method)&&req.headers.host===`127.0.0.1:${PORT}`;}
const once=(s,a,b)=>{if(s.split(a).length!==2)throw Error('Original source marker mismatch: '+a);return s.replace(a,()=>b);};
const labStyle=`<style id="po-raga-preview-style">
body{display:block!important;overflow:auto!important;height:auto!important;background:#fff!important;color:#111!important;margin:0!important}
body>:not(#po-raga-lab):not(script):not(style){display:none!important}
#po-raga-lab{display:block!important;min-height:100vh;background:#fff;color:#111;font:14px system-ui,sans-serif;padding:12px}
#po-raga-lab>header{position:sticky;top:0;z-index:1000;background:#fff;border-bottom:1px solid #bbb;padding:10px 0}
#po-raga-lab h1{font-size:20px;margin:0 0 6px;font-weight:700}#po-raga-lab p{margin:5px 0}
#po-raga-lab label,#po-raga-lab select,#po-raga-lab input{color:#111;background:white}#po-raga-lab select{border:1px solid #aaa;padding:5px;margin:5px}
#po-raga-lab .lab-toolbar{display:flex;flex-wrap:wrap;gap:10px;align-items:center}
#po-raga-lab-output{overflow:auto;padding:14px;background:#eee;min-height:300px;display:flex;flex-direction:column;align-items:flex-start}
#po-raga-lab-output [contenteditable]{pointer-events:none;user-select:none}
#po-raga-lab-output [data-print-copy][contenteditable="plaintext-only"],#po-raga-lab-output [data-print-dish-field][contenteditable="plaintext-only"]{pointer-events:auto;user-select:text;cursor:text;outline:1px dashed #b6a56e;outline-offset:2px;overflow-wrap:anywhere}
#po-raga-lab-output [data-preview-drag-uid]{cursor:grab}
#lab-import-art{border-top:1px solid #bbb;margin-top:12px;padding-top:8px;display:grid;gap:5px}#lab-import-art button{border:1px solid #aaa;background:#fff;color:#111;padding:4px 7px;border-radius:4px}#lab-import-art input{max-width:100%}
@media print{#po-raga-lab-output [data-print-copy]{outline:none!important}}
#po-raga-lab-output .summary-a4-page,#po-raga-lab-output .print-sheet{position:relative}
body:not(.raga-clean-print-preview) #po-raga-lab-output .summary-a4-page::after,body:not(.raga-clean-print-preview) #po-raga-lab-output .print-sheet::after{content:'DRAFT — NOT FOR SERVICE';position:absolute;top:1mm;left:3mm;z-index:999;font:bold 9px sans-serif;color:#a00;pointer-events:none}

#lab-workspace{display:grid;grid-template-columns:minmax(0,1fr);gap:10px;align-items:start}
.lab-menu-guide{width:min(92vw,540px);max-height:88vh;overflow:auto;margin:auto;padding:18px;border:1px solid #c6aa69;border-radius:10px;background:#fffdf7;color:#171717}
.lab-menu-guide::backdrop{background:#142c4380}
.lab-menu-guide h2{font-size:20px;font-weight:650;color:#80652c;margin:0}
.lab-menu-guide h3{font-size:18px;font-weight:600;margin:10px 0}
.lab-menu-guide select,.lab-menu-guide input{display:block;width:100%;padding:9px;box-sizing:border-box;background:#fff;color:#171717;border:1px solid #c6aa69;border-radius:5px;font-size:16px}
.lab-menu-guide progress{display:block;width:100%;accent-color:#a7863e;margin:8px 0}
.lab-menu-guide-actions{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-top:8px}
.lab-menu-guide button,.lab-menu-guide-button{border:1px solid #c6aa69;border-radius:5px;padding:6px 10px;background:#f5eedf;color:#171717}
.lab-menu-guide button:disabled{opacity:.5}
.lab-menu-review-list{max-height:45vh;overflow:auto;margin:8px 0;border-top:1px solid #e6decd}
.lab-menu-review-list article{padding:8px 0;border-bottom:1px solid #e6decd;overflow-wrap:anywhere}
.lab-menu-review-list p{font-size:13px;line-height:1.35;margin:3px 0}
@media print{.lab-menu-guide,.lab-menu-guide-button{display:none!important}}

#lab-workspace[data-editing="yes"]{grid-template-columns:minmax(0,1fr) minmax(280px,350px)}
#lab-workspace[data-editing="yes"][data-menu-build-only]{grid-template-columns:minmax(0,1fr)}
#lab-workspace[data-menu-build-only] #lab-editor{grid-column:1;grid-row:1}
#lab-workspace[data-menu-build-only] #po-raga-lab-output{grid-column:2;grid-row:1}
@media(max-width:900px){#lab-workspace[data-editing="yes"][data-menu-build-only]{grid-template-columns:minmax(0,1fr)}#lab-workspace[data-menu-build-only] #po-raga-lab-output{grid-column:1;grid-row:2}}
#lab-editor{min-width:0;max-height:calc(100vh - 165px);overflow:auto;border:1px solid #ccc;border-radius:6px;padding:10px;background:#fff;color:#111;position:sticky;top:135px}
#lab-editor [hidden],#lab-editor[hidden]{display:none!important}
#lab-editor .summary-editor-rail{display:block!important;min-width:0;width:auto;max-width:none;height:auto;overflow:visible;position:static}
#lab-editor .summary-editor-rail>section{margin:0 0 8px}
#lab-editor .summary-editor-rail input,#lab-editor .summary-editor-rail select,#lab-editor .summary-editor-rail textarea{box-sizing:border-box;max-width:100%;min-width:0}
#lab-editor #contextual-format-controls{display:block;min-width:0;width:auto;max-width:none}
#lab-editor .lab-draft-note{font-size:12px;padding:6px 0;color:#922}
#lab-edit-toggle{border:1px solid #777;background:#fff;color:#111;padding:5px 9px;border-radius:4px;cursor:pointer}
#lab-edit-toggle:disabled{opacity:.5;cursor:default}
@media(max-width:900px){#lab-workspace[data-editing="yes"]{grid-template-columns:minmax(0,1fr)}#lab-editor{position:static;max-height:none;grid-row:1}}


/* Compact Basic/Pro controls share the existing native design state. */
#lab-editor .lab-mode-bar{display:flex;flex-wrap:wrap;gap:4px;margin:4px 0 10px}
#lab-editor .lab-mode-bar button,#lab-save-draft{border:1px solid #888;border-radius:4px;background:#fff;color:#111;padding:5px 8px;cursor:pointer;font-size:12px}
#lab-editor .lab-mode-bar button[aria-pressed="true"]{background:#222;color:#fff}
#lab-editor .lab-dish-builder,#lab-dish-builder{border:1px solid #ccc;padding:8px;margin-bottom:8px;display:grid;gap:5px}#lab-dish-builder[hidden]{display:none!important}#lab-dish-builder h3,#lab-dish-builder p{margin:0;font-size:12px}#lab-dish-builder select,#lab-dish-builder input{min-width:0;max-width:100%;width:100%}#lab-dish-builder button{padding:4px 8px;font-size:12px}.lab-quick-field{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:5px 0;border-bottom:1px solid #ddd;font-size:13px}
#lab-editor .lab-quick-field input[type=number]{width:66px;border:1px solid #aaa;border-radius:4px;padding:3px}
#lab-editor .lab-quick-field input[type=color]{width:62px;height:26px;border:1px solid #aaa;padding:1px}
#lab-editor .lab-quick-field select{max-width:110px;margin:0}
#lab-save-draft:disabled{opacity:.5;cursor:default}

/* Compact linked-menu batch: readable full-width selectors; no theme fills. */
#lab-editor #lab-dish-builder .lab-quick-field,#lab-meal-structure .lab-quick-field,#lab-print-plan .lab-quick-field{display:grid;grid-template-columns:minmax(100px,1fr) minmax(0,2fr);gap:6px;align-items:center}
#lab-editor #lab-dish-builder select,#lab-editor #lab-dish-builder input,#lab-meal-structure input,#lab-meal-structure select,#lab-print-plan select{width:100%;max-width:none;min-width:0;margin:0;padding:4px;border:1px solid #999;border-radius:3px;box-sizing:border-box;font-size:13px}
#lab-editor #lab-dish-builder button,#lab-meal-structure button,#lab-print-plan button{border:1px solid #888;border-radius:4px;background:#fff;color:#111;padding:5px 8px;font-size:12px;cursor:pointer}
#lab-meal-structure,#lab-print-plan{padding:8px;margin:5px 0;border:1px solid #ccc;border-radius:4px;font-size:13px}#lab-meal-structure summary,#lab-print-plan summary{cursor:pointer;font-weight:600;margin:3px 0 6px}
#lab-editor .lab-action-row{display:flex;flex-wrap:wrap;gap:5px;margin:5px 0}#lab-editor .lab-format-option{display:flex;gap:6px;align-items:center;padding:4px 0}#lab-editor .lab-format-option span{flex:1}#lab-editor .lab-format-option input[type=number]{width:48px;border:1px solid #aaa;border-radius:3px;padding:2px}
#lab-workspace[data-editing="yes"]{grid-template-columns:minmax(0,1fr) minmax(340px,440px)}@media(max-width:1050px){#lab-workspace[data-editing="yes"]{grid-template-columns:minmax(0,1fr)}#lab-editor{position:static;max-height:none;grid-row:1}}

/* Live summary left / quick builder right. Only the working preview loses its logo. */
#po-raga-lab{padding:5px!important;font:13px system-ui,sans-serif!important}
#po-raga-lab>header{padding:4px 0!important;display:flex;flex-wrap:wrap;align-items:center;gap:4px 8px;position:sticky;top:0}
#po-raga-lab>header h1{font-size:15px!important;margin:0!important}
#po-raga-lab>header p{font-size:11px!important;margin:0!important}#lab-save-status,#lab-status{flex-basis:100%}
#po-raga-lab .lab-format-actions{display:flex;flex-wrap:wrap;align-items:center;gap:4px;padding:5px 0}
#po-raga-lab .lab-format-actions[hidden]{display:none}
#po-raga-lab .lab-format-actions button{padding:4px 7px;font-size:11px;background:#fff;color:#111;border:1px solid #aaa;border-radius:3px}
#po-raga-lab .lab-format-actions button[aria-pressed="true"]{border:2px solid #222;font-weight:700}
#po-raga-lab .lab-toolbar{gap:4px!important}#po-raga-lab .lab-toolbar select{margin:0!important;font-size:12px;padding:3px}
#po-raga-lab-output{padding:6px!important;background:#f5f5f5!important;min-height:0!important;min-width:0;max-height:calc(100vh - 90px);overflow:auto!important}
#lab-workspace[data-editing=yes]{grid-template-columns:minmax(0,58fr) minmax(0,42fr)!important;gap:6px}
#lab-editor{padding:6px!important;position:sticky!important;top:84px!important;max-height:calc(100vh - 90px)!important}
#lab-editor-heading{font-size:14px;margin:0}#lab-editor .lab-draft-note{font-size:11px;padding:3px 0}
#po-raga-lab-output .summary-a4-page{padding:6mm 8mm 7mm!important;box-shadow:0 1px 6px #0002!important}
#po-raga-lab-output .summary-top-two-lines{position:static!important;z-index:auto!important;padding:0 0 1mm!important;gap:.3mm 3mm!important}
#po-raga-lab-output .summary-heading{margin:1mm 0!important;padding-bottom:1mm!important}#po-raga-lab-output .summary-heading>div{display:none!important}
#lab-dish-builder{padding:5px!important;gap:4px!important;border:0!important}
#lab-dish-builder .lab-quick-field{display:grid!important;grid-template-columns:1fr 2fr!important;padding:2px 0!important}
#lab-work-tabs{display:flex;gap:3px;flex-wrap:wrap;align-items:center}#lab-work-tabs[hidden]{display:none!important}#lab-work-tabs button{background:#fff;color:#111;border:1px solid #aaa;border-radius:4px;padding:4px 6px;font-size:12px}#lab-work-tabs button[aria-pressed=true]{background:#222;color:white}
#lab-dish-builder .lab-chip-row{display:flex;flex-wrap:wrap;gap:3px;margin:2px 0}
#lab-dish-builder .lab-chip-row button[aria-pressed=true]{background:#222!important;color:#fff!important}
#lab-dish-builder .lab-search-results{max-height:260px;overflow:auto;border:1px solid #ccc;border-radius:3px}
#lab-dish-builder .lab-search-item{display:flex;align-items:center;gap:6px;padding:4px 6px;border-bottom:1px solid #ddd}
#lab-dish-builder .lab-search-item>div{flex:1;min-width:0;overflow-wrap:anywhere}#lab-dish-builder .lab-search-item small{display:block;font-size:11px;color:#444}
#lab-dish-builder .lab-search-item button{flex-shrink:0}#lab-dish-builder .lab-search-item button:disabled{opacity:.65}
#lab-dish-builder [hidden]{display:none!important}#lab-dish-builder h3{font-size:14px!important}
#lab-workspace[data-menu-build-only]{display:block!important;min-width:0!important}
#lab-workspace[data-menu-build-only] #po-raga-lab-output{display:none!important}
#lab-workspace[data-menu-build-only] #lab-editor{position:static!important;width:100%!important;max-width:none!important;max-height:none!important;box-sizing:border-box!important;overflow:visible!important}
#lab-workspace[data-menu-build-only] #lab-editor-heading,#lab-workspace[data-menu-build-only] .lab-draft-note{display:none}
#lab-dish-builder .lab-menu-columns{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:10px;align-items:start}
#lab-dish-builder .lab-menu-pane{min-width:0;border:1px solid #a69ab8;border-radius:6px;padding:8px;display:grid;gap:6px;background:#fff;color:#251b35}
#lab-dish-builder .lab-menu-pane .lab-quick-field{display:block!important;border:0;padding:0!important}
#lab-dish-builder .lab-menu-pane .lab-quick-field span{display:block;margin-bottom:3px}
#lab-dish-builder .lab-menu-pane :is(input,select){background:#fff;color:#251b35;border:1px solid #9888ac}
#lab-dish-builder .lab-search-results,#lab-dish-builder .lab-selected-course{height:clamp(240px,48vh,520px);max-height:none;overflow:auto;border:1px solid #d4c8e2;border-radius:4px}
#lab-dish-builder .lab-category-heading{position:sticky;top:0;margin:0;padding:5px 8px;font-size:12px;background:#e8def5;color:#38215a;z-index:1}
#lab-dish-builder .lab-search-item button{min-width:24px;padding:3px 5px}
#lab-dish-builder .lab-chip-row button[aria-pressed=true]{background:#523181!important;color:#fff!important}
#lab-dish-builder .lab-course-service{display:flex;align-items:center;gap:6px}
#lab-dish-builder .lab-course-service label{flex:1}
#lab-dish-builder .lab-meal-required-button{justify-self:start}
#lab-dish-builder #lab-bulk-menu input[type=checkbox]{width:auto!important;max-width:none}
#lab-bulk-menu label{display:flex;align-items:center;gap:6px}
@media(max-width:680px){#lab-dish-builder .lab-menu-columns{grid-template-columns:minmax(0,1fr)}}

#lab-native-details{border:1px solid #ccc;padding:5px;border-radius:4px;margin-top:5px}#lab-native-details>summary{cursor:pointer;font-weight:600}
/* Live Event Sheet menu cards reuse the kitchen summary row typography. */
#lab-compact-menu{color:#222;background:#fff;min-width:0}
#lab-compact-menu[hidden],#lab-advanced-menu[hidden]{display:none!important}
.lab-card-pages{display:grid;gap:9px}
.lab-card-page{max-width:190mm;width:100%;margin:auto;border:1px solid #c4b59e;border-radius:3px;background:#fff;padding:5mm;box-sizing:border-box}
.lab-card-page-header{display:flex;align-items:center;flex-wrap:wrap;gap:5px;margin:0 0 6px;padding-bottom:5px;border-bottom:1px solid #c4b59e;font-size:12px;color:#624a2b}
.lab-card-page-header>strong{flex:1 1 180px}
.lab-card-page-header>span{font-size:10px;color:#555}
.lab-card-session-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;align-items:start}
#lab-compact-menu .lab-card-session{min-width:0;overflow:visible!important;break-inside:avoid}
#lab-compact-menu .lab-card-session-head{display:flex;align-items:center;flex-wrap:wrap;gap:3px;padding:4px;color:#5d482d;font-size:11px}
.lab-card-session-head>strong{flex:1 1 70px}
#lab-compact-menu :is(input,select,textarea){box-sizing:border-box;min-width:0;max-width:100%;background:#fff;color:#171717;border:1px solid #c5bba8;border-radius:3px;font-size:11px;padding:2px 3px;margin:0;min-height:22px}
#lab-compact-menu input[type=time]{max-width:90px}
#lab-compact-menu .lab-card-session-head select{flex:1 1 110px}
#lab-compact-menu .lab-card-course-head{display:flex;align-items:center;flex-wrap:wrap;gap:3px;padding:3px 4px;background:#f7f4ee;color:#513c22;font-size:11px}
.lab-card-course-head>strong{flex:1 1 65px}
#lab-compact-menu .lab-card-course-head select{max-width:105px}
.lab-card-course{border-bottom:1px solid #e5ded3}
.lab-card-course>small{display:block;padding:3px 5px;font-size:10px;color:#666}
.lab-card-station-head{display:flex;align-items:center;justify-content:space-between;padding:3px 4px;background:#eee8de;font-size:11px}
#lab-compact-menu .lab-card-icon,#lab-compact-menu :is(.lab-card-picker,.lab-card-help,.lab-card-dish-edit)>summary{display:inline-flex;align-items:center;justify-content:center;width:23px;height:23px;min-height:23px;min-width:23px;padding:0;border:1px solid #c3b7a6;border-radius:3px;background:#fff;color:#513c22;font-size:14px;line-height:1;cursor:pointer;list-style:none}
#lab-compact-menu .lab-card-icon:disabled{opacity:.45;cursor:default}
#lab-compact-menu details>summary::-webkit-details-marker{display:none}
#lab-compact-menu .lab-card-dish{display:grid;grid-template-columns:auto minmax(0,1fr) auto;align-items:start;gap:3px;padding:3px 4px;font-size:11px;line-height:1.25;overflow:visible}
#lab-compact-menu .lab-card-dish .summary-item-text{min-width:0;overflow-wrap:anywhere}
.lab-card-dish-actions{display:flex;align-items:center;gap:2px}
#lab-compact-menu :is(.lab-card-picker,.lab-card-help,.lab-card-dish-edit){position:relative;margin:0}
#lab-compact-menu :is(.lab-card-picker-panel,.lab-card-dish-fields,.lab-card-help>p){position:absolute;right:0;top:calc(100% + 4px);z-index:60;background:#fff;color:#111;border:1px solid #c4b59e;padding:7px;box-shadow:0 3px 8px #0002;border-radius:4px;width:min(280px,68vw);box-sizing:border-box}
#lab-compact-menu :is(.lab-card-picker-panel,.lab-card-dish-fields){display:grid;grid-template-columns:minmax(0,1fr) auto;gap:4px}
#lab-compact-menu .lab-card-picker-panel input[type=search],#lab-compact-menu .lab-card-dish-fields>*:not(button){grid-column:1/-1;width:100%}
#lab-compact-menu .lab-card-picker-panel small{grid-column:1/-1;color:#555}
#lab-compact-menu .lab-card-dish-fields .raga-tick-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:2px}
#lab-compact-menu .lab-card-dish-fields label{display:flex;align-items:center;gap:3px;font-size:11px}
#lab-compact-menu .lab-card-dish-fields input[type=checkbox]{width:auto;min-height:0}
#lab-compact-menu .lab-card-declarations{display:grid;padding:4px;font-size:10px;gap:2px;background:#faf8f4;overflow-wrap:anywhere}
.lab-card-declarations span:nth-child(2){color:#9b1c1c}.lab-card-declarations span:nth-child(3){color:#805500}
.lab-card-warning{font-size:11px;color:#74461b;margin:6px 0}
#lab-advanced-menu{margin:6px 0;border:1px solid #ddd;border-radius:4px;padding:5px}
#lab-advanced-menu>summary{font-size:11px;cursor:pointer}
@media(max-width:620px){.lab-card-session-grid{grid-template-columns:minmax(0,1fr)}.lab-card-page{padding:3mm}}
@media print{#lab-compact-menu,#lab-advanced-menu{display:none!important}}
/* Live editor only. A4 print renderer retains its independent typography. */
@media screen{
html[data-live-menu-editor] {--menu-bg:#f4f1fa;--menu-surface:#fff;--menu-soft:#e9dff7;--menu-text:#252139;--menu-muted:#51465f;--menu-border:#baaaca;--menu-action:#5b348e;--menu-action-text:#fff;--menu-input:#fff;--menu-input-text:#172033;--menu-input-border:#a894c7;--menu-header:#432364}
html[data-live-menu-editor] body{background:var(--menu-bg)!important;overflow-x:hidden!important}
html[data-live-menu-editor] #po-raga-lab{width:100%;max-width:100%;min-width:0;padding:5px!important;box-sizing:border-box;background:var(--menu-bg);color:var(--menu-text)}
html[data-live-menu-editor] #po-raga-lab>header{display:flex;align-items:center;flex-wrap:wrap;gap:5px 10px;padding:7px 10px;background:var(--menu-surface);color:var(--menu-text);border-bottom:1px solid var(--menu-border);border-radius:6px}
html[data-live-menu-editor] #po-raga-lab>header h1{font-size:17px;margin:0;color:var(--menu-text);flex:1}
html[data-live-menu-editor] #po-raga-lab>header [hidden]{display:none!important}
html[data-live-menu-editor] #lab-save-draft{background:var(--menu-action)!important;color:var(--menu-action-text)!important;border:1px solid var(--menu-border);padding:5px 10px;border-radius:5px;font-size:12px}
html[data-live-menu-editor] #lab-save-status,html[data-live-menu-editor] #lab-status{font-size:11px;color:var(--menu-muted);flex-basis:100%;margin:0!important}
html[data-live-menu-editor] #lab-status:empty{display:none}
html[data-live-menu-editor] #lab-editor{background:transparent!important;border:0!important;padding:0!important;min-width:0}
html[data-live-menu-editor] #lab-compact-menu{background:transparent;color:var(--menu-text)}
html[data-live-menu-editor] .lab-card-page{width:100%;max-width:none!important;border:0;margin:0;padding:0!important;background:transparent}
html[data-live-menu-editor] .lab-card-session-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
html[data-live-menu-editor] .lab-card-session-grid.lab-single-meal{grid-template-columns:minmax(0,1fr)}
html[data-live-menu-editor] .lab-card-meal-tabs{display:flex;flex-wrap:wrap;align-items:center;gap:4px;margin:6px 0}
html[data-live-menu-editor] .lab-card-meal-tabs>button{background:var(--menu-surface);color:var(--menu-text);border:1px solid var(--menu-border);border-radius:5px;font-size:12px;padding:5px 8px}
html[data-live-menu-editor] .lab-card-meal-tabs>button[aria-pressed=true]{background:var(--menu-action);color:var(--menu-action-text)}
html[data-live-menu-editor] .lab-compact-bulk{display:flex;flex-wrap:wrap;align-items:center;gap:5px;padding:5px;border:1px solid var(--menu-border);background:var(--menu-surface);margin-bottom:6px;font-size:12px}
html[data-live-menu-editor] .lab-compact-bulk :is(select,input){max-width:180px}
.lab-card-order{display:flex;gap:4px;align-items:center}
#lab-compact-menu .lab-card-picker-panel>div,#lab-compact-menu .lab-card-picker-panel>select,#lab-compact-menu .lab-card-picker-panel>input{grid-column:1/-1;width:100%}
#lab-compact-menu .lab-card-dish-actions input[type=checkbox]{width:14px;height:14px;min-height:0;margin:0}

html[data-live-menu-editor] #lab-compact-menu .lab-card-session{border:1px solid var(--menu-border);border-radius:7px;background:var(--menu-surface);color:var(--menu-text);box-shadow:0 2px 5px #0001;min-width:0}
html[data-live-menu-editor] #lab-compact-menu .lab-card-session-head{background:var(--menu-action);color:var(--menu-action-text);border:0;border-radius:6px 6px 0 0;padding:6px;gap:4px}
html[data-live-menu-editor] .lab-card-session-head>strong{font-size:15px;font-weight:750;min-width:65px}
html[data-live-menu-editor] .lab-meal-dish-count{font-size:10px;color:inherit}
html[data-live-menu-editor] #lab-compact-menu .lab-card-course-head,html[data-live-menu-editor] .lab-card-station-head{background:var(--menu-soft);color:var(--menu-text);padding:5px;gap:4px;font-size:12px;border-color:var(--menu-border)}
/* Borderless inline fields keep the native select affordance and keyboard focus. */
html[data-live-menu-editor] #lab-compact-menu :is(input:not([type=checkbox]):not([type=radio]),select,textarea){background:transparent!important;color:var(--menu-text)!important;border:0!important;border-radius:3px;box-shadow:none!important;font-size:12px;min-height:26px;max-width:100%;box-sizing:border-box;transform:none!important;zoom:1!important;padding:3px 5px}
html[data-live-menu-editor] #lab-compact-menu .lab-card-session-head :is(input,select){color:var(--menu-action-text)!important;color-scheme:light}
html[data-live-menu-editor] #lab-compact-menu .lab-card-session-head select option{background:var(--menu-input);color:var(--menu-input-text)}
html[data-live-menu-editor] #lab-compact-menu .lab-card-session-head input[type=time]::-webkit-calendar-picker-indicator{opacity:.85}
html[data-live-menu-editor] #lab-compact-menu :is(input:not([type=checkbox]):not([type=radio]),select,textarea):hover{background:color-mix(in srgb,currentColor 7%,transparent)!important}
html[data-live-menu-editor] #lab-compact-menu :is(input:not([type=checkbox]):not([type=radio]),select,textarea):focus{outline:2px solid var(--menu-action)!important;outline-offset:-2px;background:var(--menu-input)!important;color:var(--menu-input-text)!important}
html[data-live-menu-editor] #lab-compact-menu .lab-card-session-head :is(input,select):focus{outline-color:var(--menu-action-text)!important}
html[data-live-menu-editor] #lab-compact-menu :is(.lab-card-picker-panel,.lab-card-dish-fields) :is(input:not([type=checkbox]):not([type=radio]),select,textarea){background:var(--menu-soft)!important}
html[data-live-menu-editor] #lab-compact-menu :is(input,textarea)::placeholder{color:var(--menu-muted);opacity:1}
html[data-live-menu-editor] #lab-compact-menu .lab-card-course-head select{max-width:130px}
html[data-live-menu-editor] #lab-compact-menu .lab-card-dish{font-size:12px;padding:5px;line-height:1.4;grid-template-columns:auto minmax(0,1fr) auto;border-color:var(--menu-border)}
html[data-live-menu-editor] #lab-compact-menu .summary-item-name{font-size:13px!important;font-weight:700!important;color:var(--menu-text)!important;display:inline}
html[data-live-menu-editor] #lab-compact-menu :is(.summary-item-allergens,.summary-item-may,.summary-item-none){font-size:11px!important;font-weight:500!important;line-height:1.4}
html[data-live-menu-editor] #lab-compact-menu .summary-item-allergens{color:#b52626}
html[data-live-menu-editor] #lab-compact-menu .summary-item-may{color:#94600e}
html[data-live-menu-editor] #lab-compact-menu .summary-item-none{color:var(--menu-muted)}
html[data-live-menu-editor] #lab-compact-menu .lab-card-declarations{background:var(--menu-soft);font-size:11px;padding:5px;border-radius:0 0 6px 6px}
html[data-live-menu-editor] #lab-compact-menu .lab-card-declarations strong{font-size:12px;color:var(--menu-text)}
html[data-live-menu-editor] #lab-compact-menu .lab-card-warning{font-size:11px;color:var(--menu-text)}
html[data-live-menu-editor] #lab-compact-menu :is(.lab-card-icon,.lab-card-picker>summary,.lab-card-help>summary,.lab-card-dish-edit>summary){background:transparent;color:var(--menu-text);border:0!important;box-shadow:none;border-radius:4px;min-height:25px;min-width:25px}
html[data-live-menu-editor] #lab-compact-menu :is(.lab-card-icon,.lab-card-picker>summary,.lab-card-help>summary,.lab-card-dish-edit>summary):hover{background:var(--menu-soft)}
html[data-live-menu-editor] #lab-compact-menu :is(.lab-card-icon,.lab-card-picker>summary,.lab-card-help>summary,.lab-card-dish-edit>summary):focus-visible{outline:2px solid var(--menu-action);outline-offset:-2px}
html[data-live-menu-editor] #lab-compact-menu :is(.lab-card-picker-panel,.lab-card-dish-fields,.lab-card-help>p){background:var(--menu-surface);color:var(--menu-text);border-color:var(--menu-border);width:min(310px,calc(100vw - 24px))}
html[data-live-menu-editor] #lab-advanced-menu{background:var(--menu-surface);color:var(--menu-text);border-color:var(--menu-border)}
html[data-live-menu-editor] #lab-compact-menu .lab-card-picker-panel{display:grid;grid-template-columns:minmax(0,1fr);gap:5px;max-width:calc(100vw - 16px)}
html[data-live-menu-editor] #lab-compact-menu .lab-card-picker-panel [hidden]{display:none!important}
html[data-live-menu-editor] .lab-dish-picker-tabs{display:flex;gap:3px}
html[data-live-menu-editor] .lab-dish-picker-tabs button{flex:1;min-width:0;font-size:11px;padding:5px;border:0;background:var(--menu-soft);color:var(--menu-text);border-radius:4px}
html[data-live-menu-editor] .lab-dish-picker-tabs button[aria-pressed=true]{background:var(--menu-action);color:var(--menu-action-text)}
html[data-live-menu-editor] #lab-compact-menu .lab-card-picker-panel input[type=search]{width:100%;margin:4px 0}
html[data-live-menu-editor] .lab-instant-dish-results{max-height:min(250px,36vh);overflow:auto;overscroll-behavior:contain;display:flex;flex-direction:column;gap:0}
html[data-live-menu-editor] #lab-compact-menu .lab-instant-dish-option{display:block;flex:none;width:100%;text-align:left;padding:5px 6px;border:0;border-bottom:1px solid var(--menu-border);background:transparent;color:var(--menu-text);white-space:normal;overflow-wrap:anywhere;font-size:12px;border-radius:0}
html[data-live-menu-editor] .lab-instant-dish-option strong{display:block;font-size:12px}
html[data-live-menu-editor] #lab-compact-menu .lab-instant-dish-option small{display:block;font-size:10px;color:var(--menu-muted)}
html[data-live-menu-editor] #lab-compact-menu .lab-instant-dish-option:is(:hover,[aria-selected=true]){background:var(--menu-soft)}
html[data-live-menu-editor] .lab-manual-dish-form{display:grid;gap:5px;min-width:0}
html[data-live-menu-editor] .lab-manual-dish-form> :is(input,select,textarea){width:100%;min-width:0}
html[data-live-menu-editor] .lab-manual-declarations .raga-tick-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:2px}
html[data-live-menu-editor] .lab-manual-dish-form label{display:flex;gap:3px;align-items:center;font-size:11px}
html[data-live-menu-editor] .lab-manual-dish-form input[type=checkbox]{width:auto;min-height:0;flex:none}
html[data-live-menu-editor] .lab-manual-dish-form>button{background:var(--menu-action);color:var(--menu-action-text);border:0;border-radius:4px;padding:6px}
html[data-live-menu-editor] .lab-manual-dish-marker{grid-column:2;font-size:10px;color:var(--menu-muted)}
html[data-live-menu-editor] .lab-card-dish-actions{grid-column:3;grid-row:1}
html[data-live-menu-editor] #lab-compact-menu .lab-manual-error{color:#b52626}
@media(max-width:760px){html[data-live-menu-editor] .lab-card-session-grid{grid-template-columns:minmax(0,1fr)}}
}


#lab-live-totals{background:#fff;border:1px solid #bbb;padding:6px;width:100%;box-sizing:border-box;font-size:12px;margin-top:6px}#lab-live-totals h3{font-size:13px;margin:0 0 4px}#lab-live-totals p{margin:3px 0!important}
@media(max-width:800px){#lab-workspace[data-editing=yes]{grid-template-columns:minmax(0,1fr)!important}#lab-editor{position:static!important;max-height:none!important;grid-row:1}#po-raga-lab-output{max-height:none!important}}

@media print{body>*{display:none!important}body::before{content:'DRAFT PREVIEW ONLY — PRINTING NOT APPROVED';display:block!important;color:#111!important;font:20pt sans-serif}}
/* Table Menu Cards are guest-facing: internal meal identifiers must not print.
   Keep other service formats, visible menu headings and proof watermarks intact. */
@media print{
 .paper-half-a4 .raga-tag-sheet-session{display:none!important}
}
/* Only an isolated staging proof action may expose the original sheets. */
body.lab-staging-proof-print #raga-single-print-root{display:block!important;position:fixed;left:-10000px;top:0;width:210mm;visibility:visible!important;background:white;pointer-events:none}
.lab-proof-stamp{position:absolute!important;top:1mm!important;left:1mm!important;right:1mm!important;z-index:99999!important;font:700 7pt/1 Arial,sans-serif!important;color:#a00000!important;text-align:center!important;pointer-events:none!important;background:#fff!important;white-space:normal!important}
#po-raga-lab #lab-print-selected{background:#654294!important;border:1px solid #46246f!important;color:white!important;border-radius:5px;padding:7px 12px!important;font-weight:700;cursor:pointer}
#po-raga-lab #lab-print-selected:disabled{opacity:.55;cursor:not-allowed}
@media print{
 html body.lab-staging-proof-print > #po-raga-lab,html body.lab-staging-proof-print > :not(#raga-single-print-root){display:none!important}
 html body.lab-staging-proof-print{height:auto!important;min-height:0!important;overflow:visible!important;margin:0!important;padding:0!important}
 body.lab-staging-proof-print::before{content:none!important;display:none!important}
 body.lab-staging-proof-print #raga-single-print-root{display:block!important;position:static!important;left:auto!important;top:auto!important;width:210mm!important;visibility:visible!important;margin:0!important;padding:0!important}
 body.lab-staging-proof-print #raga-single-print-root>.print-sheet{box-shadow:none!important;margin:0!important;break-inside:avoid!important;page-break-inside:avoid!important}
 body.lab-staging-proof-print #raga-single-print-root>.print-sheet+.print-sheet{break-before:page!important;page-break-before:always!important}
}


/* Full-window Menu Studio: fixed viewport, independent scroll rails, native canvas. */
@media screen{
#po-raga-lab:has(#lab-workspace[data-studio-view]:not([data-studio-view=""])){height:100dvh!important;min-height:0!important;display:flex!important;flex-direction:column;overflow:hidden!important;padding:0!important}
#po-raga-lab:has(#lab-workspace[data-studio-view]:not([data-studio-view=""]))>header{position:static!important;flex:none;padding:6px 10px!important;max-height:32dvh;overflow:auto}
#lab-canvas-tools:not([hidden]){display:flex;flex:none;flex-wrap:wrap;align-items:center;gap:5px;background:white;border-bottom:1px solid #ccc;padding:4px 10px;font-size:12px}#lab-canvas-tools strong{margin-right:auto}#lab-canvas-tools button{border:1px solid #aaa;border-radius:4px;padding:3px 8px;background:#fff;color:#111;white-space:nowrap}#lab-canvas-tools[hidden],#lab-original-theme-gallery[hidden]{display:none!important}
#lab-workspace[data-studio-view]:not([data-studio-view=""]){flex:1;min-height:0;height:auto!important;align-items:stretch!important;overflow:hidden;gap:0!important}
#lab-workspace[data-studio-view="style"]{grid-template-columns:minmax(0,20fr) minmax(0,65fr) minmax(0,15fr)!important;grid-template-areas:"editor canvas gallery"}
#lab-workspace[data-studio-view="print"]{grid-template-columns:minmax(0,78fr) minmax(245px,22fr)!important;grid-template-areas:"canvas editor"}
#lab-workspace[data-studio-view="review"]{grid-template-columns:minmax(0,1fr)!important;grid-template-areas:"canvas"}
#lab-workspace[data-studio-view]:not([data-studio-view=""]) #po-raga-lab-output{grid-area:canvas;align-items:center!important;justify-content:flex-start;max-height:none!important;height:auto!important;min-height:0;overflow:auto!important;background:#f1f1f1!important;padding:12px!important}
#lab-workspace[data-studio-view]:not([data-studio-view=""]) #lab-editor{grid-area:editor;position:static!important;max-height:none!important;min-height:0;overflow:auto!important;border-radius:0!important;padding:8px!important;background:white!important}
#lab-original-theme-gallery{grid-area:gallery;min-width:0;overflow:auto;min-height:0;background:white;border-left:1px solid #ccc;padding:8px;font-size:12px}
#lab-original-theme-gallery h2{font-size:14px;font-weight:700;margin:0 0 4px}.lab-theme-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}.lab-theme-choice{min-width:0;text-align:left;border:1px solid #ccc;border-radius:5px;padding:4px;background:white;color:#111;display:grid;gap:3px;font-size:11px}.lab-theme-choice[aria-pressed=true]{outline:2px solid #333}.lab-theme-choice strong{overflow-wrap:anywhere}.lab-theme-choice small{color:#555}.lab-theme-sample{display:grid;place-items:center;background:white;border-width:2px;height:40px;font:700 12px Georgia,serif}
#lab-workspace[data-studio-view]:not([data-studio-view=""])[data-expanded=yes]{grid-template-columns:minmax(0,1fr)!important;grid-template-areas:"canvas"}#lab-workspace[data-expanded=yes] #lab-editor,#lab-workspace[data-expanded=yes] #lab-original-theme-gallery{display:none!important}
@media(max-width:850px){#lab-workspace[data-studio-view="style"]{grid-template-columns:minmax(190px,33fr) minmax(0,67fr)!important;grid-template-areas:"editor canvas"}#lab-workspace[data-studio-view="style"] #lab-original-theme-gallery{display:none!important}#lab-workspace[data-studio-view="style"][data-expanded=yes]{grid-template-columns:minmax(0,1fr)!important;grid-template-areas:"canvas"}#lab-workspace[data-studio-view="print"]{grid-template-columns:minmax(0,65fr) minmax(180px,35fr)!important}}
}

@media screen{
#lab-workspace[data-studio-view="style"] #po-raga-lab-output{justify-content:flex-start;overflow:auto!important;box-sizing:border-box}
#lab-workspace[data-studio-view]:not([data-studio-view=""]) #po-raga-lab-output{scrollbar-gutter:stable;overflow-anchor:none;min-width:0}
#lab-workspace[data-studio-view="style"] #paper-render-target{flex:none;margin:0!important}
#lab-workspace[data-studio-view="style"] #paper-render-target>.print-sheet[data-lab-page-inactive]{display:none!important}
#lab-original-theme-gallery .lab-theme-grid{grid-template-columns:minmax(0,1fr);gap:4px}
#lab-original-theme-gallery .lab-theme-choice{padding:4px;gap:2px;text-align:center}
#lab-original-theme-gallery .lab-theme-sample{height:auto;min-height:24px;border:0!important;line-height:1.25;background:transparent}
#lab-original-theme-gallery .lab-theme-choice strong{font-size:10px}
#lab-original-theme-gallery .lab-theme-choice small{display:none}
#lab-original-theme-gallery input,#lab-original-theme-gallery textarea,#lab-original-theme-gallery button{min-width:0;max-width:100%;box-sizing:border-box;overflow-wrap:anywhere;white-space:normal}
#lab-original-theme-gallery textarea{width:100%}
#lab-workspace[data-studio-view="style"] #lab-editor,#lab-original-theme-gallery{overflow-y:auto!important;overflow-x:hidden!important}
@media(max-width:850px){#lab-workspace[data-studio-view="style"]:not([data-expanded=yes]){grid-template-columns:minmax(0,27fr) minmax(0,50fr) minmax(0,23fr)!important;grid-template-areas:"editor canvas gallery"}#lab-workspace[data-studio-view="style"]:not([data-expanded=yes]) #lab-original-theme-gallery:not([hidden]){display:block!important}}
}

/* Compact personalisation controls, scoped to Print Studio's left rail. */
#lab-style-editor-slot #lab-couple-logo,#lab-style-editor-slot>fieldset.lab-action-row{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;align-items:center;min-width:0;margin:8px 0;padding:8px;border:1px solid #d1d5db;border-radius:5px;background:#fff;color:#111;box-sizing:border-box}
#lab-style-editor-slot #lab-couple-logo[hidden],#lab-style-editor-slot>fieldset.lab-action-row[hidden]{display:none!important}
#lab-couple-logo>h3,#lab-couple-logo>select,#lab-couple-logo>input[type=file],#lab-couple-logo>label,#lab-couple-logo>p,#lab-style-editor-slot>fieldset.lab-action-row>label:has(textarea),#lab-style-editor-slot>fieldset.lab-action-row>label:has(input[type=checkbox]){grid-column:1/-1;min-width:0}
#lab-couple-logo>h3{font-size:13px;font-weight:700;margin:0}
#lab-couple-logo>select,#lab-couple-logo>input[type=file],#lab-style-editor-slot>fieldset.lab-action-row textarea{width:100%;max-width:100%;min-width:0;margin:0;box-sizing:border-box;font-size:12px;border:1px solid #9ca3af;border-radius:4px;padding:5px;background:#fff;color:#111}
#lab-style-editor-slot>fieldset.lab-action-row>label:has(textarea){display:grid;gap:4px;font-size:12px}
#lab-style-editor-slot>fieldset.lab-action-row textarea{resize:vertical;min-height:48px}
#lab-couple-logo>label,#lab-style-editor-slot>fieldset.lab-action-row>label:has(input[type=checkbox]){display:flex;align-items:center;gap:6px;font-size:12px;line-height:1.3}
#lab-couple-logo input[type=checkbox],#lab-style-editor-slot>fieldset.lab-action-row input[type=checkbox]{flex:none;width:15px;height:15px;margin:0}
#lab-couple-logo>button,#lab-style-editor-slot>fieldset.lab-action-row>button{min-width:0;width:100%;padding:5px 6px;border:1px solid #9ca3af;border-radius:4px;background:#fff;color:#111;font-size:11px;line-height:1.3;white-space:normal;overflow-wrap:anywhere;cursor:pointer}
#lab-couple-logo>p:empty{display:none}#lab-couple-logo>p{margin:0;font-size:11px;overflow-wrap:anywhere}

/* Original Menu Studio: styling rail | paper canvas | gallery, then canvas | print rail. */
#lab-workspace[data-studio-view="style"]:not([data-expanded=yes]){grid-template-columns:minmax(245px,25fr) minmax(0,50fr) minmax(245px,25fr)!important;grid-template-areas:"editor canvas gallery"!important}
#lab-workspace[data-studio-view="print"]:not([data-expanded=yes]){grid-template-columns:minmax(0,1fr) minmax(225px,15fr)!important;grid-template-areas:"canvas editor"!important}
#lab-workspace[data-studio-view="print"]:not([data-expanded=yes]){grid-template-columns:minmax(0,85fr) minmax(225px,15fr)!important}
#lab-workspace[data-studio-view]:not([data-studio-view=""]) #po-raga-lab-output{background:#efe5d2!important}
#lab-workspace[data-studio-view="style"] #lab-editor{background:#edf8fc!important}
#lab-workspace[data-studio-view="print"] #lab-editor{background:#eaf6f1!important}
#lab-original-theme-gallery{background:#f4f0fb!important}
#lab-original-theme-gallery .lab-theme-grid{grid-template-columns:repeat(2,minmax(0,1fr))!important;gap:6px}
#lab-original-theme-gallery .lab-theme-sample{height:40px!important;border-width:1px!important;border-style:solid!important;background:white!important}
#lab-original-theme-gallery .lab-theme-choice small{display:block!important}
#lab-original-theme-gallery .lab-theme-choice{background:#fff!important;text-align:left}
#lab-work-tabs{display:flex;justify-content:center;gap:4px;width:100%;padding:5px;background:#efe2c8;border-radius:6px}
#lab-work-tabs[hidden]{display:none!important}
#lab-work-tabs button[aria-pressed=true]{background:#ac8533!important;color:#fff!important;border-color:#ac8533}
#lab-design-formats,.lab-print-block{border:1px solid #c5cddd;border-radius:7px;padding:6px;margin:6px 0;background:#fff;color:#232c3b}
#lab-design-formats h3,.lab-print-block h4,#lab-print-rail h3{margin:0 0 5px;font-size:12px;font-weight:700}
.lab-format-tiles{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:3px}
.lab-format-tiles button{white-space:normal;min-width:0;overflow-wrap:anywhere;padding:5px 2px;font-size:10px;min-height:46px;border:1px solid #aab3bd;background:#fff;color:#293342;border-radius:5px}
.lab-format-tiles button[aria-pressed=true]{background:#fff4cf;border-color:#b88a24;color:#7a5000}
.lab-individual-format,.lab-batch-row{display:grid;grid-template-columns:minmax(0,1fr) auto auto;align-items:center;gap:3px;padding:4px 0;border-bottom:1px solid #e0e5e9;font-size:11px;line-height:1.3}
.lab-individual-format button,.lab-batch-row input{font-size:10px;padding:3px 4px;border-radius:3px;border:1px solid #c8cdd5;background:white;color:#263345}
.lab-individual-format button:last-child{background:#f5c843;border-color:#d4ad35;color:#47360a}
.lab-individual-format button:disabled{opacity:.45}
.lab-batch-row{grid-template-columns:auto minmax(0,1fr) 45px}
.lab-batch-row input[type=number]{width:45px}
#po-raga-lab .lab-tag-count{display:flex;align-items:center;justify-content:space-between;margin:0 0 6px 18px;font-size:12px}
#po-raga-lab .lab-tag-count select{margin:0;padding:4px;font-size:12px;max-width:60%}
.lab-print-block p{font-size:11px;margin:4px 0}
#lab-workspace[data-studio-view="print"] #paper-render-target>.print-sheet[data-lab-page-inactive]{display:none!important}
@media screen{
#lab-workspace[data-studio-view="style"]:not([data-expanded=yes]){grid-template-columns:clamp(155px,19%,225px) minmax(0,1fr) clamp(130px,17%,195px)!important;grid-template-areas:"editor canvas gallery"!important}
#lab-workspace[data-studio-view]:not([data-studio-view=""]) #po-raga-lab-output{align-items:flex-start!important;padding:8px!important}
#lab-workspace[data-studio-view]:not([data-studio-view=""]) #paper-render-target{flex:none;margin:0 auto!important;max-width:none!important}
#lab-workspace[data-studio-view]:not([data-studio-view=""])[data-expanded=yes]{grid-template-columns:minmax(0,1fr)!important;grid-template-areas:"canvas"!important}
#lab-canvas-tools button[aria-pressed=true]{background:#f4e8c8;border-color:#a78435;font-weight:700}
@media(max-width:1000px){.lab-format-tiles{grid-template-columns:repeat(3,minmax(0,1fr))}}
/* The original styling controls are editable inputs, not a compressed text list.
   Keep the two rails independently scrollable and leave the central canvas flexible. */
#lab-workspace[data-studio-view="style"]:not([data-expanded=yes]){grid-template-columns:clamp(220px,20%,290px) minmax(0,1fr) clamp(165px,17%,230px)!important;grid-template-areas:"editor canvas gallery"!important}
#lab-workspace[data-studio-view="print"]:not([data-expanded=yes]){grid-template-columns:minmax(0,1fr) clamp(225px,20%,320px)!important}
#lab-style-editor-slot .lab-format-tiles{grid-template-columns:repeat(2,minmax(0,1fr));gap:4px}
#lab-style-editor-slot .lab-format-tiles button{font-size:11px;min-height:32px;line-height:1.25;padding:5px;overflow-wrap:normal;text-align:left}
#lab-style-editor-slot .lab-printed-headings,#lab-style-editor-slot .lab-venue-date{display:grid;grid-column:1/-1;gap:6px;min-width:0;max-width:100%;margin:0;padding:6px;box-sizing:border-box}
#lab-style-editor-slot .lab-printed-headings label:not([hidden]),#lab-style-editor-slot .lab-venue-date label:not([hidden]){display:grid;gap:3px;font-size:12px;text-align:left;min-width:0}
#lab-style-editor-slot .lab-printed-headings label[hidden],#lab-style-editor-slot .lab-venue-date[hidden],#lab-style-editor-slot .lab-venue-date label[hidden]{display:none!important}
#lab-style-editor-slot .lab-printed-headings input,#lab-style-editor-slot .lab-venue-date input:not([type=checkbox]),#lab-style-editor-slot .lab-venue-date select{width:100%;max-width:100%;min-width:0;box-sizing:border-box;padding:4px;border:1px solid #9ca3af;background:#fff;color:#172033;border-radius:4px;font-size:12px}
#lab-style-editor-slot .lab-printed-headings button{justify-self:start;font-size:11px}
#lab-style-editor-slot .lab-venue-date:not([open])> :not(summary){display:none}
#lab-style-editor-slot #contextual-format-controls input,#lab-style-editor-slot #contextual-format-controls select,#lab-style-editor-slot #contextual-format-controls textarea{max-width:100%;min-width:0;box-sizing:border-box}
@media(max-width:800px){#lab-workspace[data-studio-view="style"]:not([data-expanded=yes]){grid-template-columns:minmax(185px,32%) minmax(0,1fr)!important;grid-template-areas:"editor canvas"!important}#lab-workspace[data-studio-view="style"]:not([data-expanded=yes]) #lab-original-theme-gallery:not([hidden]){display:none!important}}
@media(max-width:550px){#lab-workspace[data-studio-view="style"]:not([data-expanded=yes]),#lab-workspace[data-studio-view="print"]:not([data-expanded=yes]){grid-template-columns:minmax(0,1fr)!important;grid-template-areas:"editor" "canvas"!important;grid-template-rows:minmax(140px,38%) minmax(0,1fr)}}
}
@media screen{
#po-raga-lab:has(#lab-workspace[data-studio-view="style"])>header{display:flex!important;align-items:center;gap:6px;flex-wrap:wrap;padding:3px 6px!important;max-height:none!important;border-bottom:1px solid #d8cdb5}
#po-raga-lab:has(#lab-workspace[data-studio-view="style"])>header>h1,#po-raga-lab:has(#lab-workspace[data-studio-view="style"])>header>p:not([id]),#po-raga-lab:has(#lab-workspace[data-studio-view="style"])>header>.lab-toolbar{display:none!important}
#po-raga-lab:has(#lab-workspace[data-studio-view="style"])>header>#lab-save-status,#po-raga-lab:has(#lab-workspace[data-studio-view="style"])>header>#lab-status{font-size:11px;line-height:1.2;margin:0!important;min-width:0}
#po-raga-lab:has(#lab-workspace[data-studio-view="style"])>header>#lab-status:empty,#po-raga-lab:has(#lab-workspace[data-studio-view="style"])>header>#lab-save-status:empty{display:none}
#po-raga-lab:has(#lab-workspace[data-studio-view="style"]) #lab-canvas-tools{padding:2px 4px;border:0;flex:1 1 auto}
#po-raga-lab:has(#lab-workspace[data-studio-view="style"]) #lab-canvas-tools strong{font-size:11px;white-space:nowrap}
#lab-workspace[data-studio-view="style"] #po-raga-lab-output{padding:5px!important;align-items:flex-start!important}
#lab-workspace[data-studio-view="style"] #paper-render-target{min-width:0!important;width:max-content!important}
#po-raga-lab-output [data-print-copy="clientWelcomeMessage"][contenteditable="plaintext-only"]{white-space:pre-wrap}
}
</style>`;
const labHtml=`<section id="po-raga-lab"><header><h1>Original Menu Studio · Local renderer preview</h1><p><strong>DRAFT — NOT FOR SERVICE.</strong> Linked draft saving uses the main app login. No client approval or printing. Fonts use local fallbacks.</p><div class="lab-toolbar"><label>Open saved-menu preview file <input id="lab-file" type="file" accept=".json,application/json"></label><label>Preview <select id="lab-format" disabled><option value="summary">Original A4 allergen summary</option><option value="a4">A4 Menu</option><option value="a4-live">Live Station A4</option><option value="half-a4">Table Menu Card</option><option value="a8-grid">A8 Tags</option><option value="foldtags-grid">FoldTags</option><option value="a6-grid">A6 Tags</option><option value="canape-grid">Canapé Labels</option></select></label></div><button id="lab-edit-toggle" type="button" disabled aria-pressed="false">Edit draft</button> <button id="lab-save-draft" type="button" disabled>Save linked draft</button><p id="lab-save-status" role="status"></p><p id="lab-status" role="status">Select the JSON file exported by the authenticated Event Sheet review.</p></header><div id="lab-workspace"><div id="po-raga-lab-output"></div><aside id="lab-editor" hidden aria-label="Original draft editing controls"><h2 id="lab-editor-heading">Original Menu Studio controls</h2><p class="lab-draft-note">Unsaved local edits until Save linked draft. Saves meal sections, dishes, timings, named buffet stations, format assignments, tag copies and supported styling. Image uploads and page-specific settings are not saved yet. Event Sheet, dish master and approval remain unchanged.</p><div id="lab-summary-editor-slot"></div><div id="lab-style-editor-slot" hidden></div></aside></div></section>`;
export function makePreviewHtml(original){
 let s=original.replace(/<script\b[^>]*\bsrc\s*=\s*["']([^"']+)["'][^>]*>\s*<\/script>/gi,(tag,url)=>allowedScripts.includes(url.replace(/^\.\//,''))?tag:'');
 s=s.replace(/<link\b[^>]*\bhref\s*=\s*["'](?:https?:)?\/\/[^"']+["'][^>]*>/gi,'');
 s=once(s,'<body class="ragasaan-locked ','<body class="');
 s=once(s,'function resetZoom() {',"function resetZoom() { if(document.getElementById('paper-render-target')?.closest('#po-raga-lab-output'))return;");
 // Disable original database fetch and event localStorage persistence in this generated QA response only.
 s=once(s,'async function loadGitHubDatabases() {','async function loadGitHubDatabases() { return;');
 s=once(s,'function saveStyle() {','function saveStyle() { return;');
 // Only transform the generated renderer; immutable upstream asset stays intact.
 // Named stations must be visible in the kitchen summary as well as A4 station boards.
 if(s.includes('function summaryBox(session,entryRows)')){
  s=once(s,"const course=courseDisplay(session,row.item.menuCourse||'Other');","const course=row.item.menuCourse==='Live Station'&&Array.isArray(session.liveStations)&&session.liveStations.length?(session.liveStations.find(st=>st.id===(row.item.ragaLiveStationId||session.liveStations[0].id))?.name||'Live Station'):courseDisplay(session,row.item.menuCourse||'Other');");
  s=once(s,"if(key==='menuCourse') item.menuCourse=el.value;","if(key==='menuCourse'){item.menuCourse=el.value;const meal=eventSessions.find(m=>m.id===item.sessionId);if(el.value!=='Live Station')delete item.ragaLiveStationId;else if(meal?.liveStations?.length&&!meal.liveStations.some(st=>st.id===item.ragaLiveStationId))item.ragaLiveStationId=meal.liveStations[0].id;}");
 }
 s=s.replace("if(fmt!=='a4'&&fmt!=='a4-live')return '';","if(!['a4','a4-live','half-a4'].includes(fmt))return '';");
 s=s.replaceAll("(fmt==='a4'||fmt==='a4-live')&&d.aiBorderImage","(['a4','a4-live','half-a4'].includes(fmt))&&d.aiBorderImage");
 s=s.replaceAll("(fmt==='a4'||fmt==='a4-live')&&typeof d.aiBorderImage","(['a4','a4-live','half-a4'].includes(fmt))&&typeof d.aiBorderImage");
 s=s.replace("const small=!!sizes[fmt],size=sizes[fmt]||[210,297]","const small=!!sizes[fmt],size=sizes[fmt]||(fmt==='half-a4'?[210,297]:[210,297])");
 s=s.replace("<h1 contenteditable=\"true\" oninput=\"state.event.title=this.innerText; document.getElementById('cfg-couple').value=this.innerText\"","<h1 contenteditable=\"true\" data-print-copy=\"printEventTitle\" oninput=\"state.event.title=this.innerText; document.getElementById('cfg-couple').value=this.innerText\"");
 s=s.replace("${escText(state.event.title)}</h1>\n          ${wedding()}","${escText(d.printEventTitle??state.event.title)}</h1>\n          ${wedding()}");
 s=s.replace('oninput="state.design.clientCoupleTitle=this.innerText;saveStyle()"','data-print-copy="clientCoupleTitle" oninput="state.design.clientCoupleTitle=this.innerText;saveStyle()"');
 s=s.replace('data-preview-text="tableMenuHeading"','data-preview-text="tableMenuHeading" data-print-copy="tableMenuHeading"');
 s=s.replace(`editable?'contenteditable="true" onblur="state.design.'+(editable==='buffet'?'menuHeading':'liveTitle')`,`editable?'contenteditable="true" data-print-copy="'+(editable==='buffet'?'menuHeading':'liveTitle')+'" onblur="state.design.'+(editable==='buffet'?'menuHeading':'liveTitle')`);
 s=s.replace('title="Edit the printed meal heading" onblur="ragaUpdatePrintedMealName','data-print-copy="mealHeading" data-print-session="${esc(session.id)}" title="Edit the printed meal heading" onblur="ragaUpdatePrintedMealName');
 // The generated Kitchen Summary retains the original A4 template and rows.
 // Group no more than four sessions per page; split overflow before clipping any allergens.
 if(s.includes('function renderSummaryPaper(){')){
  s=once(s,"const cols=[[],[]];let totals=[0,0],sl=0;","const groups=[];let sl=0;");
  s=once(s,"const col=totals[0]<=totals[1]?0:1;cols[col].push({session,rows});\n        totals[col]+=entries.length+2+kitchen.specialRequests.length*3+(kitchen.chefInstructions?2:0);","groups.push({session,rows});");
  s=once(s,"return (ca<0?99:ca)-(cb<0?99:cb)||a.index-b.index;","return (ca<0?99:ca)-(cb<0?99:cb)||(a.item.menuCourse==='Live Station'&&b.item.menuCourse==='Live Station'?(session.liveStations||[]).findIndex(st=>st.id===(a.item.ragaLiveStationId||session.liveStations?.[0]?.id))-(session.liveStations||[]).findIndex(st=>st.id===(b.item.ragaLiveStationId||session.liveStations?.[0]?.id)):0)||a.index-b.index;");
  const start=s.indexOf("      const firstPage=buildPage(cols);"),end=s.indexOf("    function printEventSummary(){",start);
  if(start<0||end<start)throw Error('Original summary pagination marker mismatch');
  s=s.slice(0,start)+`      screen.replaceChildren();print.replaceChildren();
      let allFit=true,minimumScale=1;
      const renderPage=entries=>{
        const columns=[[],[]];entries.forEach((entry,i)=>columns[i%2].push(entry));
        const host=document.createElement('div');host.innerHTML=buildPage(columns);
        const page=host.firstElementChild;screen.append(page);
        const fits=()=>{
          if(!page.clientHeight)return true;
          const cols=[...page.querySelectorAll('.summary-column')],head=page.querySelector('.summary-top-two-lines'),title=page.querySelector('.summary-heading'),footer=page.querySelector('.summary-footer'),pad=getComputedStyle(page);
          const usable=page.clientHeight-parseFloat(pad.paddingTop)-parseFloat(pad.paddingBottom)-head.offsetHeight-title.offsetHeight-footer.offsetHeight-35;
          return Math.max(0,...cols.map(x=>x.scrollHeight))<=usable+2;
        };
        let scale=1;page.style.setProperty('--summary-fit','1');
        while(!fits()&&scale>.84){scale=Math.max(.84,Math.round((scale-.025)*1000)/1000);page.style.setProperty('--summary-fit',String(scale));}
        if(fits()){minimumScale=Math.min(minimumScale,scale);return;}
        page.remove();
        if(entries.length>1){const mid=Math.ceil(entries.length/2);renderPage(entries.slice(0,mid));renderPage(entries.slice(mid));return;}
        const entry=entries[0];
        if(entry?.rows.length>1){
          const mid=Math.ceil(entry.rows.length/2);
          renderPage([{session:{...entry.session,specialRequests:[],chefInstructions:''},rows:entry.rows.slice(0,mid)}]);
          renderPage([{session:entry.session,rows:entry.rows.slice(mid)}]);return;
        }
        const kitchen=entry&&window.RagaMealWorkspace.meal(entry.session);
        if(entry&&kitchen.specialRequests.length>1){
          const mid=Math.ceil(kitchen.specialRequests.length/2);
          renderPage([{session:{...entry.session,specialRequests:kitchen.specialRequests.slice(0,mid),chefInstructions:''},rows:entry.rows}]);
          renderPage([{session:{...entry.session,specialRequests:kitchen.specialRequests.slice(mid)},rows:[]}]);return;
        }
        if(entry&&entry.rows.length&&(kitchen.specialRequests.length||kitchen.chefInstructions)){
          renderPage([{session:{...entry.session,specialRequests:[],chefInstructions:''},rows:entry.rows}]);
          renderPage([{session:entry.session,rows:[]}]);return;
        }
        // An indivisible oversized entry is never silently clipped on print.
        screen.append(page);allFit=false;minimumScale=Math.min(minimumScale,scale);
      };
      if(!groups.length)renderPage([]);
      for(let offset=0;offset<groups.length;offset+=4)renderPage(groups.slice(offset,offset+4));
      for(const page of screen.children)print.append(page.cloneNode(true));
      window.ragasaanSummaryFits=allFit;requestAnimationFrame(fitSummaryScreen);
      const label=document.getElementById('summary-page-count'),count=screen.children.length;
      if(label){label.textContent=allFit?count+' A4 '+(count===1?'page':'pages')+' · 2-column compact fit'+(minimumScale<1?' · text '+Math.round(minimumScale*100)+'%':''):'A summary entry is too large to print legibly. Review the marked page without removing allergen declarations.';label.style.color=allFit?'':'#fca5a5';}
    }
`+s.slice(end);
  s=once(s,"The event summary exceeds one A4 page at the minimum readable font size. Reduce or shorten some dishes before printing so allergens are not cut off.","One summary entry exceeds a full A4 page at the minimum readable size. Review its layout before printing; allergen declarations must not be removed.");
 }
 // Collapse optional print fields before measuring/paginating the actual sheets.
 // Minimal security-test fixtures intentionally omit the print renderer.
 if(s.includes("const bodyHeader =")||s.includes("const makeTableFront=")){
 s=once(s,"const bodyHeader = () => `<div","const bodyHeader = () => !String(d.printEventTitle??state.event.title??'').trim()&&!wedding()?'':`<div");
 s=once(s,"<h1 contenteditable=\"true\" data-print-copy=\"printEventTitle\" oninput=\"state.event.title=this.innerText; document.getElementById('cfg-couple').value=this.innerText\" class=\"font-bold tracking-wide\" style=\"font-family:${titleFamily};color:${d.accentColor};${font(d.titleFontSize)}\">${escText(d.printEventTitle??state.event.title)}</h1>","${String(d.printEventTitle??state.event.title??'').trim()?`<h1 contenteditable=\"true\" data-print-copy=\"printEventTitle\" class=\"font-bold tracking-wide\" style=\"font-family:${titleFamily};color:${d.accentColor};${font(d.titleFontSize)}\">${escText(d.printEventTitle??state.event.title)}</h1>`:''}");
 s=once(s,"session&&session.showPrintHeading!==false?","session&&session.showPrintHeading!==false&&String(session.printHeading??session.name??'').trim()?");
 s=once(s,"d.showMenuHeading!==false?formatHeading(d.menuHeading??'Menu','buffet'):''","d.showMenuHeading!==false&&String(d.menuHeading??'Menu').trim()?formatHeading(d.menuHeading??'Menu','buffet'):''");
 s=once(s,"<div class=\"leading-tight\" style=\"${font(d.allergenFontSize*factor)}\">${allergies(item,idx)}</div>","${allergies(item,idx)?`<div class=\"leading-tight\" style=\"${font(d.allergenFontSize*factor)}\">${allergies(item,idx)}</div>`:''}");
 s=once(s,"<p class=\"menu-body-font\" style=\"${font(d.descFontSize)};margin:5px auto 0\">${escText(state.event.date)}</p>","${d.showEventDate!==false&&String(d.printDate??state.event.date??'').trim()?`<p contenteditable=\"true\" data-print-copy=\"printDate\" data-table-event-date class=\"${d.printDateFont||d.titleFont||'menu-body-font'}\" style=\"color:${d.printDateColor||d.accentColor};${font(d.printDateSize||d.descFontSize)};text-align:${d.printDateAlign||'center'};line-height:1.3;margin:5px auto 0;overflow-wrap:anywhere\">${escText(d.printDate??(/^\\d{4}-\\d{2}-\\d{2}$/.test(state.event.date)?new Date(state.event.date+'T12:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}):state.event.date))}</p>`:''}");
 s=once(s,"<p contenteditable=\"true\" oninput=\"state.event.venue=this.innerText\" style=\"max-width:100%;overflow-wrap:anywhere\">${escText(state.event.venue)}</p>","${d.showEventVenue!==false&&String(d.printVenue??state.event.venue??'').trim()?`<p contenteditable=\"true\" data-print-copy=\"printVenue\" data-table-event-venue class=\"${d.printVenueFont||d.titleFont||'menu-body-font'}\" style=\"color:${d.printVenueColor||d.accentColor};${font(d.printVenueSize||d.descFontSize)};text-align:${d.printVenueAlign||'center'};line-height:1.3;margin:0;width:100%;overflow-wrap:anywhere\">${escText(d.printVenue??state.event.venue)}</p>`:''}");
 s=once(s,"<div style=\"display:flex;justify-content:center;margin:7px 0\">${wedding()}</div>","${wedding()?`<div style=\"display:flex;justify-content:center;margin:7px 0\">${wedding()}</div>`:''}");
 s=once(s,"${escText(d.clientCoupleTitle||state.event.title)}","${escText(d.clientCoupleTitle??state.event.title)}");
 }
 // Preserve the captured original renderer; apply the welcome placement only to the integrated output.
 if(s.includes("const makeTableFront=")){
  s=once(s,"${d.clientWelcomeMessage?`<p class=\"menu-body-font\" style=\"margin:8px auto;color:${d.textColor};${font(d.descFontSize)}\">${escText(d.clientWelcomeMessage)}</p>`:''}","");
  s=once(s,"<div style=\"padding-top:${Math.min(Number(d.halfTitleTop)||0, 10)}px\"><h1","<div style=\"padding-top:${Math.min(Number(d.halfTitleTop)||0, 10)}px\">${d.clientWelcomeMessage?`<p class=\"menu-body-font\" style=\"margin:8px auto;color:${d.textColor};${font(d.descFontSize)}\">${escText(d.clientWelcomeMessage)}</p>`:''}<h1");
 }
 // In the working print workspace inherit the host note unless explicitly overridden.
 s=s.replace("d.clientWelcomeMessage?\x60<p class=", "(d.printWelcomeOverride===true?d.clientWelcomeMessage:(state.event.hostWelcomeNote??d.clientWelcomeMessage))?\x60<p class=");
 s=s.replace("\x24{escText(d.clientWelcomeMessage)}</p>", "\x24{escText(d.printWelcomeOverride===true?d.clientWelcomeMessage:(state.event.hostWelcomeNote??d.clientWelcomeMessage))}</p>");
 // Editable welcome note follows the theme by default; separate overrides remain optional.
 s=s.replace('<p class="menu-body-font" style="margin:8px auto;color:${d.textColor};${font(d.descFontSize)}">','<p contenteditable="true" data-print-copy="clientWelcomeMessage" class="${d.printWelcomeFont||d.titleFont||\'menu-body-font\'}" style="margin:8px auto;color:${d.printWelcomeColor||d.accentColor};${font(d.printWelcomeSize||Math.max(14,Math.round(Number(d.titleFontSize||20)*.72)))};text-align:${d.printWelcomeAlign||\'center\'};white-space:pre-wrap;line-height:1.4;overflow-wrap:anywhere">');
 // A saved presentation heading is distinct from the operational course identity.
 s=s.replace('title="Click to rename this course for the event"','data-print-copy="courseHeading" title="Edit printed course heading only"');
 s=s.replace('${escText(course)}</h3>','${escText(d.printCourseHeadings?.find(x=>x.sessionId===(entries[0]?.item.sessionId||\'\')&&x.course===course)?.label??course)}</h3>');
 // Print labels once per contiguous group without introducing dummy dishes.
 s=s.replace("records.map(({item,idx})=>`<div style=\"margin:0 0 9px\">${itemBlock(item,idx)}</div>`).join('')", "records.map(({item,idx},i)=>`${item.printCategory&&(i===0||records[i-1].item.printCategory!==item.printCategory)?'<h3 class=\"menu-body-font text-center\" style=\"font-weight:bold;margin:8px 0 5px\">'+escText(item.printCategory)+'</h3>':''}<div style=\"margin:0 0 9px\">${itemBlock(item,idx)}</div>`).join('')");
 s=s.replace("const p=page('paper-half-a4','flex flex-col'); p.style.padding=","const p=page('paper-half-a4','flex flex-col'); p.style.padding=");
 s=s.replace("p.style.paddingBottom=frameBottom+'mm';\n          const left=", "if(p.dataset.aiArtPage)p.style.paddingTop='2.2cm';p.style.paddingBottom=frameBottom+'mm';\n          const left=");
 s=once(s,'</head>',labStyle+'</head>');
 s=s.replace("const title=esc(state.event.title||'');const party='';","const title=esc(state.event.title||'');const party=esc(state.event.planningEventNo||'');");
 s=s.replace('<b>PARTY NO:</b> ${party}','<b>EVENT NO:</b> ${party}');
 s=once(s,'</body>',labHtml+'<script type="module" src="/lab-bridge.mjs"></script></body>');
 if(s.includes("function renderContextualControls() {")){
 // Derive the pair before fitting. The same page scale is applied to both.
 s=once(s,'function renderContextualControls() {',`
    function pairMenuSizes(d,source){
      if(!d)return;
      const ratio=1.75;
      const base=source==='dishNameFontSize'?Number(d.dishNameFontSize)/ratio:Number(d.allergenFontSize);
      d.allergenFontSize=Math.min(72/ratio,Math.max(10,base||10));
      d.dishNameFontSize=d.allergenFontSize*ratio;
      for(const [label,key] of [['Dish Name Size','dishNameFontSize'],['Allergen Text Size','allergenFontSize']]){
       const field=document.querySelector('#contextual-format-controls input[aria-label="'+label+'"]');
       if(field&&field!==document.activeElement)field.value=Number(d[key].toFixed(2));
      }
    }
    function renderContextualControls() {
      pairMenuSizes(state.design);`);
 s=once(s,'function renderPreview(targetOverride=null,tagTextSizes=null) {','function renderPreview(targetOverride=null,tagTextSizes=null) { pairMenuSizes(state.design);');
 s=once(s,'state.design.${prop}=Math.max(10,Math.min(${max},Number(this.value)||10));renderPreview()',`state.design.\${prop}=Math.max(10,Math.min(\${max},Number(this.value)||10));pairMenuSizes(state.design,'\${prop}');renderPreview()`);
 s=s.replace('step="1" value="${d[prop]}"','step="any" value="${Number(Number(d[prop]).toFixed(2))}" onchange="this.value=Number(state.design.${prop}.toFixed(2))"');
 s=s.replace('Math.max(10,(Number(d.dishNameFontSize)||10)*0.96)','Math.max(9,d.allergenFontSize*0.84)*1.75');
 s=s.replace('font(d.dishNameFontSize*factor)','font(Math.max(8,d.allergenFontSize*factor)*1.75)');
 }
 return s;
}
export function verifyAssets(base=source){
 const manifest=JSON.parse(readFileSync(resolve(base,'SOURCE_MANIFEST.json'),'utf8'));
 if(Object.keys(manifest.assets||{}).length!==25)throw Error('Unexpected original asset manifest');
 for(const name of ['index.html',...assetNames]){
  const bytes=readFileSync(resolve(base,name));const hash=createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
  if(hash!==manifest.assets[name])throw Error('Original source integrity mismatch: '+name);
 }
}
export function startPreview(){
 verifyAssets();const html=makePreviewHtml(readFileSync(resolve(source,'index.html'),'utf8'));
 const bridge=readFileSync(resolve(root,'scripts/menu-renderer-lab-bridge.mjs'));
 const pkg=readFileSync(resolve(root,'web-migration/live/public/menu-renderer-preview-package.mjs'));
 const direct=readFileSync(resolve(root,'web-migration/live/public/menu-renderer-direct.mjs'));
 const server=http.createServer((req,res)=>{
  const headers={'Cache-Control':'no-store','Content-Security-Policy':csp,'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Frame-Options':'DENY'};
  const send=(code,type,data)=>{res.writeHead(code,{...headers,'Content-Type':type});res.end(req.method==='HEAD'?undefined:data);};
  if(!localPreviewRequest(req))return send(403,'text/plain','Local preview only');
  const url=new URL(req.url,'http://127.0.0.1:'+PORT),name=url.pathname.slice(1);
  if(!name)return send(200,'text/html; charset=utf-8',html);
  if(name==='lab-bridge.mjs')return send(200,'text/javascript; charset=utf-8',bridge);
  if(name==='menu-renderer-preview-package.mjs')return send(200,'text/javascript; charset=utf-8',pkg);
  if(name==='menu-renderer-direct.mjs')return send(200,'text/javascript; charset=utf-8',direct);
  if(name==='menu-staging-origin.mjs')return send(200,'text/javascript; charset=utf-8',readFileSync(resolve(root,'web-migration/live/public/menu-staging-origin.mjs')));
  if(name==='save-notice.mjs')return send(200,'text/javascript; charset=utf-8',readFileSync(resolve(root,'web-migration/live/public/save-notice.mjs')));
  if(name==='menu-saved-draft.mjs')return send(200,'text/javascript; charset=utf-8',readFileSync(resolve(root,'web-migration/live/public/menu-saved-draft.mjs')));
  if(name==='menu-master-defaults.mjs')return send(200,'text/javascript; charset=utf-8',readFileSync(resolve(root,'web-migration/live/public/menu-master-defaults.mjs')));
  if(assetNames.includes(name))return send(200,name.endsWith('.png')?'image/png':name.endsWith('.css')?'text/css; charset=utf-8':'text/javascript; charset=utf-8',readFileSync(resolve(source,name)));
  return send(404,'text/plain; charset=utf-8','Not available in local preview');
 });
 server.listen(PORT,'127.0.0.1',()=>console.log('Original Menu Studio preview: http://127.0.0.1:'+PORT+' (local QA only)'));
 return server;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))startPreview();
