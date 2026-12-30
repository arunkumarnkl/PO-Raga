import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {makePreviewHtml,localPreviewRequest} from '../../../scripts/menu-renderer-preview.mjs';
const raw='<html><head></head><body class="ragasaan-locked app-light"><script src="./security-app.js"></script><script>function resetZoom() {} async function loadGitHubDatabases() {} function saveStyle() {}</script></body></html>';
const bridge=readFileSync(new URL('../../../scripts/menu-renderer-lab-bridge.mjs',import.meta.url),'utf8');
test('Local native editor controls start disabled and remain explicitly draft only',()=>{
 const html=makePreviewHtml(raw);
 assert.match(html,/id="lab-edit-toggle"[^>]*disabled/);
 assert.match(html,/id="lab-editor"[^>]*hidden/);
 assert.match(html,/Unsaved local edits/);
 assert.match(html,/DRAFT — NOT FOR SERVICE/);
 assert.doesNotMatch(html,/src="\.\/security-app\.js"/);
});
test('Original summary and contextual styling editors are reused, not cloned or replaced',()=>{
 assert.match(bridge,/querySelector\('.summary-editor-rail'\)/);
 assert.match(bridge,/\$\('contextual-format-controls'\)/);
 assert.match(bridge,/nativeDetails\.append\(title,summaryRail\);summarySlot\.append\(nativeDetails\)/);
 assert.match(bridge,/advanced\.append\(label,styleControls\);styleSlot\.append\(advanced\)/);
 assert.match(bridge,/if\(summary\.parentNode!==output\|\|liveTotals\.parentNode!==output\)output\.replaceChildren\(summary,liveTotals\);renderEventSummary\(\)/);
 assert.match(bridge,/readOnly\(summary\)/);
 assert.match(bridge,/readOnly\(paper\)/);
});
test('Draft edits are detached from the received snapshot and do not publish master changes',()=>{
 assert.match(bridge,/structuredClone\(value\.snapshot\)/);
 assert.match(bridge,/state\.masterDB=structuredClone\(value\.snapshot\.items\)/);
 assert.match(bridge,/handleLogoUpload/);
 assert.match(bridge,/window\.print=\(\)=>/);
 assert.equal(localPreviewRequest({method:'POST',headers:{host:'127.0.0.1:8791'}}),false);
});

test('Event Sheet has a single visible compact menu editor without repeated legacy inputs',()=>{
 const branch=bridge.slice(bridge.indexOf("if(menuBuildOnly){if(compactMenu.parentElement"),bridge.indexOf("if(printStudio){toggle.hidden",bridge.indexOf("if(menuBuildOnly){if(compactMenu.parentElement")));
 for(const part of ['summarySlot.before(compactMenu)','legacyMenu.hidden=true','builder.hidden=true','mealBox.hidden=true','summarySlot.hidden=true','output.hidden=true'])assert.ok(branch.includes(part),part);
 for(const control of ['compactPicker(meal,course,station,items,key)','compactMealTools(meal,native)','compactBulkBar(meals,visible)','compactNewMeal(meals[0])','compactDishEditor(item,items)','compactCourseStyle(meal,course,style.value)','compactTiming(meal,null,time.value)'])assert.ok(bridge.includes(control),control);
 assert.match(bridge,/cSelect\('Dish category'/);
 assert.match(bridge,/eventRecords=reorderPrintItems/);
 assert.match(bridge,/eventRecords=bulkMenuItems/);
});
