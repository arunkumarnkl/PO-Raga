import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const ui=readFileSync(new URL("../public/operations-workspaces.mjs",import.meta.url),"utf8");
const ops=readFileSync(new URL("../ops-core.mjs",import.meta.url),"utf8");
test("shared timing control uses matching server revisions and explicit eligible draft permissions",()=>{
 assert.ok(ops.includes("planningRevision:rec.revision"));
 assert.ok(ops.includes("source.sharedTiming.planningRevision=found.planningRevision"));
 assert.ok(ops.includes("!raw[PIN]&&!timingReleased"));
 assert.ok(ui.includes('timing.canSave&&["Breakfast","Lunch"].includes(x.session)&&x.matchCount<=1'));
 assert.ok(ui.includes("expectedPlanningRevision:timing.planningRevision,expectedSheetRevision:state.sheet.sheet.revision"));
});
test("shared timing save checks both form and source snapshot before write and guards re-render",()=>{
 const action=ui.slice(ui.indexOf('if(a==="save-shared-timing")'),ui.indexOf('if(a==="yellow-save-quantities")'));
 for(const s of ['timingClean.sheet!==JSON.stringify(state.sheet)','timingClean.form!==JSON.stringify(readEventForm(form))','timingClean.epoch!==epoch','layout.inert=true','if(!active())return','timingClean=null','await refresh()','if(saved)throw Error'])assert.ok(action.includes(s),s);
 assert.ok(action.indexOf("timingClean.form!==")<action.indexOf('await call("/api/ops/shared-timing/'));
});
