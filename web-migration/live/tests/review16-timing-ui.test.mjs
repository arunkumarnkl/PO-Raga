import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const ui=readFileSync(new URL("../public/operations-workspaces.mjs",import.meta.url),"utf8");
const ops=readFileSync(new URL("../ops-core.mjs",import.meta.url),"utf8");
test("shared timing control uses matching server revisions and explicit eligible draft permissions",()=>{
 assert.ok(ops.includes("planningRevision:rec.revision"));
 assert.ok(ops.includes("source.sharedTiming.planningRevision=found.planningRevision"));
 assert.ok(ops.includes("!raw[PIN]&&!timingReleased"));
 // The separate shared timing controls have been replaced by revision-checked Event Sheet autosave.
 const save=ui.slice(ui.indexOf('function installDraftAutosave('),ui.indexOf('function installSectionActions('));
 assert.match(save,/!state\.sectionProgress\?\.canEdit\|\|sheet\?\.status==="Final"/);
 assert.ok(save.includes('expectedRevision:sheet?.revision||0,sectionSave:section'));
 assert.ok(save.includes('if(!active())return'));
 assert.ok(ui.includes('data-timing-link='));
 assert.ok(ui.includes("x.timingLink?' readonly':'')"));
 assert.ok(ops.includes('if(!canPlannerEdit(session,access,found.event))'));
 assert.ok(ops.includes('FINAL_EVENT_LOCKED'));
 assert.ok(ui.includes("expectedPlanningRevision:timing.planningRevision,expectedSheetRevision:state.sheet.sheet.revision"));
});
test("shared timing save checks both form and source snapshot before write and guards re-render",()=>{
 const action=ui.slice(ui.indexOf('if(a==="save-shared-timing")'),ui.indexOf('if(a==="yellow-save-quantities")'));
 for(const s of ['timingClean.sheet!==JSON.stringify(state.sheet)','timingClean.form!==JSON.stringify(readEventForm(form))','timingClean.epoch!==epoch','layout.inert=true','if(!active())return','timingClean=null','await refresh()','if(saved)throw Error'])assert.ok(action.includes(s),s);
 assert.ok(action.indexOf("timingClean.form!==")<action.indexOf('await call("/api/ops/shared-timing/'));
});
