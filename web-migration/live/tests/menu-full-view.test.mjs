import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
test('Read-only print previews may be inline; combined design can be embedded and Event Sheet stays isolated',()=>{const s=read('../public/menu-renderer-direct.mjs');assert.match(s,/const inlinePrint=options\.inlinePrint===true&&!!mount&&save===null&&\(options\.workspaceMode==='print'\|\|options\.printReviewOnly===true\)/);assert.match(s,/const fullscreen=!combined&&!inlinePrint&&\(options\.printStudio===true\|\|!mount\)/);assert.match(s,/d\.createElement\(fullscreen\?'dialog':'div'\)/);assert.match(s,/if\(fullscreen\)dialog\.showModal\(\);if\(mount&&w\.MutationObserver\)/);assert.match(s,/ops-menu-full-view/);assert.match(s,/frame\.setAttribute\('sandbox','allow-scripts'\)/);assert.doesNotMatch(s,/allow-same-origin/);assert.match(s,/if\(fullscreen\)dialog\.close\(\);cleanup\(\)/);});
test('Original presets and full-view controls are connected without legacy security API',()=>{const s=read('../../../scripts/menu-renderer-lab-bridge.mjs');assert.match(s,/const originalThemePresets=\[/);assert.match(s,/draftDesigns\(\{\[fmt\]:patch\}\)/);assert.match(s,/function fitPrintCanvas\(/);assert.match(s,/readOnly\(paper\)/);assert.doesNotMatch(s,/ragasaan-security-api/);});
test('Full-view styles preserve native print proof restrictions',()=>{const s=read('../../../scripts/menu-renderer-preview.mjs');assert.match(s,/grid-template-areas:"editor canvas gallery"/);assert.match(s,/grid-template-areas:"canvas editor"/);assert.match(s,/STAGING PROOF|lab-proof-stamp/);assert.match(s,/DRAFT PREVIEW ONLY/);});

test("Integrated Menu Studio places the design and print controls to the left without changing original source or proof restrictions",()=>{
 const s=read('../../../scripts/menu-local-build.mjs');
 assert.match(s,/raga-integrated-workspace-layout/);
 assert.match(s,/data-studio-view="print"[^\n]+grid-template-areas:"editor canvas"/);
 assert.match(s,/data-studio-view="style"[^\n]+grid-template-areas:"editor canvas gallery"/);
 assert.match(s,/max-width:640px/);
 assert.match(s,/integratedWorkspaceStyle\+'<\/head>'/);
});
