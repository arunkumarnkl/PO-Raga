import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const ui=readFileSync(new URL("../public/drinks-package-ui.mjs",import.meta.url),"utf8");
const workspace=readFileSync(new URL("../public/operations-workspaces.mjs",import.meta.url),"utf8");
const mount=ui.slice(ui.indexOf("export async function mountEventPackagePicker"),ui.indexOf("export async function mountPackageMaster"));
test("Event Overview retains only package controls and status",()=>{
 assert.match(workspace,/"Hall","Drinks Package",""\],rows/);
 assert.doesNotMatch(workspace,/data-bev-select-cell/);
 assert.match(mount,/legacy\.after\(detailControl,detailStatus\)/);
 assert.doesNotMatch(mount,/detailSummary|detailView|overviewActions/);
 assert.match(mount,/detailControl\.onchange=.*x\.control\.dispatchEvent/);
});
test("Bar section retains inline category controls and a single shared collector",()=>{
 assert.match(mount,/compactAlcohol:true,categoryNavigation:true,compactCategories:true/);
 assert.match(mount,/editorRow\.hidden=false/);
 assert.match(mount,/host\.insertBefore\(settings,actions\)/);
 assert.match(mount,/host\.savePackageDraftIfDirty/);
 assert.match(ui,/dp-compact-category-grid/);
 assert.match(ui,/if\(model\.compactCategories&&categoryRows\.length\)/);
 assert.match(ui,/r\.box\.hidden=!r\.enabled\(\)/);
 assert.match(ui,/input\.type="checkbox"/);
 assert.match(mount,/primary\.source\.querySelector/);
 assert.doesNotMatch(mount,/dialog\.showModal\(\);refreshDisclosure/);
});
