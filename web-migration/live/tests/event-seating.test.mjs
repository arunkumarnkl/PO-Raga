import test from "node:test";
import assert from "node:assert/strict";
import {validateSeating,seatingReport} from "../public/event-seating.mjs";
import {seatingPrintDocument} from "../public/event-seating-ui.mjs";
const sessions=[{name:"Dinner",hall:"Hall A"},{name:"Lunch",hall:"Hall B"}];
const row={id:"table-1",session:"Dinner",hall:"Hall A",number:"1",capacity:8,requirements:[{seat:0,diet:"Vegan",allergy:"",notes:""},{seat:2,diet:"",allergy:"Nut",notes:"<script>unsafe</script>"}]};
test("valid seat, whole table, renumber and no double counting",()=>{assert.ok(validateSeating([row],sessions));assert.equal(seatingReport([row])[0].affected,8);assert.ok(validateSeating([{...row,number:"Top"}],sessions));});
test("reject duplicate table or seat, out-of-range seat and unknown meal/hall",()=>{assert.equal(validateSeating([row,{...row,id:"table-2"}],sessions),false);assert.equal(validateSeating([{...row,capacity:1}],sessions),false);assert.equal(validateSeating([{...row,hall:"Other"}],sessions),false);assert.equal(validateSeating([{...row,requirements:[...row.requirements,row.requirements[1]]}],sessions),false);});
test("report is escaped, draft marked, numbers disclose no allergies",()=>{const event={id:"a",date:"2026-11-26",venue:"Venue"},sheet={revision:2,status:"Draft"};const report=seatingPrintDocument("report",[row],event,sheet);assert.match(report,/DRAFT/);assert.ok(!report.includes("<script>"));assert.match(report,/&lt;script&gt;/);const numbers=seatingPrintDocument("numbers",[row],event,sheet);assert.ok(!numbers.includes("Nut"));assert.ok(!numbers.includes("Vegan"));assert.throws(()=>seatingPrintDocument("labels",[row],event,sheet,JSON.stringify(["Lunch","Hall B"])));});
