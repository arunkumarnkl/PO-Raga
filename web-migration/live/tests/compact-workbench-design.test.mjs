import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {poSessionMatches} from "../public/po-ui.mjs";
const text=p=>readFileSync(new URL(p,import.meta.url),"utf8");
test("session filtering retains editable zero quantities and missing guide review",()=>{
 const row={sessionQuantities:{Breakfast:0,Lunch:2},sessionEditable:{Dinner:true}};
 assert.equal(poSessionMatches(row,""),true);
 assert.equal(poSessionMatches(row,"Breakfast"),false);
 assert.equal(poSessionMatches(row,"Lunch"),true);
 assert.equal(poSessionMatches(row,"Dinner"),true);
 assert.equal(poSessionMatches({pending:true},"Lunch"),false);
 assert.equal(poSessionMatches({warningSession:"Reception"},"Reception"),true);
});
test("PO layout retains editable quantity, supplier routing, and calculation totals",()=>{
 const html=text("../public/index.html"),ui=text("../public/po-ui.mjs");
 const template=html.match(/<template id="po-supplier-table-template">[\s\S]*?<\/template>/)[0];
 assert.equal((template.match(/<th /g)||[]).length,9);
 assert.match(ui,/label\.colSpan=9/);
 assert.match(template,/class="po-product-col">Supplier \/ product<\/th>/);
 assert.doesNotMatch(template,/class="po-source-col"/);
 assert.match(ui,/tr\.append\(makeInput\(row,"Order Qty",row\.quantity\)\)/);
 assert.match(ui,/line\.append\(select,text\)/);
 assert.doesNotMatch(ui,/sourceCell\.append\(select\)/);
 assert.match(ui,/sourceOverrides\[row\.id\]=select\.value/);
 assert.match(ui,/order totals include all sessions/);
 assert.match(ui,/setCalcInputs\(true\)/);
});
test("Shared screen design preserves separate scoped staffing and PO queues and existing shift form",()=>{
 const p=text("../public/planning.mjs"),css=text("../public/planning.css"),theme=text("../public/operations-theme.css"),c=text("../public/cclg-ui.mjs");
 assert.match(p,/class="ops-staffing-queue"/);
 assert.match(p,/class="ops-po-queue"/);
 assert.match(p,/class="staff-workbench-links"/);
 assert.match(p,/if\(!canEditEvent\(e\)\|\|rights\.staffEdit===false\)/);
 assert.match(p,/bindStaffingControls\(frm\);refreshStaffLabour\(frm\)/);
 assert.match(css,/dialog\.ops-po-wide/);
 assert.match(c,/purchase order steps/);
 assert.match(theme,/Shared screen-only workbench design/);
});
