import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {validateArrangements,arrangementDefaults,fromArrangementTemplate,arrangementPrintRows} from "../public/event-arrangements.mjs";
import {eventSheetPrintDocument} from "../public/event-seating-ui.mjs";
const t={id:"cake",title:"Cake",layout:"pair",fields:[{label:"Setup"},{label:"Service"}],defaultEnabled:true};
test("Template metadata is validated and does not contain event-specific notes",()=>{
 assert.deepEqual(validateArrangements([t],{templates:true}),[t]);
 assert.equal(validateArrangements([{...t,fields:[{label:"Setup",note:"private"},{label:"Service"}]}],{templates:true}),null);
 assert.equal(validateArrangements([t,t],{templates:true}),null);
 assert.equal(validateArrangements([{...t,fields:[{label:"Only one"}]}],{templates:true}),null);
});
test("Template snapshots remain independent of later master changes",()=>{
 const a=arrangementDefaults([t,{...t,id:"disabled",defaultEnabled:false}]);
 assert.equal(a.length,1);assert.equal(a[0].fields[0].note,"");a[0].fields[0].note="Cut after dinner";
 assert.equal(t.fields[0].note,undefined);
 assert.deepEqual(validateArrangements(a),a);
 assert.equal(fromArrangementTemplate(t,"copy").templateId,"cake");
});
test("Hidden and blank arrangement sections are excluded and text is escaped in internal print",()=>{
 const a=fromArrangementTemplate(t);a.fields[0].note="PRIVATE_ARRANGEMENT <script>alert(1)</script>";
 const b={...fromArrangementTemplate(t,"other"),title:"Hidden",hidden:true};b.fields[0].note="HIDDEN_SECRET";
 const c=fromArrangementTemplate(t,"empty");
 assert.equal(arrangementPrintRows([a,b,c]).length,1);
 const event={id:"e",sessions:[{name:"Dinner",pax:100,hall:"Main"}]},sheet={revision:1,status:"Final",plannerApproved:true,clientApproved:true,data:{arrangements:[a,b,c]}};
 const h=eventSheetPrintDocument("planner",event,sheet);
 assert.match(h,/PRIVATE_ARRANGEMENT/);assert.match(h,/&lt;script&gt;/);assert.doesNotMatch(h,/<script>alert/);assert.doesNotMatch(h,/HIDDEN_SECRET/);
 for(const kind of ["client","venue","staffing"])assert.doesNotMatch(eventSheetPrintDocument(kind,event,sheet),/PRIVATE_ARRANGEMENT|HIDDEN_SECRET/);
});
test("Admin endpoint and public asset wiring are present",()=>{
 const api=readFileSync(new URL("../ops-core.mjs",import.meta.url),"utf8"),build=readFileSync(new URL("../scripts/embed-static.mjs",import.meta.url),"utf8");
 assert.ok(api.includes('path==="/api/ops/arrangement-templates"'));
 assert.ok(api.includes("ARRANGEMENT_TEMPLATE_REVISION_CONFLICT"));
 assert.ok(api.includes("delete projected.arrangements"));
 assert.ok(build.includes('"event-arrangements.mjs"'));
});
